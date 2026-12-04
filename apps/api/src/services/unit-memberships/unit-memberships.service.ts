import { authenticate } from '@feathersjs/authentication';
import { BadRequest } from '@feathersjs/errors';
import { KnexService } from '@feathersjs/knex';
import type { Application } from '@feathersjs/feathers';
import type { Knex } from 'knex';
import { auditLog } from '../../hooks/audit.js';
import { authorize } from '../../hooks/authorize.js';
import { tenantScope } from '../../hooks/tenant-scope.js';
import type { CondoHookContext } from '../../types.js';

async function validateSameTenantLinks(context: CondoHookContext) {
  const condoId = context.params.condominiumId;
  if (!condoId || !context.data) return context;
  const db = context.app.get('db') as Knex;

  if (context.data.unit_id) {
    const unit = await db('units')
      .where({ id: context.data.unit_id, condominium_id: condoId })
      .first();
    if (!unit) {
      throw new BadRequest('La unidad no pertenece a este condominio.');
    }
  }
  if (context.data.person_id) {
    const person = await db('people')
      .where({ id: context.data.person_id, condominium_id: condoId, deleted_at: null })
      .first();
    if (!person) {
      throw new BadRequest('La persona no pertenece a este condominio.');
    }
  }
  return context;
}

export function registerUnitMembershipsService(app: Application) {
  const db = app.get('db') as Knex;

  app.use(
    'unit-memberships',
    new KnexService({
      Model: db,
      name: 'unit_memberships',
      id: 'id',
      paginate: { default: 50, max: 100 },
    }),
  );

  app.service('unit-memberships').hooks({
    before: {
      all: [authenticate('jwt'), tenantScope()],
      find: [authorize({ roles: ['ADMIN', 'BOARD', 'STAFF'] })],
      get: [authorize({ roles: ['ADMIN', 'BOARD', 'STAFF'] })],
      create: [authorize({ roles: ['ADMIN'] }), validateSameTenantLinks],
      patch: [authorize({ roles: ['ADMIN'] }), validateSameTenantLinks],
      remove: [authorize({ roles: ['ADMIN'] })],
    },
    after: {
      create: [auditLog('unit_memberships')],
      patch: [auditLog('unit_memberships')],
      remove: [auditLog('unit_memberships')],
    },
  });
}
