import { authenticate } from '@feathersjs/authentication';
import { KnexService } from '@feathersjs/knex';
import type { Application } from '@feathersjs/feathers';
import type { Knex } from 'knex';
import { auditLog } from '../../hooks/audit.js';
import { authorize } from '../../hooks/authorize.js';
import { tenantScope } from '../../hooks/tenant-scope.js';

export function registerMembershipsService(app: Application) {
  const db = app.get('db') as Knex;

  app.use(
    'memberships',
    new KnexService({
      Model: db,
      name: 'memberships',
      id: 'id',
      paginate: { default: 50, max: 100 },
    }),
  );

  app.service('memberships').hooks({
    before: {
      all: [authenticate('jwt'), tenantScope()],
      find: [authorize({ roles: ['ADMIN', 'BOARD'] })],
      get: [authorize({ roles: ['ADMIN', 'BOARD'] })],
      create: [authorize({ roles: ['ADMIN'] })],
      patch: [authorize({ roles: ['ADMIN'] })],
      remove: [authorize({ roles: ['ADMIN'] })],
    },
    after: {
      create: [auditLog('memberships')],
      patch: [auditLog('memberships')],
      remove: [auditLog('memberships')],
    },
  });
}
