import { authenticate } from '@feathersjs/authentication';
import { MethodNotAllowed } from '@feathersjs/errors';
import { KnexService } from '@feathersjs/knex';
import type { Application } from '@feathersjs/feathers';
import type { Knex } from 'knex';
import { authorize } from '../../hooks/authorize.js';
import { tenantScope } from '../../hooks/tenant-scope.js';

const disallowMutation = () => {
  throw new MethodNotAllowed('audit_logs es de solo lectura.');
};

export function registerAuditLogsService(app: Application) {
  const db = app.get('db') as Knex;

  app.use(
    'audit-logs',
    new KnexService({
      Model: db,
      name: 'audit_logs',
      id: 'id',
      paginate: { default: 50, max: 100 },
    }),
  );

  app.service('audit-logs').hooks({
    before: {
      all: [authenticate('jwt'), tenantScope()],
      find: [authorize({ roles: ['ADMIN', 'BOARD'] })],
      get: [authorize({ roles: ['ADMIN', 'BOARD'] })],
      create: [disallowMutation],
      patch: [disallowMutation],
      update: [disallowMutation],
      remove: [disallowMutation],
    },
  });
}
