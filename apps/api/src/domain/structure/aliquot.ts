import { Decimal } from '@condo/shared';
import type { Knex } from 'knex';

export interface AliquotSummary {
  totalUnits: number;
  sum: string;
  isExact100: boolean;
  isValidForBilling: boolean;
  diffFrom100: string;
}

/**
 * Calcula la suma exacta de alícuotas con aritmética decimal.
 * En Venezuela muchos documentos de condominio suman 99.995% por redondeo registral,
 * por lo que `isValidForBilling` acepta tolerancia de ±0.10%.
 */
export function evaluateAliquots(aliquots: ReadonlyArray<Decimal.Value>): AliquotSummary {
  const sumDec = aliquots.reduce<Decimal>(
    (acc, val) => acc.plus(new Decimal(val || 0)),
    new Decimal(0),
  );
  const target = new Decimal(100);
  const diff = target.minus(sumDec);

  return {
    totalUnits: aliquots.length,
    sum: sumDec.toFixed(6),
    isExact100: diff.isZero(),
    isValidForBilling: diff.abs().lte('0.10'),
    diffFrom100: diff.toFixed(6),
  };
}

export async function getCondominiumAliquotSummary(
  db: Knex,
  condominiumId: string,
): Promise<AliquotSummary> {
  const rows = await db('units')
    .where({ condominium_id: condominiumId, is_active: true })
    .select<{ aliquot: string }[]>('aliquot');

  return evaluateAliquots(rows.map((r) => r.aliquot));
}
