import { BadRequest, NotFound } from '@feathersjs/errors';
import { distributeByAliquot, roundMoney } from '@condo/shared';
import { Decimal } from '@condo/shared';
import type { Knex } from 'knex';
import { evaluateAliquots } from '../structure/aliquot.js';
import { nextSequenceNumber } from './sequences.js';

export interface BillingPreviewRow {
  unitId: string;
  unitCode: string;
  aliquot: string;
  amount: string;
}

export async function previewBillingPeriod(
  db: Knex,
  condominiumId: string,
  periodId: string,
) {
  const period = await db('billing_periods')
    .where({ id: periodId, condominium_id: condominiumId })
    .first();
  if (!period) throw new NotFound('Período de facturación no encontrado.');
  if (period.status === 'ISSUED' || period.status === 'CLOSED') {
    throw new BadRequest(`El período ya se encuentra en estado ${period.status}.`);
  }

  const units = await db('units')
    .where({ condominium_id: condominiumId, is_active: true })
    .orderBy('code', 'asc')
    .select<{ id: string; code: string; aliquot: string }[]>('id', 'code', 'aliquot');

  const aliquotSummary = evaluateAliquots(units.map((u) => u.aliquot));
  if (!aliquotSummary.isValidForBilling) {
    throw new BadRequest(
      `Las alícuotas activas suman ${aliquotSummary.sum} %. Deben sumar exactamente 100.000000 % antes de emitir cuotas.`,
    );
  }

  const expenses = await db('expenses')
    .where({ condominium_id: condominiumId, status: 'APPROVED' })
    .whereNull('billing_period_id')
    .select('id', 'description', 'total_base', 'distribution');

  const totalExpenses = expenses.reduce(
    (acc, e) => acc.plus(new Decimal(e.total_base)),
    new Decimal(0),
  );
  const positiveExpenses = expenses.reduce(
    (acc, e) => {
      const val = new Decimal(e.total_base);
      return val.gt(0) ? acc.plus(val) : acc;
    },
    new Decimal(0),
  );
  const reserveAmount = roundMoney(positiveExpenses.mul(period.reserve_pct || 0).div(100));
  const totalToDistribute = roundMoney(totalExpenses.plus(reserveAmount));

  const distributed = distributeByAliquot(totalToDistribute, units);
  const byId = new Map(distributed.map((d) => [d.id, d.amount]));

  const rows: BillingPreviewRow[] = units.map((u) => ({
    unitId: u.id,
    unitCode: u.code,
    aliquot: u.aliquot,
    amount: byId.get(u.id) ?? '0.00',
  }));

  return {
    period,
    expenseCount: expenses.length,
    totalExpenses: totalExpenses.toFixed(2),
    reserveAmount: reserveAmount.toFixed(2),
    totalToDistribute: totalToDistribute.toFixed(2),
    rows,
  };
}

export async function issueBillingPeriod(
  db: Knex,
  condominiumId: string,
  periodId: string,
  userId: string | null,
) {
  return db.transaction(async (trx) => {
    await trx.raw('SET TRANSACTION ISOLATION LEVEL SERIALIZABLE');

    const period = await trx('billing_periods')
      .where({ id: periodId, condominium_id: condominiumId })
      .forUpdate()
      .first();

    if (!period) throw new NotFound('Período de facturación no encontrado.');
    if (period.status === 'ISSUED' || period.status === 'CLOSED') {
      throw new BadRequest(`El período ya fue emitido (${period.status}).`);
    }

    const units = await trx('units')
      .where({ condominium_id: condominiumId, is_active: true })
      .orderBy('code', 'asc')
      .select<{ id: string; code: string; aliquot: string }[]>('id', 'code', 'aliquot');

    const aliquotSummary = evaluateAliquots(units.map((u) => u.aliquot));
    if (!aliquotSummary.isValidForBilling) {
      throw new BadRequest(
        `Las alícuotas suman ${aliquotSummary.sum} %; deben sumar exactamente 100.000000 %.`,
      );
    }

    const expenses = await trx('expenses')
      .where({ condominium_id: condominiumId, status: 'APPROVED' })
      .whereNull('billing_period_id')
      .forUpdate()
      .select('id', 'description', 'total_base');

    const totalExpenses = expenses.reduce(
      (acc, e) => acc.plus(new Decimal(e.total_base)),
      new Decimal(0),
    );
    const positiveExpenses = expenses.reduce(
    (acc, e) => {
      const val = new Decimal(e.total_base);
      return val.gt(0) ? acc.plus(val) : acc;
    },
    new Decimal(0),
  );
  const reserveAmount = roundMoney(positiveExpenses.mul(period.reserve_pct || 0).div(100));
    const totalCharged = roundMoney(totalExpenses.plus(reserveAmount));

    const distributed = distributeByAliquot(totalCharged, units);
    const amountByUnit = new Map(distributed.map((d) => [d.id, d.amount]));

    let chargesCreated = 0;
    for (const unit of units) {
      const amount = amountByUnit.get(unit.id) ?? '0.00';
      const chargeNumber = await nextSequenceNumber(trx, condominiumId, 'CHARGE', period.year, 'REC');

      const [charge] = await trx('charges')
        .insert({
          condominium_id: condominiumId,
          number: chargeNumber,
          billing_period_id: period.id,
          unit_id: unit.id,
          type: 'ORDINARY',
          description: `Cuota ordinaria — ${period.label}`,
          aliquot_applied: unit.aliquot,
          amount,
          amount_paid: '0.00',
          due_date: period.due_date,
          status: 'PENDING',
        })
        .returning('*');

      // Desglose por gasto
      if (expenses.length > 0) {
        const lines = expenses.map((exp) => ({
          charge_id: charge.id,
          expense_id: exp.id,
          description: exp.description.slice(0, 255),
          amount: roundMoney(new Decimal(exp.total_base).mul(unit.aliquot).div(100)).toFixed(2),
        }));
        await trx('charge_lines').insert(lines);
      }

      // Asiento contable en libro auxiliar (append-only)
      await trx('ledger_entries').insert({
        condominium_id: condominiumId,
        unit_id: unit.id,
        entry_date: period.issue_date,
        type: 'CHARGE',
        ref_entity: 'charges',
        ref_id: charge.id,
        debit: amount,
        credit: '0.00',
        description: `Emisión ${chargeNumber} (${period.label})`,
        created_by: userId,
      });

      chargesCreated++;
    }

    if (expenses.length > 0) {
      await trx('expenses')
        .whereIn(
          'id',
          expenses.map((e) => e.id),
        )
        .update({
          billing_period_id: period.id,
          status: 'BILLED',
          updated_at: new Date(),
        });
    }

    const [updatedPeriod] = await trx('billing_periods')
      .where({ id: period.id })
      .update({
        status: 'ISSUED',
        total_expenses: totalExpenses.toFixed(2),
        total_charged: totalCharged.toFixed(2),
        issued_by: userId,
        issued_at: new Date(),
        updated_at: new Date(),
      })
      .returning('*');

    return {
      period: updatedPeriod,
      chargesCreated,
      expensesBilled: expenses.length,
    };
  });
}
