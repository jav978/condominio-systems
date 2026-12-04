import { describe, expect, it } from 'vitest';
import {
  validateAnnouncementInput,
  validateBillingPeriodInput,
  validateExpenseInput,
} from '../src/hooks/validate-finance.js';

describe('Robustez — Validación estricta contra datos inválidos', () => {
  it('rechaza gastos con monto <= 0, descripción corta o vencimiento anterior a emisión', () => {
    expect(() =>
      validateExpenseInput({ data: { description: 'OK', total: '100' } } as any),
    ).toThrow(/al menos 3 caracteres/i);

    expect(() =>
      validateExpenseInput({ data: { description: 'Reparación', total: '-50' } } as any),
    ).toThrow(/mayor a 0/i);

    expect(() =>
      validateExpenseInput({
        data: {
          description: 'Reparación',
          total: '100',
          issue_date: '2026-11-20',
          due_date: '2026-11-10',
        },
      } as any),
    ).toThrow(/anterior a la fecha de emisión/i);
  });

  it('rechaza períodos con mes inválido o fondo de reserva fuera de 0..50 %', () => {
    expect(() =>
      validateBillingPeriodInput({ data: { label: 'Mes 13', year: 2026, month: 13 } } as any),
    ).toThrow(/entre 1 y 12/i);

    expect(() =>
      validateBillingPeriodInput({
        data: { label: 'Nov 2026', year: 2026, month: 11, reserve_pct: 80 },
      } as any),
    ).toThrow(/entre 0 % y 50 %/i);
  });

  it('rechaza avisos vacíos o muy cortos', () => {
    expect(() =>
      validateAnnouncementInput({ data: { title: 'Hi', body: 'Contenido válido' } } as any),
    ).toThrow(/al menos 3 caracteres/i);
  });
});
