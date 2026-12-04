import { authenticate } from '@feathersjs/authentication';
import { MethodNotAllowed } from '@feathersjs/errors';
import { KnexService } from '@feathersjs/knex';
import type { Application } from '@feathersjs/feathers';
import type { Knex } from 'knex';
import { auditLog } from '../../hooks/audit.js';
import { authorize } from '../../hooks/authorize.js';
import { tenantScope } from '../../hooks/tenant-scope.js';

const readOnlyCreateRemove = () => {
  throw new MethodNotAllowed('Los correos entrantes son registrados únicamente por el worker.');
};

export function registerInboundEmailsService(app: Application) {
  const db = app.get('db') as Knex;

  app.use(
    'inbound-emails',
    new KnexService({
      Model: db,
      name: 'inbound_emails',
      id: 'id',
      paginate: { default: 50, max: 100 },
    }),
  );

  app.service('inbound-emails').hooks({
    before: {
      all: [authenticate('jwt'), tenantScope()],
      find: [authorize({ roles: ['ADMIN', 'BOARD'] })],
      get: [authorize({ roles: ['ADMIN', 'BOARD'] })],
      patch: [authorize({ roles: ['ADMIN'] })],
      create: [readOnlyCreateRemove],
      remove: [readOnlyCreateRemove],
    },
    after: {
      patch: [auditLog('inbound_emails')],
    },
  });
}
