import type { Knex } from 'knex';
import type { CondoHookContext } from '../types.js';

const REDACT_KEYS = new Set(['password', 'password_hash', 'passwordHash', 'totp_secret_enc', 'password_enc']);

function sanitizePayload(value: unknown): unknown {
  if (!value || typeof value !== 'object') return value;
  if (Array.isArray(value)) return value.map(sanitizePayload);
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
    out[k] = REDACT_KEYS.has(k) ? '[REDACTED]' : sanitizePayload(v);
  }
  return out;
}

const METHOD_TO_ACTION: Record<string, string> = {
  create: 'CREATE',
  patch: 'UPDATE',
  update: 'UPDATE',
  remove: 'DELETE',
};

/**
 * Hook posterior que registra mutaciones en `audit_logs` (tabla append-only).
 */
export function auditLog(entity: string) {
  return async (context: CondoHookContext) => {
    const action = METHOD_TO_ACTION[context.method];
    if (!action) return context;

    const db = context.app.get('db') as Knex;
    const result = context.result;
    const entityId =
      typeof context.id === 'string'
        ? context.id
        : result && typeof result === 'object' && 'id' in result
          ? String((result as { id: unknown }).id)
          : null;

    await db('audit_logs').insert({
      condominium_id: context.params.condominiumId ?? null,
      user_id: context.params.user?.id ?? null,
      action,
      entity,
      entity_id: entityId,
      before: null,
      after: sanitizePayload(result),
      ip: context.params.ip ?? null,
      user_agent: (context.params.headers?.['user-agent'] as string | undefined) ?? null,
      request_id: context.params.requestId ?? null,
    });

    return context;
  };
}
