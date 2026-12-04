import { authenticate } from '@feathersjs/authentication';
import { KnexService } from '@feathersjs/knex';
import type { Application, Id, Params } from '@feathersjs/feathers';
import type { Knex } from 'knex';
import { auditLog } from '../../hooks/audit.js';
import { authorize } from '../../hooks/authorize.js';
import { tenantScope } from '../../hooks/tenant-scope.js';
import type { CondoHookContext, CondoParams } from '../../types.js';

class PeopleService extends KnexService {
  // Soft delete en CRM: nunca borra físicamente registros referenciados
  override async remove(id: Id | null, params?: Params) {
    if (!id) {
      return super.remove(id, params);
    }
    return this.patch(id, { deleted_at: new Date() }, params);
  }
}

function excludeDeleted(context: CondoHookContext) {
  const query = (context.params.query ??= {});
  if (query.deleted_at === undefined) {
    query.deleted_at = null;
  }
  return context;
}

function extractInlineEmail(context: CondoHookContext) {
  if (context.data && typeof context.data.primaryEmail === 'string') {
    (context.params as any)._inlinePrimaryEmail = context.data.primaryEmail.trim().toLowerCase();
    delete context.data.primaryEmail;
  }
  return context;
}

async function createInlineEmail(context: CondoHookContext) {
  const email = (context.params as any)._inlinePrimaryEmail as string | undefined;
  const person = context.result;
  const condoId = (context.params as CondoParams).condominiumId;
  if (!email || !person?.id || !condoId) return context;

  const db = context.app.get('db') as Knex;
  await db('person_emails')
    .insert({
      condominium_id: condoId,
      person_id: person.id,
      email,
      is_primary: true,
      is_verified: true,
      verified_at: new Date(),
    })
    .onConflict(['condominium_id', 'email'])
    .ignore();

  return context;
}

export function registerPeopleService(app: Application) {
  const db = app.get('db') as Knex;

  app.use(
    'people',
    new PeopleService({
      Model: db,
      name: 'people',
      id: 'id',
      paginate: { default: 50, max: 100 },
    }),
  );

  app.service('people').hooks({
    before: {
      all: [authenticate('jwt'), tenantScope()],
      find: [authorize({ roles: ['ADMIN', 'BOARD', 'STAFF'] }), excludeDeleted],
      get: [authorize({ roles: ['ADMIN', 'BOARD', 'STAFF'] }), excludeDeleted],
      create: [authorize({ roles: ['ADMIN'] }), extractInlineEmail],
      patch: [authorize({ roles: ['ADMIN'] })],
      remove: [authorize({ roles: ['ADMIN'] })],
    },
    after: {
      create: [createInlineEmail, auditLog('people')],
      patch: [auditLog('people')],
      remove: [auditLog('people')],
    },
  });
}
