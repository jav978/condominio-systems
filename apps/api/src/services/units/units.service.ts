import { authenticate } from '@feathersjs/authentication';
import { BadRequest } from '@feathersjs/errors';
import { KnexService } from '@feathersjs/knex';
import { Decimal } from '@condo/shared';
import type { Application, Params } from '@feathersjs/feathers';
import type { Knex } from 'knex';
import { getCondominiumAliquotSummary } from '../../domain/structure/aliquot.js';
import { auditLog } from '../../hooks/audit.js';
import { authorize } from '../../hooks/authorize.js';
import { tenantScope } from '../../hooks/tenant-scope.js';
import type { CondoHookContext, CondoParams } from '../../types.js';

export function validateUnitPayload(context: CondoHookContext) {
  if (!context.data) return context;
  const rows = Array.isArray(context.data) ? context.data : [context.data];

  for (const row of rows) {
    if (row.aliquot !== undefined && row.aliquot !== null) {
      const val = new Decimal(row.aliquot);
      if (val.lt(0) || val.gt(100)) {
        throw new BadRequest('La alícuota debe estar entre 0 y 100.');
      }
      row.aliquot = val.toFixed(6);
    }
    if (typeof row.code === 'string') {
      row.code = row.code.trim().toUpperCase();
    }
  }
  return context;
}

class UnitsService extends KnexService {
  async aliquotSummary(_data: unknown, params: Params) {
    const condoParams = params as CondoParams;
    const db = this.options.Model as Knex;
    return getCondominiumAliquotSummary(db, condoParams.condominiumId!);
  }
}

export function registerUnitsService(app: Application) {
  const db = app.get('db') as Knex;

  app.use(
    'units',
    new UnitsService({
      Model: db,
      name: 'units',
      id: 'id',
      multi: ['create'],
      paginate: { default: 50, max: 100 },
    }),
    {
      methods: ['find', 'get', 'create', 'patch', 'remove', 'aliquotSummary'],
    },
  );

  (app.service('units') as any).hooks({
    before: {
      all: [authenticate('jwt'), tenantScope()],
      find: [authorize({ roles: ['ADMIN', 'BOARD', 'STAFF', 'OWNER', 'RESIDENT'] })],
      get: [authorize({ roles: ['ADMIN', 'BOARD', 'STAFF', 'OWNER', 'RESIDENT'] })],
      aliquotSummary: [authorize({ roles: ['ADMIN', 'BOARD'] })],
      create: [authorize({ roles: ['ADMIN'] }), validateUnitPayload],
      patch: [authorize({ roles: ['ADMIN'] }), validateUnitPayload],
      remove: [authorize({ roles: ['ADMIN'] })],
    },
    after: {
      create: [auditLog('units')],
      patch: [auditLog('units')],
      remove: [auditLog('units')],
    },
  });
}
