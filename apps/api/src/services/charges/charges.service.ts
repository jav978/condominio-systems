import { authenticate } from '@feathersjs/authentication';
import { MethodNotAllowed } from '@feathersjs/errors';
import { KnexService } from '@feathersjs/knex';
import type { Application } from '@feathersjs/feathers';
import type { Knex } from 'knex';
import { authorize } from '../../hooks/authorize.js';
import { tenantScope } from '../../hooks/tenant-scope.js';
import type { CondoHookContext } from '../../types.js';

const immutableCharge = () => {
  throw new MethodNotAllowed('Las cuotas son inmutables; se generan al emitir un período.');
};

export async function resolveOwnerUnitIds(
  db: Knex,
  condoId: string,
  userId?: string,
  userEmail?: string,
): Promise<string[]> {
  if (!userId && !userEmail) return [];

  const personRows = await db('people as p')
    .leftJoin('person_emails as pe', 'pe.person_id', 'p.id')
    .where('p.condominium_id', condoId)
    .whereNull('p.deleted_at')
    .andWhere((qb) => {
      if (userId) qb.where('p.user_id', userId);
      if (userEmail) qb.orWhereRaw('LOWER(pe.email) = ?', [userEmail.trim().toLowerCase()]);
    })
    .distinct('p.id');

  const personIds = personRows.map((r: any) => r.id).filter(Boolean);
  if (!personIds.length) return [];

  const unitRows = await db('unit_memberships')
    .where({ condominium_id: condoId })
    .whereIn('person_id', personIds)
    .distinct('unit_id');

  return unitRows.map((r: any) => r.unit_id).filter(Boolean);
}

async function scopeOwnerCharges(context: CondoHookContext) {
  const role = context.params.membershipRole;
  if (role !== 'OWNER' && role !== 'RESIDENT') return context;

  const db = context.app.get('db') as Knex;
  const condoId = context.params.condominiumId!;
  const unitIds = await resolveOwnerUnitIds(
    db,
    condoId,
    context.params.user?.id,
    context.params.user?.email,
  );

  const query = (context.params.query ??= {});
  if (unitIds.length > 0) {
    query.unit_id = unitIds.length === 1 ? unitIds[0] : { $in: unitIds };
  } else {
    // Si el usuario propietario aún no tiene ficha vinculada, no exponer cuotas de terceros
    query.unit_id = '00000000-0000-0000-0000-000000000000';
  }
  return context;
}

export function registerChargesService(app: Application) {
  const db = app.get('db') as Knex;
  app.use(
    'charges',
    new KnexService({ Model: db, name: 'charges', id: 'id', paginate: { default: 50, max: 100 } }),
  );
  app.service('charges').hooks({
    before: {
      all: [authenticate('jwt'), tenantScope()],
      find: [authorize({ roles: ['ADMIN', 'BOARD', 'OWNER'] }), scopeOwnerCharges],
      get: [authorize({ roles: ['ADMIN', 'BOARD', 'OWNER'] }), scopeOwnerCharges],
      create: [immutableCharge],
      patch: [immutableCharge],
      remove: [immutableCharge],
    },
  });
}
