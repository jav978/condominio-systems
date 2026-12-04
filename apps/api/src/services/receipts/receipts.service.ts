import { authenticate } from '@feathersjs/authentication';
import { NotFound } from '@feathersjs/errors';
import { Decimal, roundMoney } from '@condo/shared';
import type { Application, Id, Params } from '@feathersjs/feathers';
import type { Knex } from 'knex';
import { authorize } from '../../hooks/authorize.js';
import { tenantScope } from '../../hooks/tenant-scope.js';
import type { CondoParams } from '../../types.js';

export interface UnitReceiptData {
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
): Promise<UnitReceiptData> {
  const condo = await db('condominiums').where({ id: condoId }).first();
  const unit = await db('units').where({ id: unitId, condominium_id: condoId }).first();
  if (!condo || !unit) throw new NotFound('Unidad no encontrada.');

  const settingsRows = await db('settings')
    .where({ condominium_id: condoId })
    .whereIn('key', ['bank_account', 'branding']);
  const settingsMap = new Map(settingsRows.map((r) => [r.key, r.value]));

  const bank = (settingsMap.get('bank_account') ?? {}) as Record<string, any>;
  const branding = (settingsMap.get('branding') ?? {}) as Record<string, any>;

  const ownerLink = await db('unit_memberships as um')
    .join('people as p', 'p.id', 'um.person_id')
    .where({ 'um.condominium_id': condoId, 'um.unit_id': unit.id })
    .orderBy('um.is_billing_contact', 'desc')
    .select(
      'p.id as person_id',
      'p.first_name',
      'p.last_name',
      'p.company_name',
      'p.document_number',
      'p.phone',
      'p.mobile',
    )
    .first();

  let ownerEmail: string | null = null;
  if (ownerLink?.person_id) {
    const emailRow = await db('person_emails')
      .where({ person_id: ownerLink.person_id })
      .orderBy('is_primary', 'desc')
      .first();
    ownerEmail = emailRow?.email ?? null;
  }

  const ownerName =
    ownerLink?.company_name ||
    `${ownerLink?.first_name ?? ''} ${ownerLink?.last_name ?? ''}`.trim() ||
    'Propietario por asignar';

  const latestPeriod = await db('billing_periods')
    .where({ condominium_id: condoId })
    .orderBy('year', 'desc')
    .orderBy('month', 'desc')
    .first();

  const expenses = await db('expenses')
    .where({ condominium_id: condoId })
    .whereIn('status', ['APPROVED', 'BILLED'])
    .orderBy('number', 'asc')
    .select('description', 'total_base');

  const aliquotPct = new Decimal(unit.aliquot || 0);
  const aliquotFactor = aliquotPct.div(100);

  let netCommon = new Decimal(0);
  let positiveCommon = new Decimal(0);
  const commonExpenses = expenses.map((e, idx) => {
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

  const reservePct = Number(latestPeriod?.reserve_pct ?? bank.reservePct ?? 10);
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
  const totalToPayUsd = roundMoney(commonQuota.plus(ncTotal));

  const bcvRate = await getLatestBcvRate(db, condoId);
  const totalToPayVes = roundMoney(totalToPayUsd.mul(bcvRate));

  const defaultUnitLabel =
    unit.type === 'APARTMENT'
      ? 'APARTAMENTO'
      : unit.type === 'COMMERCIAL_UNIT'
        ? 'LOCAL'
        : 'OFICINA';

  return {
    condominium: {
      name: condo.name,
      taxId: condo.tax_id ?? '',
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
    },
    unit: {
      id: unit.id,
      code: unit.code,
      type: unit.type,
      aliquot: aliquotPct.toFixed(4),
      aliquotDecimal: aliquotFactor.toFixed(6),
      ownerName,
      ownerDoc: ownerLink?.document_number ?? '—',
      ownerPhone: ownerLink?.phone || ownerLink?.mobile || '—',
      ownerEmail,
      ownerPersonId: ownerLink?.person_id ?? null,
    },
    periodLabel: latestPeriod?.label ?? new Date().toISOString().slice(0, 7),
    issueDate: latestPeriod?.issue_date
      ? String(latestPeriod.issue_date).slice(0, 10)
      : new Date().toISOString().slice(0, 10),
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
  constructor(private readonly db: Knex) {}

  async get(unitId: Id, params: Params): Promise<UnitReceiptData> {
    const condoId = (params as CondoParams).condominiumId!;
    return buildUnitReceipt(this.db, condoId, String(unitId));
  }
}

export function registerReceiptsService(app: Application) {
  const db = app.get('db') as Knex;
  app.use('receipts', new ReceiptsService(db));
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
