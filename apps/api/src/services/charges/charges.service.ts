import { authenticate } from '@feathersjs/authentication';
import { MethodNotAllowed } from '@feathersjs/errors';
import { KnexService } from '@feathersjs/knex';
import type { Application } from '@feathersjs/feathers';
import type { Knex } from 'knex';
import { authorize } from '../../hooks/authorize.js';
import { tenantScope } from '../../hooks/tenant-scope.js';

const immutableCharge = () => {
  throw new MethodNotAllowed('Las cuotas son inmutables; se generan al emitir un período.');
};

export function registerChargesService(app: Application) {
  const db = app.get('db') as Knex;
  app.use(
    'charges',
    new KnexService({ Model: db, name: 'charges', id: 'id', paginate: { default: 50, max: 100 } }),
  );
  app.service('charges').hooks({
    before: {
      all: [authenticate('jwt'), tenantScope()],
      find: [authorize({ roles: ['ADMIN', 'BOARD', 'OWNER'] })],
      get: [authorize({ roles: ['ADMIN', 'BOARD', 'OWNER'] })],
      create: [immutableCharge],
      patch: [immutableCharge],
      remove: [immutableCharge],
    },
  });
}
