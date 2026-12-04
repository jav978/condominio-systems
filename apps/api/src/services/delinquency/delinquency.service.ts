import { authenticate } from '@feathersjs/authentication';
import { BadRequest, NotFound } from '@feathersjs/errors';
import { AgingBucket, Decimal, DelinquencyEventType, EmailTemplateType, roundMoney } from '@condo/shared';
import type { Application, Id, Params } from '@feathersjs/feathers';
import type { Knex } from 'knex';
import {
  classifyAgingBucket,
  computeDaysOverdue,
  convertUsdToVes,
} from '../../domain/finance/delinquency.js';
import { authorize } from '../../hooks/authorize.js';
import { tenantScope } from '../../hooks/tenant-scope.js';
import { getQueue } from '../../queues.js';
import type { CondoParams } from '../../types.js';
import { buildUnitReceipt, getLatestBcvRate } from '../receipts/receipts.service.js';

export interface DelinquencyUnitSummary {
  unitId: string;
  unitCode: string;
  floor: string | null;
  aliquot: string;
  ownerPersonId: string | null;
  ownerName: string;
  ownerDoc: string;
  ownerEmail: string | null;
  ownerPhone: string;
  totalDueUsd: string;
  totalDueVes: string;
  overdueUsd: string;
  overdueVes: string;
  openChargesCount: number;
  overdueChargesCount: number;
  oldestDueDate: string | null;
  daysOverdue: number;
  agingBucket: AgingBucket;
  lastReminderAt: string | null;
}

class DelinquencyService {
  constructor(private readonly db: Knex) {}

  private async computeCurrentDelinquency(condoId: string) {
    const bcvRate = await getLatestBcvRate(this.db, condoId);
    const units = await this.db('units')
      .where({ condominium_id: condoId, is_active: true })
      .orderBy('code', 'asc')
      .select('id', 'code', 'floor', 'aliquot');

    const owners = await this.db('unit_memberships as um')
      .join('people as p', 'p.id', 'um.person_id')
      .where({ 'um.condominium_id': condoId })
      .orderBy('um.is_billing_contact', 'desc')
      .select(
        'um.unit_id',
        'p.id as person_id',
        'p.first_name',
        'p.last_name',
        'p.company_name',
        'p.document_number',
        'p.phone',
        'p.mobile',
      );

    const ownerByUnit = new Map<string, any>();
    for (const o of owners) {
      if (!ownerByUnit.has(o.unit_id)) ownerByUnit.set(o.unit_id, o);
    }

    const personIds = Array.from(new Set(owners.map((o) => o.person_id)));
    const emails =
      personIds.length > 0
        ? await this.db('person_emails')
            .whereIn('person_id', personIds)
            .orderBy('is_primary', 'desc')
            .select('person_id', 'email')
        : [];
    const emailByPerson = new Map<string, string>();
    for (const e of emails) {
      if (!emailByPerson.has(e.person_id)) emailByPerson.set(e.person_id, e.email);
    }

    const openCharges = await this.db('charges')
      .where({ condominium_id: condoId })
      .whereIn('status', ['PENDING', 'PARTIAL', 'OVERDUE'])
      .orderBy('due_date', 'asc')
      .select('id', 'unit_id', 'number', 'description', 'amount', 'amount_paid', 'due_date', 'status');

    const chargesByUnit = new Map<string, any[]>();
    for (const c of openCharges) {
      const list = chargesByUnit.get(c.unit_id) ?? [];
      list.push(c);
      chargesByUnit.set(c.unit_id, list);
    }

    const lastReminders = await this.db('delinquency_events')
      .where({ condominium_id: condoId, event_type: DelinquencyEventType.REMINDER_SENT })
      .select('unit_id')
      .max('created_at as last_reminder_at')
      .groupBy('unit_id');
    const reminderByUnit = new Map(lastReminders.map((r) => [r.unit_id, r.last_reminder_at]));

    const now = new Date();
    const rows: DelinquencyUnitSummary[] = [];
    let totalReceivableUsd = new Decimal(0);
    let totalOverdueUsd = new Decimal(0);
    let delinquentUnitsCount = 0;

    const bucketCounts: Record<AgingBucket, number> = {
      CURRENT: 0,
      '1_30': 0,
      '31_60': 0,
      '61_90': 0,
      '90_PLUS': 0,
    };

    for (const u of units) {
      const unitCharges = chargesByUnit.get(u.id) ?? [];
      let unitTotalUsd = new Decimal(0);
      let unitOverdueUsd = new Decimal(0);
      let overdueCount = 0;
      let maxDays = 0;
      let oldestDueDate: string | null = null;

      for (const ch of unitCharges) {
        const remaining = Decimal.max(0, new Decimal(ch.amount).minus(new Decimal(ch.amount_paid)));
        if (remaining.lte(0)) continue;

        unitTotalUsd = unitTotalUsd.plus(remaining);
        const days = computeDaysOverdue(ch.due_date, now);
        if (days > 0 || ch.status === 'OVERDUE') {
          unitOverdueUsd = unitOverdueUsd.plus(remaining);
          overdueCount++;
          if (days > maxDays) maxDays = days;
          const dueStr = String(ch.due_date).slice(0, 10);
          if (!oldestDueDate || dueStr < oldestDueDate) oldestDueDate = dueStr;
        }
      }

      const bucket = classifyAgingBucket(maxDays, unitOverdueUsd.toNumber());
      bucketCounts[bucket]++;
      totalReceivableUsd = totalReceivableUsd.plus(unitTotalUsd);
      totalOverdueUsd = totalOverdueUsd.plus(unitOverdueUsd);
      if (unitOverdueUsd.gt(0)) delinquentUnitsCount++;

      const owner = ownerByUnit.get(u.id);
      const ownerName =
        owner?.company_name ||
        `${owner?.first_name ?? ''} ${owner?.last_name ?? ''}`.trim() ||
        'Sin propietario';

      rows.push({
        unitId: u.id,
        unitCode: u.code,
        floor: u.floor ?? null,
        aliquot: Number(u.aliquot || 0).toFixed(4),
        ownerPersonId: owner?.person_id ?? null,
        ownerName,
        ownerDoc: owner?.document_number ?? '—',
        ownerEmail: owner?.person_id ? (emailByPerson.get(owner.person_id) ?? null) : null,
        ownerPhone: owner?.mobile || owner?.phone || '—',
        totalDueUsd: roundMoney(unitTotalUsd).toFixed(2),
        totalDueVes: convertUsdToVes(unitTotalUsd, bcvRate),
        overdueUsd: roundMoney(unitOverdueUsd).toFixed(2),
        overdueVes: convertUsdToVes(unitOverdueUsd, bcvRate),
        openChargesCount: unitCharges.length,
        overdueChargesCount: overdueCount,
        oldestDueDate,
        daysOverdue: maxDays,
        agingBucket: bucket,
        lastReminderAt: reminderByUnit.get(u.id) ?? null,
      });
    }

    const totalUnits = units.length;
    const delinquencyRatePct =
      totalUnits > 0 ? Number(((delinquentUnitsCount / totalUnits) * 100).toFixed(1)) : 0;

    return {
      bcvRate,
      kpis: {
        totalUnits,
        delinquentUnitsCount,
        delinquencyRatePct,
        totalReceivableUsd: roundMoney(totalReceivableUsd).toFixed(2),
        totalReceivableVes: convertUsdToVes(totalReceivableUsd, bcvRate),
        totalOverdueUsd: roundMoney(totalOverdueUsd).toFixed(2),
        totalOverdueVes: convertUsdToVes(totalOverdueUsd, bcvRate),
        bucketCounts,
      },
      rows,
    };
  }

  async find(params: Params) {
    const condoId = (params as CondoParams).condominiumId!;
    const query = (params.query ?? {}) as Record<string, any>;
    const computed = await this.computeCurrentDelinquency(condoId);

    let data = computed.rows;
    if (query.bucket && query.bucket !== 'ALL') {
      data = data.filter((r) => r.agingBucket === String(query.bucket));
    }
    if (query.onlyDelinquent === 'true' || query.onlyDelinquent === true) {
      data = data.filter((r) => Number(r.overdueUsd) > 0);
    }

    // Ordenar primero los que más días/monto de mora tienen
    data.sort((a, b) => b.daysOverdue - a.daysOverdue || Number(b.totalDueUsd) - Number(a.totalDueUsd));

    const recentSnapshots = await this.db('delinquency_snapshots')
      .where({ condominium_id: condoId })
      .select('snapshot_date')
      .sum('total_due_usd as total_due_usd')
      .sum('total_due_ves as total_due_ves')
      .count('* as units_count')
      .groupBy('snapshot_date')
      .orderBy('snapshot_date', 'desc')
      .limit(12);

    return {
      bcvRate: computed.bcvRate,
      kpis: computed.kpis,
      historicalSeries: recentSnapshots,
      total: data.length,
      data,
    };
  }

  async get(unitId: Id, params: Params) {
    const condoId = (params as CondoParams).condominiumId!;
    const computed = await this.computeCurrentDelinquency(condoId);
    const summary = computed.rows.find((r) => r.unitId === String(unitId));
    if (!summary) throw new NotFound('Unidad no encontrada.');

    const openCharges = await this.db('charges')
      .where({ condominium_id: condoId, unit_id: String(unitId) })
      .whereIn('status', ['PENDING', 'PARTIAL', 'OVERDUE'])
      .orderBy('due_date', 'asc');

    const charges = openCharges.map((c) => {
      const rem = Decimal.max(0, new Decimal(c.amount).minus(new Decimal(c.amount_paid)));
      return {
        ...c,
        remaining_usd: roundMoney(rem).toFixed(2),
        remaining_ves: convertUsdToVes(rem, computed.bcvRate),
        days_overdue: computeDaysOverdue(c.due_date),
      };
    });

    const snapshots = await this.db('delinquency_snapshots')
      .where({ condominium_id: condoId, unit_id: String(unitId) })
      .orderBy('snapshot_date', 'desc')
      .limit(24);

    const events = await this.db('delinquency_events')
      .where({ condominium_id: condoId, unit_id: String(unitId) })
      .orderBy('created_at', 'desc')
      .limit(50);

    const dispatches = await this.db('email_dispatches')
      .where({ condominium_id: condoId, unit_id: String(unitId) })
      .orderBy('created_at', 'desc')
      .limit(20);

    return {
      bcvRate: computed.bcvRate,
      summary,
      charges,
      snapshots,
      events,
      dispatches,
    };
  }

  async create(data: any, params: Params) {
    const condoParams = params as CondoParams;
    const condoId = condoParams.condominiumId!;
    const userId = condoParams.user?.id ?? null;
    const action = String(data?.action ?? '');

    if (action === 'snapshot') {
      const snapshotDate = data.snapshot_date
        ? String(data.snapshot_date).slice(0, 10)
        : new Date().toISOString().slice(0, 10);
      const computed = await this.computeCurrentDelinquency(condoId);

      let saved = 0;
      for (const row of computed.rows) {
        if (Number(row.totalDueUsd) <= 0) continue;
        await this.db('delinquency_snapshots')
          .insert({
            condominium_id: condoId,
            unit_id: row.unitId,
            owner_person_id: row.ownerPersonId,
            snapshot_date: snapshotDate,
            total_due_usd: row.totalDueUsd,
            bcv_rate: computed.bcvRate,
            total_due_ves: row.totalDueVes,
            overdue_charges_count: row.overdueChargesCount,
            oldest_due_date: row.oldestDueDate,
            days_overdue: row.daysOverdue,
            aging_bucket: row.agingBucket,
            created_by: userId,
          })
          .onConflict(['condominium_id', 'unit_id', 'snapshot_date'])
          .merge({
            total_due_usd: row.totalDueUsd,
            bcv_rate: computed.bcvRate,
            total_due_ves: row.totalDueVes,
            overdue_charges_count: row.overdueChargesCount,
            oldest_due_date: row.oldestDueDate,
            days_overdue: row.daysOverdue,
            aging_bucket: row.agingBucket,
          });
        saved++;
      }

      return { ok: true, snapshotDate, bcvRate: computed.bcvRate, unitsSnapshotted: saved };
    }

    if (action === 'event') {
      if (!data.unit_id || !data.event_type) {
        throw new BadRequest('Se requiere unit_id y event_type.');
      }
      const bcvRate = await getLatestBcvRate(this.db, condoId);
      const amountUsd = roundMoney(new Decimal(data.amount_usd || 0)).toFixed(2);
      const amountVes = convertUsdToVes(amountUsd, bcvRate);

      const [event] = await this.db('delinquency_events')
        .insert({
          condominium_id: condoId,
          unit_id: data.unit_id,
          person_id: data.person_id ?? null,
          event_type: data.event_type,
          amount_usd: amountUsd,
          bcv_rate: bcvRate,
          amount_ves: amountVes,
          promise_date: data.promise_date ?? null,
          notes: data.notes ?? null,
          created_by: userId,
        })
        .returning('*');

      return event;
    }

    if (action === 'notify') {
      const computed = await this.computeCurrentDelinquency(condoId);
      const minDays = Number(data.min_days_overdue ?? 1);
      const targets = data.unit_id
        ? computed.rows.filter((r) => r.unitId === data.unit_id)
        : computed.rows.filter((r) => Number(r.overdueUsd) > 0 && r.daysOverdue >= minDays);

      const condo = await this.db('condominiums').where({ id: condoId }).first();
      let queuedCount = 0;
      const skipped: Array<{ unitCode: string; reason: string }> = [];

      for (const t of targets) {
        if (!t.ownerEmail) {
          skipped.push({ unitCode: t.unitCode, reason: 'Sin correo registrado' });
          continue;
        }
        const receipt = await buildUnitReceipt(this.db, condoId, t.unitId);
        const openCharges = await this.db('charges')
          .where({ condominium_id: condoId, unit_id: t.unitId })
          .whereIn('status', ['PENDING', 'PARTIAL', 'OVERDUE'])
          .orderBy('due_date', 'asc');

        const [dispatch] = await this.db('email_dispatches')
          .insert({
            condominium_id: condoId,
            unit_id: t.unitId,
            person_id: t.ownerPersonId,
            recipient_email: t.ownerEmail,
            recipient_name: t.ownerName,
            template_type: EmailTemplateType.DELINQUENCY_NOTICE,
            subject: `${condo?.name ?? 'Condominio'} — Aviso de Morosidad (${t.unitCode})`,
            status: 'QUEUED',
            payload: JSON.stringify({
              receipt,
              delinquency: {
                totalDueUsd: t.totalDueUsd,
                totalDueVes: t.totalDueVes,
                overdueUsd: t.overdueUsd,
                overdueVes: t.overdueVes,
                daysOverdue: t.daysOverdue,
                bcvRate: computed.bcvRate,
                charges: openCharges.map((c) => {
                  const rem = Math.max(0, Number(c.amount) - Number(c.amount_paid));
                  return {
                    number: c.number,
                    description: c.description,
                    dueDate: String(c.due_date).slice(0, 10),
                    remainingUsd: rem.toFixed(2),
                    remainingVes: convertUsdToVes(rem, computed.bcvRate),
                  };
                }),
              },
              customMessage: data.custom_message ?? null,
            }),
            created_by: userId,
          })
          .returning('*');

        await this.db('delinquency_events').insert({
          condominium_id: condoId,
          unit_id: t.unitId,
          person_id: t.ownerPersonId,
          event_type: DelinquencyEventType.REMINDER_SENT,
          amount_usd: t.overdueUsd,
          bcv_rate: computed.bcvRate,
          amount_ves: t.overdueVes,
          notes: data.custom_message || `Aviso de morosidad enviado a ${t.ownerEmail}`,
          email_dispatch_id: dispatch.id,
          created_by: userId,
        });

        try {
          await getQueue('mail-send').add('send-owner-email', {
            dispatchId: dispatch.id,
            condominiumId: condoId,
          });
        } catch {
          // Queda registrado en QUEUED si Redis no está disponible
        }

        queuedCount++;
      }

      return { ok: true, queuedCount, skippedCount: skipped.length, skipped };
    }

    throw new BadRequest('Acción no soportada. Usa snapshot, event o notify.');
  }
}

export function registerDelinquencyService(app: Application) {
  const db = app.get('db') as Knex;
  app.use('delinquency', new DelinquencyService(db));
  app.service('delinquency').hooks({
    before: {
      all: [authenticate('jwt'), tenantScope()],
      find: [authorize({ roles: ['ADMIN', 'BOARD'] })],
      get: [authorize({ roles: ['ADMIN', 'BOARD'] })],
      create: [authorize({ roles: ['ADMIN'] })],
    },
  });
}
