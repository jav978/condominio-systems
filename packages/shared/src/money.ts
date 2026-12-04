import { Decimal } from 'decimal.js';

/**
 * Redondeo bancario (ROUND_HALF_EVEN) a 2 decimales para cálculos financieros.
 */
export function roundMoney(value: Decimal.Value): Decimal {
  return new Decimal(value).toDecimalPlaces(2, Decimal.ROUND_HALF_EVEN);
}

/**
 * Distribuye un total exacto entre unidades según alícuota (porcentaje sobre 100),
 * ajustando cualquier residuo de redondeo en la unidad con mayor alícuota para
 * garantizar suma exacta sin pérdida de centavos.
 */
export function distributeByAliquot<T extends { id: string; aliquot: Decimal.Value }>(
  total: Decimal.Value,
  units: readonly T[],
): Array<{ id: string; amount: string }> {
  if (units.length === 0) return [];
  const totalDec = roundMoney(total);

  const items = units.map((u) => ({
    id: u.id,
    aliquot: new Decimal(u.aliquot),
    amount: roundMoney(totalDec.mul(u.aliquot).div(100)),
  }));

  const allocated = items.reduce((acc, item) => acc.plus(item.amount), new Decimal(0));
  const diff = totalDec.minus(allocated);

  if (!diff.isZero()) {
    let maxIdx = 0;
    for (let i = 1; i < items.length; i++) {
      if (items[i]!.aliquot.gt(items[maxIdx]!.aliquot)) {
        maxIdx = i;
      }
    }
    items[maxIdx]!.amount = items[maxIdx]!.amount.plus(diff);
  }

  return items.map((item) => ({
    id: item.id,
    amount: item.amount.toFixed(2),
  }));
}
