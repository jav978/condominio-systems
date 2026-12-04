import { authenticate } from '@feathersjs/authentication';
import { BadRequest } from '@feathersjs/errors';
import { EmailTemplateType } from '@condo/shared';
import type { Application, Params } from '@feathersjs/feathers';
import type { Knex } from 'knex';
import { authorize } from '../../hooks/authorize.js';
import { tenantScope } from '../../hooks/tenant-scope.js';
import { getQueue } from '../../queues.js';
import type { CondoParams } from '../../types.js';
import { buildUnitReceipt, getLatestBcvRate } from '../receipts/receipts.service.js';
import { convertUsdToVes } from '../../domain/finance/delinquency.js';

export interface EmailDispatchCreatePayload {
  template_type: EmailTemplateType;
  unit_id?: string;
  unit_ids?: string[];
  send_all?: boolean;
  billing_period_id?: string;
  custom_message?: string;
}

class EmailDispatchesService {
  constructor(private readonly db: Knex) {}

  async find(params: Params) {
    const condoId = (params as CondoParams).condominiumId!;
    const query = (params.query ?? {}) as Record<string, any>;
    const limit = Math.min(Number(query.$limit ?? 50), 200);

    const qb = this.db('email_dispatches as ed')
      .leftJoin('units as u', 'u.id', 'ed.unit_id')
      .where({ 'ed.condominium_id': condoId })
      .orderBy('ed.created_at', 'desc')
      .limit(limit)
      .select(
        'ed.*',
        'u.code as unit_code',
      );

    if (query.status) qb.where('ed.status', String(query.status));
    if (query.template_type) qb.where('ed.template_type', String(query.template_type));
    if (query.unit_id) qb.where('ed.unit_id', String(query.unit_id));

    const rows = await qb;
    return { total: rows.length, data: rows };
  }

  async create(data: EmailDispatchCreatePayload, params: Params) {
    const condoParams = params as CondoParams;
    const condoId = condoParams.condominiumId!;
    const userId = condoParams.user?.id ?? null;

    if (!data.template_type) {
      throw new BadRequest('Debes indicar template_type (RECEIPT, ACCOUNT_STATEMENT o DELINQUENCY_NOTICE).');
    }

    const targetUnitIds: string[] = [];
    if (data.unit_id) {
      targetUnitIds.push(data.unit_id);
    } else if (Array.isArray(data.unit_ids) && data.unit_ids.length > 0) {
      targetUnitIds.push(...data.unit_ids);
    } else if (data.send_all) {
      const units = await this.db('units')
        .where({ condominium_id: condoId, is_active: true })
        .select('id');
      targetUnitIds.push(...units.map((u) => u.id));
    } else {
      throw new BadRequest('Indica unit_id, unit_ids o send_all: true.');
    }

    const condo = await this.db('condominiums').where({ id: condoId }).first();
    const bcvRate = await getLatestBcvRate(this.db, condoId);

    const queued: any[] = [];
    const skipped: Array<{ unitId: string; reason: string }> = [];

    for (const unitId of targetUnitIds) {
      const receipt = await buildUnitReceipt(this.db, condoId, unitId);
      if (!receipt.unit.ownerEmail) {
        skipped.push({ unitId, reason: `Unidad ${receipt.unit.code} sin correo registrado.` });
        continue;
      }

      let subject = `${condo?.name ?? 'Condominio'} — Recibo ${receipt.periodLabel} (${receipt.unit.code})`;
      let payload: Record<string, any> = {
        receipt,
        customMessage: data.custom_message ?? null,
      };

      if (data.template_type === EmailTemplateType.ACCOUNT_STATEMENT) {
        const balance = await this.db('v_unit_balances')
          .where({ condominium_id: condoId, unit_id: unitId })
          .first();
        const totalDueUsd = Number(balance?.balance ?? 0).toFixed(2);
        subject = `${condo?.name ?? 'Condominio'} — Estado de Cuenta (${receipt.unit.code})`;
        payload = {
          receipt,
          statement: {
            totalDueUsd,
            bcvRate,
            totalDueVes: convertUsdToVes(totalDueUsd, bcvRate),
          },
          customMessage: data.custom_message ?? null,
        };
      } else if (data.template_type === EmailTemplateType.DELINQUENCY_NOTICE) {
        const openCharges = await this.db('charges')
          .where({ condominium_id: condoId, unit_id: unitId })
          .whereIn('status', ['PENDING', 'PARTIAL', 'OVERDUE'])
          .orderBy('due_date', 'asc');
        const totalDueUsd = openCharges
          .reduce((acc, c) => acc + Math.max(0, Number(c.amount) - Number(c.amount_paid)), 0)
          .toFixed(2);
        subject = `${condo?.name ?? 'Condominio'} — Aviso de Cobro / Saldo Pendiente (${receipt.unit.code})`;
        payload = {
          receipt,
          delinquency: {
            totalDueUsd,
            bcvRate,
            totalDueVes: convertUsdToVes(totalDueUsd, bcvRate),
            openChargesCount: openCharges.length,
            charges: openCharges.map((c) => {
              const rem = Math.max(0, Number(c.amount) - Number(c.amount_paid));
              return {
                number: c.number,
                description: c.description,
                dueDate: String(c.due_date).slice(0, 10),
                remainingUsd: rem.toFixed(2),
                remainingVes: convertUsdToVes(rem, bcvRate),
              };
            }),
          },
          customMessage: data.custom_message ?? null,
        };
      }

      const [dispatch] = await this.db('email_dispatches')
        .insert({
          condominium_id: condoId,
          unit_id: unitId,
          person_id: receipt.unit.ownerPersonId,
          billing_period_id: data.billing_period_id ?? null,
          recipient_email: receipt.unit.ownerEmail,
          recipient_name: receipt.unit.ownerName,
          template_type: data.template_type,
          subject,
          status: 'QUEUED',
          payload: JSON.stringify(payload),
          created_by: userId,
        })
        .returning('*');

      try {
        await getQueue('mail-send').add('send-owner-email', {
          dispatchId: dispatch.id,
          condominiumId: condoId,
        });
      } catch {
        // Si Redis/Worker no está conectado en dev, el registro queda en QUEUED para reintento
      }

      queued.push(dispatch);
    }

    await this.db('audit_logs').insert({
      condominium_id: condoId,
      user_id: userId,
      action: 'EMAIL_DISPATCH_QUEUED',
      entity: 'email_dispatches',
      after: {
        template_type: data.template_type,
        queuedCount: queued.length,
        skippedCount: skipped.length,
      },
      ip: condoParams.ip ?? null,
      request_id: condoParams.requestId ?? null,
    });

    return {
      queuedCount: queued.length,
      skippedCount: skipped.length,
      skipped,
      dispatches: queued,
    };
  }
}

export function registerEmailDispatchesService(app: Application) {
  const db = app.get('db') as Knex;
  app.use('email-dispatches', new EmailDispatchesService(db));
  app.service('email-dispatches').hooks({
    before: {
      all: [authenticate('jwt'), tenantScope()],
      find: [authorize({ roles: ['ADMIN', 'BOARD'] })],
      create: [authorize({ roles: ['ADMIN'] })],
    },
  });
}
