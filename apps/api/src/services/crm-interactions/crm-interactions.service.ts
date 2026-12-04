import { authenticate } from '@feathersjs/authentication';
import { KnexService } from '@feathersjs/knex';
import type { Application } from '@feathersjs/feathers';
import type { Knex } from 'knex';
import { auditLog } from '../../hooks/audit.js';
import { authorize } from '../../hooks/authorize.js';
import { tenantScope } from '../../hooks/tenant-scope.js';
import type { CondoHookContext } from '../../types.js';

function attachCreator(context: CondoHookContext) {
  if (context.data && context.params.user?.id) {
    context.data.created_by = context.params.user.id;
  }
  return context;
}

export function registerCrmInteractionsService(app: Application) {
  const db = app.get('db') as Knex;

  app.use(
    'crm-interactions',
    new KnexService({
      Model: db,
      name: 'crm_interactions',
      id: 'id',
      paginate: { default: 50, max: 100 },
    }),
  );

  app.service('crm-interactions').hooks({
    before: {
      all: [authenticate('jwt'), tenantScope()],
      find: [authorize({ roles: ['ADMIN', 'BOARD', 'STAFF'] })],
      get: [authorize({ roles: ['ADMIN', 'BOARD', 'STAFF'] })],
      create: [authorize({ roles: ['ADMIN', 'STAFF'] }), attachCreator],
      patch: [authorize({ roles: ['ADMIN', 'STAFF'] })],
      remove: [authorize({ roles: ['ADMIN'] })],
    },
    after: {
      create: [auditLog('crm_interactions')],
      patch: [auditLog('crm_interactions')],
      remove: [auditLog('crm_interactions')],
    },
  });
}
