import { BadRequest, NotFound } from '@feathersjs/errors';
import { roundMoney } from '@condo/shared';
import { Decimal } from '@condo/shared';
import type { Knex } from 'knex';

export interface OpenCharge {
  id: string;
  balance: Decimal.Value;
  amount_paid: Decimal.Value;
  amount: Decimal.Value;
}

export interface FifoAllocationPlan {
  allocations: Array<{
    chargeId: string;
    applied: string;
    newAmountPaid: string;
    newStatus: 'PAID' | 'PARTIAL';
  }>;
  creditBalance: string;
}

/**
 * Función pura que distribuye un pago en orden FIFO (cuotas más antiguas primero)
 * y calcula cualquier saldo a favor restante.
 */
export function allocatePaymentFifo(
  paymentAmountBase: Decimal.Value,
  openCharges: readonly OpenCharge[],
): FifoAllocationPlan {
  let remaining = roundMoney(paymentAmountBase);
  const allocations: FifoAllocationPlan['allocations'] = [];

  for (const ch of openCharges) {
    if (remaining.lte(0)) break;
    const balance = roundMoney(ch.balance);
    if (balance.lte(0)) continue;

    const applied = remaining.gte(balance) ? balance : remaining;
    const newAmountPaid = roundMoney(new Decimal(ch.amount_paid).plus(applied));
    const totalAmount = roundMoney(ch.amount);
    const newStatus: 'PAID' | 'PARTIAL' = newAmountPaid.gte(totalAmount) ? 'PAID' : 'PARTIAL';

    allocations.push({
      chargeId: ch.id,
      applied: applied.toFixed(2),
      newAmountPaid: newAmountPaid.toFixed(2),
      newStatus,
    });

    remaining = roundMoney(remaining.minus(applied));
  }

  return {
    allocations,
    creditBalance: remaining.toFixed(2),
  };
}

export async function verifyPaymentFifo(
  db: Knex,
  condominiumId: string,
  paymentId: string,
  userId: string | null,
) {
  return db.transaction(async (trx) => {
    const payment = await trx('payments')
      .where({ id: paymentId, condominium_id: condominiumId })
      .forUpdate()
      .first();

    if (!payment) throw new NotFound('Pago no encontrado.');
    if (payment.status !== 'REPORTED') {
      throw new BadRequest(`Solo se pueden verificar pagos en estado REPORTED (actual: ${payment.status}).`);
    }

    const openCharges = await trx('charges')
      .where({ condominium_id: condominiumId, unit_id: payment.unit_id })
      .whereIn('status', ['OVERDUE', 'PARTIAL', 'PENDING'])
      .andWhere('balance', '>', 0)
      .orderBy('due_date', 'asc')
      .orderBy('created_at', 'asc')
      .forUpdate()
      .select<OpenCharge[]>('id', 'balance', 'amount_paid', 'amount');

    const plan = allocatePaymentFifo(payment.amount_base, openCharges);

    for (const alloc of plan.allocations) {
      await trx('payment_allocations').insert({
        payment_id: payment.id,
        charge_id: alloc.chargeId,
        amount: alloc.applied,
      });

      await trx('charges').where({ id: alloc.chargeId }).update({
        amount_paid: alloc.newAmountPaid,
        status: alloc.newStatus,
        updated_at: new Date(),
      });
    }

    await trx('ledger_entries').insert({
      condominium_id: condominiumId,
      unit_id: payment.unit_id,
      entry_date: payment.paid_at,
      type: 'PAYMENT',
      ref_entity: 'payments',
      ref_id: payment.id,
      debit: '0.00',
      credit: payment.amount_base,
      description: `Pago verificado ${payment.number}${payment.bank_reference ? ` (Ref: ${payment.bank_reference})` : ''}`,
      created_by: userId,
    });

    const [updatedPayment] = await trx('payments')
      .where({ id: payment.id })
      .update({
        status: 'VERIFIED',
        verified_by: userId,
        verified_at: new Date(),
        updated_at: new Date(),
      })
      .returning('*');

    return {
      payment: updatedPayment,
      allocations: plan.allocations,
      creditBalance: plan.creditBalance,
    };
  });
}
