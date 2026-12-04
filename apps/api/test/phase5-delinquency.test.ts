import { describe, expect, it } from 'vitest';
import {
  classifyAgingBucket,
  computeDaysOverdue,
  convertUsdToVes,
} from '../src/domain/finance/delinquency.js';

describe('Fase 5 — Morosidad y Dualidad de Moneda (USD / Bs. BCV)', () => {
  it('calcula correctamente días de mora sin valores negativos', () => {
    const ref = new Date('2026-11-15T12:00:00Z');
    expect(computeDaysOverdue('2026-11-20', ref)).toBe(0);
    expect(computeDaysOverdue('2026-11-15', ref)).toBe(0);
    expect(computeDaysOverdue('2026-10-15', ref)).toBe(31);
  });

  it('clasifica correctamente los tramos de antigüedad (aging buckets)', () => {
    expect(classifyAgingBucket(0, 15.94)).toBe('CURRENT');
    expect(classifyAgingBucket(45, 0)).toBe('CURRENT');
    expect(classifyAgingBucket(15, 15.94)).toBe('1_30');
    expect(classifyAgingBucket(45, 15.94)).toBe('31_60');
    expect(classifyAgingBucket(75, 15.94)).toBe('61_90');
    expect(classifyAgingBucket(120, 15.94)).toBe('90_PLUS');
  });

  it('convierte montos de US$ a Bolívares con precisión decimal a tasa BCV', () => {
    expect(convertUsdToVes('15.94', 45.25)).toBe('721.28');
    expect(convertUsdToVes('572.09', 41.5)).toBe('23741.74');
  });
});
