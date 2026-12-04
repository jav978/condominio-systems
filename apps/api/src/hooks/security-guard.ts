import { BadRequest } from '@feathersjs/errors';
import type { Knex } from 'knex';
import type { Redis } from 'ioredis';
import { assertClockIntegrity } from '../domain/security/clock-guard.js';
import type { CondoHookContext } from '../types.js';

const FORBIDDEN_QUERY_OPERATORS = new Set(['$regex', '$where', '$expr', '$function', '$text']);
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const SQL_KEY_RE = /^[a-zA-Z0-9_$.]+$/;

export function sanitizeQueryObject(obj: unknown, depth = 0): void {
  if (!obj || typeof obj !== 'object' || depth > 5) return;
  for (const [key, val] of Object.entries(obj as Record<string, unknown>)) {
    if (FORBIDDEN_QUERY_OPERATORS.has(key)) {
      throw new BadRequest(`Operador de consulta no permitido: ${key}`);
    }
    if (!SQL_KEY_RE.test(key)) {
      throw new BadRequest(`Parámetro de consulta inválido: ${key}`);
    }
    if (val && typeof val === 'object') {
      sanitizeQueryObject(val, depth + 1);
    }
  }
}

export function securityQueryGuard(options: { uuidId?: boolean } = {}) {
  const checkUuid = options.uuidId ?? true;
  return async (context: CondoHookContext) => {
    if (context.params.query) {
      sanitizeQueryObject(context.params.query);
    }
    if (
      checkUuid &&
      context.id !== undefined &&
      context.id !== null &&
      typeof context.id === 'string' &&
      !UUID_RE.test(context.id) &&
      !/^\d+$/.test(context.id)
    ) {
      throw new BadRequest('Identificador de recurso inválido en la URL.');
    }
    return context;
  };
}

export function clockIntegrityGuard() {
  return async (context: CondoHookContext) => {
    const db = context.app.get('db') as Knex;
    const redis = context.app.get('redis') as Redis | undefined;
    await assertClockIntegrity(db, redis);
    return context;
  };
}
