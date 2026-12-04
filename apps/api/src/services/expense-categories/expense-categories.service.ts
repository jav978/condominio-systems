import { authenticate } from '@feathersjs/authentication';
import { KnexService } from '@feathersjs/knex';
import type { Application } from '@feathersjs/feathers';
import type { Knex } from 'knex';
import { auditLog } from '../../hooks/audit.js';
import { authorize } from '../../hooks/authorize.js';
import { tenantScope } from '../../hooks/tenant-scope.js';

export function registerExpenseCategoriesService(app: Application) {
  const db = app.get('db') as Knex;
  app.use(
    'expense-categories',
    new KnexService({ Model: db, name: 'expense_categories', id: 'id', paginate: { default: 100, max: 100 } }),
  );
  app.service('expense-categories').hooks({
    before: {
      all: [authenticate('jwt'), tenantScope()],
      find: [authorize({ roles: ['ADMIN', 'BOARD', 'STAFF'] })],
      get: [authorize({ roles: ['ADMIN', 'BOARD', 'STAFF'] })],
      create: [authorize({ roles: ['ADMIN'] })],
      patch: [authorize({ roles: ['ADMIN'] })],
      remove: [authorize({ roles: ['ADMIN'] })],
    },
    after: {
      create: [auditLog('expense_categories')],
      patch: [auditLog('expense_categories')],
      remove: [auditLog('expense_categories')],
    },
  });
}
