import { Forbidden } from '@feathersjs/errors';
import type { Knex } from 'knex';
import type { Redis } from 'ioredis';

const MAX_BACKWARD_DRIFT_MS = 120_000; // 2 minutos de tolerancia NTP
const HWM_KEY = 'sec:clock:hwm';

export interface ClockCheckResult {
  ok: boolean;
  nowMs: number;
  highWaterMarkMs: number;
  driftMs: number;
}

/**
 * Compara el reloj actual contra la marca de tiempo más alta registrada (High-Water Mark).
 * Si el reloj del sistema/BIOS fue atrasado manualmente (> 2 min), bloquea la operación.
 */
export function evaluateClockIntegrity(nowMs: number, highWaterMarkMs: number): ClockCheckResult {
  const driftMs = highWaterMarkMs - nowMs;
  return {
    ok: driftMs <= MAX_BACKWARD_DRIFT_MS,
    nowMs,
    highWaterMarkMs,
    driftMs,
  };
}

export async function assertClockIntegrity(db: Knex, redis?: Redis): Promise<void> {
  const nowMs = Date.now();
  let hwmMs = 0;

  try {
    const cached = await redis?.get(HWM_KEY);
    if (cached) hwmMs = Math.max(hwmMs, Number(cached));
  } catch {
    // Continuar con verificación en PostgreSQL
  }

  try {
    const lastAudit = await db('audit_logs')
      .max<{ max: Date | string | null }>('created_at as max')
      .first();
    if (lastAudit?.max) {
      hwmMs = Math.max(hwmMs, new Date(lastAudit.max).getTime());
    }
  } catch {
    // Tabla aún vacía o no migrada
  }

  const check = evaluateClockIntegrity(nowMs, hwmMs);
  if (!check.ok) {
    throw new Forbidden(
      'Anomalía detectada en la fecha/hora del sistema (reloj atrasado). Operación financiera bloqueada por seguridad.',
    );
  }

  if (nowMs > hwmMs) {
    try {
      await redis?.set(HWM_KEY, String(nowMs));
    } catch {
      // Ignorar si Redis no está disponible
    }
  }
}
