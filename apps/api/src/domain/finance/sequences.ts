import type { Knex } from 'knex';

/**
 * Genera correlativos sin huecos dentro de la misma transacción contable.
 * Ejemplo: GST-2026-000001, REC-2026-000001, PAG-2026-000001
 */
export async function nextSequenceNumber(
  trx: Knex.Transaction | Knex,
  condominiumId: string,
  key: 'EXPENSE' | 'CHARGE' | 'PAYMENT',
  year: number,
  prefix: string,
): Promise<string> {
  const result = await trx.raw<{ rows: Array<{ last_value: string }> }>(
    `
    INSERT INTO sequences (condominium_id, key, year, last_value)
    VALUES (?, ?, ?, 1)
    ON CONFLICT (condominium_id, key, year)
    DO UPDATE SET last_value = sequences.last_value + 1
    RETURNING last_value
    `,
    [condominiumId, key, year],
  );
  const seq = Number(result.rows[0]?.last_value ?? 1);
  return `${prefix}-${year}-${String(seq).padStart(6, '0')}`;
}
