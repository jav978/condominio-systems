import { authenticate } from '@feathersjs/authentication';
import { Forbidden } from '@feathersjs/errors';
import { KnexService } from '@feathersjs/knex';
import type { Application } from '@feathersjs/feathers';
import type { Knex } from 'knex';
import { auditLog } from '../../hooks/audit.js';
import { authorize } from '../../hooks/authorize.js';
import type { CondoHookContext } from '../../types.js';

async function filterUserCondominiums(context: CondoHookContext) {
  const user = context.params.user;
  if (!user || user.is_super_admin) return context;

  const db = context.app.get('db') as Knex;
  const rows = await db('memberships')
    .where({ user_id: user.id, is_active: true })
    .select('condominium_id', 'role');

  const ids = rows.map((r) => r.condominium_id);
  if (context.method === 'find') {
    context.params.query = { ...(context.params.query ?? {}), id: { $in: ids } };
  } else if (context.method === 'get' || context.method === 'patch') {
    const targetId = String(context.id ?? '');
    const match = rows.find((r) => r.condominium_id === targetId);
    if (!match) {
      throw new Forbidden('No tienes acceso a este condominio.');
    }
    if (context.method === 'patch' && match.role !== 'ADMIN') {
      throw new Forbidden('Solo un administrador puede modificar este condominio.');
    }
  }

  return context;
}

export function registerCondominiumsService(app: Application) {
  const db = app.get('db') as Knex;

  app.use(
    'condominiums',
    new KnexService({
      Model: db,
      name: 'condominiums',
      id: 'id',
      paginate: { default: 25, max: 100 },
    }),
  );

  app.service('condominiums').hooks({
    before: {
      all: [authenticate('jwt')],
      find: [filterUserCondominiums],
      get: [filterUserCondominiums],
      create: [authorize({ superAdminOnly: true })],
      patch: [filterUserCondominiums],
      remove: [authorize({ superAdminOnly: true })],
    },
    after: {
      create: [auditLog('condominiums')],
      patch: [auditLog('condominiums')],
      remove: [auditLog('condominiums')],
    },
  });
}
