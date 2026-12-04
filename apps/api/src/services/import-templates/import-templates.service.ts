import { authenticate } from '@feathersjs/authentication';
import { KnexService } from '@feathersjs/knex';
import type { Application } from '@feathersjs/feathers';
import type { Knex } from 'knex';
import { auditLog } from '../../hooks/audit.js';
import { authorize } from '../../hooks/authorize.js';
import { tenantScope } from '../../hooks/tenant-scope.js';

export function registerImportTemplatesService(app: Application) {
  const db = app.get('db') as Knex;

  app.use(
    'import-templates',
    new KnexService({
      Model: db,
      name: 'import_templates',
      id: 'id',
      paginate: { default: 50, max: 100 },
    }),
  );

  app.service('import-templates').hooks({
    before: {
      all: [authenticate('jwt'), tenantScope()],
      find: [authorize({ roles: ['ADMIN', 'BOARD'] })],
      get: [authorize({ roles: ['ADMIN', 'BOARD'] })],
      create: [authorize({ roles: ['ADMIN'] })],
      patch: [authorize({ roles: ['ADMIN'] })],
      remove: [authorize({ roles: ['ADMIN'] })],
    },
    after: {
      create: [auditLog('import_templates')],
      patch: [auditLog('import_templates')],
      remove: [auditLog('import_templates')],
    },
  });
}
