import crypto from 'node:crypto';
import { authenticate } from '@feathersjs/authentication';
import { Forbidden, NotFound } from '@feathersjs/errors';
import { Decimal, roundMoney } from '@condo/shared';
import type { Application, Id, Params } from '@feathersjs/feathers';
import type { Knex } from 'knex';
import type { Redis } from 'ioredis';
import { authorize } from '../../hooks/authorize.js';
import { tenantScope } from '../../hooks/tenant-scope.js';
import type { CondoParams } from '../../types.js';
import { resolveOwnerUnitIds } from '../charges/charges.service.js';

function toIsoDateStr(val: unknown): string {
  if (!val) return new Date().toISOString().slice(0, 10);
  if (val instanceof Date && !Number.isNaN(val.getTime())) {
    return val.toISOString().slice(0, 10);
  }
  const s = String(val).trim();
  if (/^\d{4}-\d{2}-\d{2}/.test(s)) return s.slice(0, 10);
  const parsed = new Date(s);
  if (!Number.isNaN(parsed.getTime())) return parsed.toISOString().slice(0, 10);
  return new Date().toISOString().slice(0, 10);
}

export interface UnitReceiptData {
  invoiceNumber: string;
  auditControlCode: string;
  chargeStatus?: string;
  chargeBalance?: string;
  chargeAmountPaid?: string;
  condominium: {
    name: string;
    taxId: string;
    address: string;
    city: string;
    bank: string;
    accountNumber: string;
    beneficiary: string;
    paymentEmail: string;
    dueDays: number;
    reservePct: number;
    bcvNote: string;
    logoUrl: string | null;
    unitLabel: string;
    pagoMovilEnabled: boolean;
    pagoMovilBank: string;
    pagoMovilPhone: string;
    pagoMovilDocId: string;
    cashUsdEnabled: boolean;
    cashUsdNotes: string;
    legalEntityType: string;
    legalName: string;
    representativeName: string;
    representativeDoc: string;
    registryInfo: string;
  };
  unit: {
    id: string;
    code: string;
    type: string;
    aliquot: string;
    aliquotDecimal: string;
    ownerName: string;
    ownerDoc: string;
    ownerPhone: string;
    ownerEmail: string | null;
    ownerPersonId: string | null;
  };
  periodLabel: string;
  issueDate: string;
  commonExpenses: Array<{
    number: number;
    description: string;
    amount: string;
    aliquotAmount: string;
    isCredit: boolean;
  }>;
  subtotalCommonExpenses: string;
  subtotalCommonQuota: string;
  reserveAmount: string;
  reserveQuota: string;
  totalCommonExpenses: string;
  commonQuota: string;
  nonCommon: {
    overdue: string;
    water: string;
    other: string;
    total: string;
  };
  totalToPayUsd: string;
  bcvRate: number;
  totalToPayVes: string;
}

export async function getLatestBcvRate(db: Knex, condoId: string): Promise<number> {
  const latestBcv = await db('exchange_rates')
    .where({ condominium_id: condoId, from_currency: 'USD', to_currency: 'VES' })
    .orderBy('date', 'desc')
    .first();
  return Number(latestBcv?.rate ?? 41.5);
}

export async function buildUnitReceipt(
  db: Knex,
  condoId: string,
  unitId: string,
  chargeId?: string,
): Promise<UnitReceiptData> {
  const [condo, unit, settingsRows, ownerLink, bcvRate] = await Promise.all([
    db('condominiums').where({ id: condoId }).first(),
    db('units').where({ id: unitId, condominium_id: condoId }).first(),
    db('settings')
      .where({ condominium_id: condoId })
      .whereIn('key', ['bank_account', 'branding', 'legal_entity']),
    db('unit_memberships as um')
      .join('people as p', 'p.id', 'um.person_id')
      .where({ 'um.condominium_id': condoId, 'um.unit_id': unitId })
      .orderBy('um.is_billing_contact', 'desc')
      .select(
        'p.id as person_id',
        'p.first_name',
        'p.last_name',
        'p.company_name',
        'p.document_type',
        'p.document_number',
        'p.phone',
        'p.mobile',
      )
      .first(),
    getLatestBcvRate(db, condoId),
  ]);

  if (!condo || !unit) throw new NotFound('Unidad no encontrada.');

  const parseJson = (v: any) => {
    if (!v) return {};
    if (typeof v === 'string') {
      try {
        return JSON.parse(v);
      } catch {
        return {};
      }
    }
    return v;
  };

  const settingsMap = new Map(settingsRows.map((r: any) => [r.key, parseJson(r.value)]));
  const bank = (settingsMap.get('bank_account') ?? {}) as Record<string, any>;
  const branding = (settingsMap.get('branding') ?? {}) as Record<string, any>;
  const legal = (settingsMap.get('legal_entity') ?? {}) as Record<string, any>;

  const [emailRow, requestedCharge, latestPeriodFallback, expenses] = await Promise.all([
    ownerLink?.person_id
      ? db('person_emails')
          .where({ person_id: ownerLink.person_id })
          .orderBy('is_primary', 'desc')
          .first()
      : Promise.resolve(null),
    chargeId
      ? db('charges').where({ id: chargeId, condominium_id: condoId, unit_id: unit.id }).first()
      : Promise.resolve(null),
    db('billing_periods')
      .where({ condominium_id: condoId })
      .orderBy('year', 'desc')
      .orderBy('month', 'desc')
      .first(),
    db('expenses')
      .where({ condominium_id: condoId })
      .whereIn('status', ['APPROVED', 'BILLED'])
      .orderBy('number', 'asc')
      .select('description', 'total_base', 'billing_period_id'),
  ]);

  const ownerEmail: string | null = emailRow?.email ?? null;
  const ownerName =
    ownerLink?.company_name ||
    `${ownerLink?.first_name ?? ''} ${ownerLink?.last_name ?? ''}`.trim() ||
    'Propietario por asignar';

  let activePeriod = latestPeriodFallback;
  if (requestedCharge?.billing_period_id) {
    const chargePeriod = await db('billing_periods')
      .where({ id: requestedCharge.billing_period_id, condominium_id: condoId })
      .first();
    if (chargePeriod) activePeriod = chargePeriod;
  }

  // Filtrar gastos del período si existen gastos asignados a él; de lo contrario usar los gastos aprobados del condominio
  const periodExpenses = activePeriod
    ? expenses.filter((e: any) => e.billing_period_id === activePeriod.id)
    : [];
  const effectiveExpenses = periodExpenses.length > 0 ? periodExpenses : expenses;

  const aliquotPct = new Decimal(unit.aliquot || 0);
  const aliquotFactor = aliquotPct.div(100);

  let netCommon = new Decimal(0);
  let positiveCommon = new Decimal(0);
  const commonExpenses = effectiveExpenses.map((e: any, idx: number) => {
    const val = new Decimal(e.total_base);
    netCommon = netCommon.plus(val);
    if (val.gt(0)) positiveCommon = positiveCommon.plus(val);
    const lineQuota = roundMoney(val.mul(aliquotFactor));
    return {
      number: idx + 1,
      description: e.description,
      amount: val.toFixed(2),
      aliquotAmount: lineQuota.toFixed(2),
      isCredit: val.lt(0),
    };
  });

  const reservePct = Number(activePeriod?.reserve_pct ?? bank.reservePct ?? 10);
  const reserveAmount = roundMoney(positiveCommon.mul(reservePct).div(100));
  const reserveQuota = roundMoney(reserveAmount.mul(aliquotFactor));
  const subtotalCommonQuota = roundMoney(netCommon.mul(aliquotFactor));
  const totalCommon = roundMoney(netCommon.plus(reserveAmount));
  const commonQuota = roundMoney(totalCommon.mul(aliquotFactor));

  let nc = { nonCommonOverdue: 0, nonCommonWater: 0, nonCommonOther: 0 };
  try {
    if (unit.notes) nc = { ...nc, ...JSON.parse(unit.notes) };
  } catch {
    // Notas en texto plano
  }

  const ncOverdue = roundMoney(nc.nonCommonOverdue || 0);
  const ncWater = roundMoney(nc.nonCommonWater || 0);
  const ncOther = roundMoney(nc.nonCommonOther || 0);
  const ncTotal = roundMoney(ncOverdue.plus(ncWater).plus(ncOther));
  const computedTotalUsd = roundMoney(commonQuota.plus(ncTotal));

  let officialCharge = requestedCharge;
  if (!officialCharge && activePeriod) {
    officialCharge = await db('charges')
      .where({ condominium_id: condoId, unit_id: unit.id, billing_period_id: activePeriod.id })
      .first();
  }
  if (!officialCharge) {
    officialCharge = await db('charges')
      .where({ condominium_id: condoId, unit_id: unit.id })
      .orderBy('due_date', 'desc')
      .first();
  }

  const totalToPayUsd = requestedCharge
    ? roundMoney(requestedCharge.amount || computedTotalUsd)
    : computedTotalUsd;
  const totalToPayVes = roundMoney(totalToPayUsd.mul(bcvRate));

  const issueDateStr = toIsoDateStr(activePeriod?.issue_date ?? requestedCharge?.due_date);
  const fiscalYear = activePeriod?.year ?? Number(issueDateStr.slice(0, 4));

  let invoiceNumber = officialCharge?.number as string | undefined;
  if (!invoiceNumber) {
    const allUnits = await db('units')
      .where({ condominium_id: condoId })
      .orderBy('code', 'asc')
      .select('id');
    const unitSeq = Math.max(1, allUnits.findIndex((x: any) => x.id === unit.id) + 1);
    const monthPart = String(activePeriod?.month ?? (new Date().getUTCMonth() + 1)).padStart(2, '0');
    invoiceNumber = `FAC-${fiscalYear}-${monthPart}${String(unitSeq).padStart(4, '0')}`;
  }

  const rawControl = `${condoId}|${invoiceNumber}|${unit.code}|${issueDateStr}|${totalToPayUsd.toFixed(2)}`;
  const auditControlCode = `CTRL-${fiscalYear}-${crypto
    .createHash('sha256')
    .update(rawControl)
    .digest('hex')
    .slice(0, 8)
    .toUpperCase()}`;

  const LEGAL_TYPE_LABELS: Record<string, string> = {
    JUNTA_CONDOMINIO: 'Junta de Condominio',
    ASOCIACION_CIVIL: 'Asociación Civil sin Fines de Lucro',
    SOCIEDAD_MERCANTIL: 'Sociedad Mercantil / Administradora',
    COMUNIDAD_COPROPIETARIOS: 'Comunidad de Copropietarios',
  };
  const legalEntityType = LEGAL_TYPE_LABELS[legal.entityType] || legal.entityType || 'Junta de Condominio';
  const legalName = legal.legalName || condo.name;
  const registryParts = [
    legal.registryOffice,
    legal.registryTomo ? `Tomo ${legal.registryTomo}` : '',
    legal.registryFolio ? `Folio ${legal.registryFolio}` : '',
    legal.registryDate ? `Fecha ${legal.registryDate}` : '',
  ].filter(Boolean);

  const ownerDocFormatted = ownerLink?.document_number
    ? /^[VEJGCP]-/i.test(ownerLink.document_number)
      ? ownerLink.document_number
      : `${ownerLink.document_type || 'V'}-${ownerLink.document_number}`
    : '—';

  const defaultUnitLabel =
    unit.type === 'APARTMENT'
      ? 'APARTAMENTO'
      : unit.type === 'COMMERCIAL_UNIT'
        ? 'LOCAL'
        : 'OFICINA';

  return {
    invoiceNumber,
    auditControlCode,
    chargeStatus: officialCharge?.status,
    chargeBalance: officialCharge?.balance,
    chargeAmountPaid: officialCharge?.amount_paid,
    condominium: {
      name: condo.name,
      taxId: legal.taxId || bank.taxId || condo.tax_id || '',
      address: condo.address ?? '',
      city: condo.city ?? '',
      bank: bank.bank ?? '100% Banco',
      accountNumber: bank.accountNumber ?? '',
      beneficiary: bank.beneficiary ?? condo.name,
      paymentEmail: bank.paymentEmail ?? '',
      dueDays: Number(bank.dueDays ?? 5),
      reservePct,
      bcvNote:
        bank.bcvNote ??
        'Monto en divisas (US$) pagadero a la tasa oficial del Banco Central de Venezuela en Bs. a la fecha de pago.',
      logoUrl: branding.logoUrl ?? (condo.slug === 'residencias-aracay' ? '/logos/residencias-aracay.jpg' : null),
      unitLabel: branding.unitLabel ?? defaultUnitLabel,
      pagoMovilEnabled: Boolean(bank.pagoMovilEnabled ?? false),
      pagoMovilBank: bank.pagoMovilBank ?? bank.bank ?? '',
      pagoMovilPhone: bank.pagoMovilPhone ?? '',
      pagoMovilDocId: bank.pagoMovilDocId ?? condo.tax_id ?? '',
      cashUsdEnabled: Boolean(bank.cashUsdEnabled ?? false),
      cashUsdNotes: bank.cashUsdNotes ?? '',
      legalEntityType,
      legalName,
      representativeName: legal.representativeName ?? '',
      representativeDoc: legal.representativeDoc ?? '',
      registryInfo: registryParts.join(' · '),
    },
    unit: {
      id: unit.id,
      code: unit.code,
      type: unit.type,
      aliquot: aliquotPct.toFixed(4),
      aliquotDecimal: aliquotFactor.toFixed(6),
      ownerName,
      ownerDoc: ownerDocFormatted,
      ownerPhone: ownerLink?.phone || ownerLink?.mobile || '—',
      ownerEmail,
      ownerPersonId: ownerLink?.person_id ?? null,
    },
    periodLabel: activePeriod?.label ?? requestedCharge?.description ?? issueDateStr.slice(0, 7),
    issueDate: issueDateStr,
    commonExpenses,
    subtotalCommonExpenses: netCommon.toFixed(2),
    subtotalCommonQuota: subtotalCommonQuota.toFixed(2),
    reserveAmount: reserveAmount.toFixed(2),
    reserveQuota: reserveQuota.toFixed(2),
    totalCommonExpenses: totalCommon.toFixed(2),
    commonQuota: commonQuota.toFixed(2),
    nonCommon: {
      overdue: ncOverdue.toFixed(2),
      water: ncWater.toFixed(2),
      other: ncOther.toFixed(2),
      total: ncTotal.toFixed(2),
    },
    totalToPayUsd: totalToPayUsd.toFixed(2),
    bcvRate,
    totalToPayVes: totalToPayVes.toFixed(2),
  };
}

class ReceiptsService {
  constructor(
    private readonly db: Knex,
    private readonly redis?: Redis,
  ) {}

  async get(unitId: Id, params: Params): Promise<UnitReceiptData> {
    const condoParams = params as CondoParams;
    const condoId = condoParams.condominiumId!;
    const role = condoParams.membershipRole;

    if (role === 'OWNER' || role === 'RESIDENT') {
      const allowedUnits = await resolveOwnerUnitIds(
        this.db,
        condoId,
        condoParams.user?.id,
        condoParams.user?.email,
      );
      if (allowedUnits.length > 0 && !allowedUnits.includes(String(unitId))) {
        throw new Forbidden('Solo puedes consultar los recibos de tu propia unidad.');
      }
    }

    const chargeId = typeof params.query?.chargeId === 'string' ? params.query.chargeId : undefined;
    const cacheKey = `cache:receipt:${condoId}:${unitId}:${chargeId || 'latest'}`;
    try {
      const cached = await this.redis?.get(cacheKey);
      if (cached) return JSON.parse(cached);
    } catch {
      // Continuar sin caché si Redis no responde
    }

    const built = await buildUnitReceipt(this.db, condoId, String(unitId), chargeId);
    try {
      await this.redis?.set(cacheKey, JSON.stringify(built), 'EX', 45);
    } catch {
      // Ignorar fallo de escritura en caché
    }
    return built;
  }
}

export function registerReceiptsService(app: Application) {
  const db = app.get('db') as Knex;
  const redis = app.get('redis') as Redis | undefined;
  app.use('receipts', new ReceiptsService(db, redis));
  app.service('receipts').hooks({
    before: {
      all: [
        authenticate('jwt'),
        tenantScope(),
        authorize({ roles: ['ADMIN', 'BOARD', 'OWNER'] }),
      ],
    },
  });
}
