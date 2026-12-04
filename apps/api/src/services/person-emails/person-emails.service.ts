import { authenticate } from '@feathersjs/authentication';
import { BadRequest } from '@feathersjs/errors';
import { KnexService } from '@feathersjs/knex';
import type { Application } from '@feathersjs/feathers';
import type { Knex } from 'knex';
import { auditLog } from '../../hooks/audit.js';
import { authorize } from '../../hooks/authorize.js';
import { tenantScope } from '../../hooks/tenant-scope.js';
import type { CondoHookContext } from '../../types.js';

export function normalizePersonEmail(context: CondoHookContext) {
  if (!context.data) return context;
  if (typeof context.data.email === 'string') {
    const clean = context.data.email.trim().toLowerCase();
    if (!clean.includes('@')) {
      throw new BadRequest('Correo electrónico inválido.');
    }
    context.data.email = clean;
  }
  return context;
}

async function ensureSinglePrimary(context: CondoHookContext) {
  const result = context.result;
  if (!result?.is_primary || !result?.person_id || !result?.id) return context;
  const db = context.app.get('db') as Knex;
  await db('person_emails')
    .where({ person_id: result.person_id })
    .andWhereNot({ id: result.id })
    .update({ is_primary: false });
  return context;
}

export function registerPersonEmailsService(app: Application) {
  const db = app.get('db') as Knex;

  app.use(
    'person-emails',
    new KnexService({
      Model: db,
      name: 'person_emails',
      id: 'id',
      paginate: { default: 50, max: 100 },
    }),
  );

  app.service('person-emails').hooks({
    before: {
      all: [authenticate('jwt'), tenantScope()],
      find: [authorize({ roles: ['ADMIN', 'BOARD', 'STAFF'] })],
      get: [authorize({ roles: ['ADMIN', 'BOARD', 'STAFF'] })],
      create: [authorize({ roles: ['ADMIN'] }), normalizePersonEmail],
      patch: [authorize({ roles: ['ADMIN'] }), normalizePersonEmail],
      remove: [authorize({ roles: ['ADMIN'] })],
    },
    after: {
      create: [ensureSinglePrimary, auditLog('person_emails')],
      patch: [ensureSinglePrimary, auditLog('person_emails')],
      remove: [auditLog('person_emails')],
    },
  });
}
