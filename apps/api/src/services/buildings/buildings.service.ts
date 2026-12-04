import { authenticate } from '@feathersjs/authentication';
import { KnexService } from '@feathersjs/knex';
import type { Application } from '@feathersjs/feathers';
import type { Knex } from 'knex';
import { auditLog } from '../../hooks/audit.js';
import { authorize } from '../../hooks/authorize.js';
import { tenantScope } from '../../hooks/tenant-scope.js';

export function registerBuildingsService(app: Application) {
  const db = app.get('db') as Knex;

  app.use(
    'buildings',
    new KnexService({
      Model: db,
      name: 'buildings',
      id: 'id',
      paginate: { default: 50, max: 100 },
    }),
  );

  app.service('buildings').hooks({
    before: {
      all: [authenticate('jwt'), tenantScope()],
      find: [authorize({ roles: ['ADMIN', 'BOARD', 'STAFF', 'OWNER', 'RESIDENT'] })],
      get: [authorize({ roles: ['ADMIN', 'BOARD', 'STAFF', 'OWNER', 'RESIDENT'] })],
      create: [authorize({ roles: ['ADMIN'] })],
      patch: [authorize({ roles: ['ADMIN'] })],
      remove: [authorize({ roles: ['ADMIN'] })],
    },
    after: {
      create: [auditLog('buildings')],
      patch: [auditLog('buildings')],
      remove: [auditLog('buildings')],
    },
  });
}
