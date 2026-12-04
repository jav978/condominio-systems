import { describe, expect, it } from 'vitest';
import { allocatePaymentFifo } from '../src/domain/finance/payments.js';

describe('Fase 4 — Asignación FIFO de pagos a cuotas', () => {
  it('cubre cuotas más antiguas primero, deja parcial la siguiente y calcula saldo a favor', () => {
    const openCharges = [
      { id: 'c1', amount: '100.00', amount_paid: '0.00', balance: '100.00' },
      { id: 'c2', amount: '100.00', amount_paid: '20.00', balance: '80.00' },
    ];

    // Pago parcial de 130 -> c1 PAID (100), c2 PARTIAL (+30 = 50), sin saldo a favor
    const partial = allocatePaymentFifo('130.00', openCharges);
    expect(partial.allocations).toEqual([
      { chargeId: 'c1', applied: '100.00', newAmountPaid: '100.00', newStatus: 'PAID' },
      { chargeId: 'c2', applied: '30.00', newAmountPaid: '50.00', newStatus: 'PARTIAL' },
    ]);
    expect(partial.creditBalance).toBe('0.00');

    // Pago excedente de 200 -> c1 PAID (100), c2 PAID (80), saldo a favor 20.00
    const over = allocatePaymentFifo('200.00', openCharges);
    expect(over.allocations[0]?.newStatus).toBe('PAID');
    expect(over.allocations[1]?.newStatus).toBe('PAID');
    expect(over.creditBalance).toBe('20.00');
  });
});
