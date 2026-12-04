import { authenticate } from '@feathersjs/authentication';
import { KnexService } from '@feathersjs/knex';
import type { Application } from '@feathersjs/feathers';
import type { Knex } from 'knex';
import type { Redis } from 'ioredis';
import { auditLog } from '../../hooks/audit.js';
import { authorize } from '../../hooks/authorize.js';
import { tenantScope } from '../../hooks/tenant-scope.js';
import type { CondoHookContext } from '../../types.js';

function cacheKey(condominiumId: string) {
  return `cache:settings:${condominiumId}`;
}

async function readSettingsCache(context: CondoHookContext) {
  const condoId = context.params.condominiumId;
  if (!condoId) return context;
  const redis = context.app.get('redis') as Redis;
  const cached = await redis.get(cacheKey(condoId));
  if (cached) {
    context.result = JSON.parse(cached);
  }
  return context;
}

async function writeSettingsCache(context: CondoHookContext) {
  const condoId = context.params.condominiumId;
  if (!condoId || !context.result) return context;
  const redis = context.app.get('redis') as Redis;
  await redis.set(cacheKey(condoId), JSON.stringify(context.result), 'EX', 300);
  return context;
}

async function invalidateSettingsCache(context: CondoHookContext) {
  const condoId = context.params.condominiumId;
  if (!condoId) return context;
  const redis = context.app.get('redis') as Redis;
  await redis.del(cacheKey(condoId));
  return context;
}

export function registerSettingsService(app: Application) {
  const db = app.get('db') as Knex;

  app.use(
    'settings',
    new KnexService({
      Model: db,
      name: 'settings',
      id: 'id',
      paginate: { default: 100, max: 100 },
    }),
  );

  app.service('settings').hooks({
    before: {
      all: [authenticate('jwt'), tenantScope()],
      find: [authorize({ roles: ['ADMIN', 'BOARD', 'STAFF', 'OWNER', 'RESIDENT'] }), readSettingsCache],
      get: [authorize({ roles: ['ADMIN', 'BOARD'] })],
      create: [authorize({ roles: ['ADMIN'] })],
      patch: [authorize({ roles: ['ADMIN'] })],
      remove: [authorize({ roles: ['ADMIN'] })],
    },
    after: {
      find: [writeSettingsCache],
      create: [invalidateSettingsCache, auditLog('settings')],
      patch: [invalidateSettingsCache, auditLog('settings')],
      remove: [invalidateSettingsCache, auditLog('settings')],
    },
  });
}
