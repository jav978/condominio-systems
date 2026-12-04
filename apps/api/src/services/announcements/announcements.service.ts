import { authenticate } from '@feathersjs/authentication';
import { KnexService } from '@feathersjs/knex';
import type { Application } from '@feathersjs/feathers';
import type { Knex } from 'knex';
import { auditLog } from '../../hooks/audit.js';
import { authorize } from '../../hooks/authorize.js';
import { tenantScope } from '../../hooks/tenant-scope.js';
import { validateAnnouncementInput } from '../../hooks/validate-finance.js';
import type { CondoHookContext } from '../../types.js';

function attachAuthor(context: CondoHookContext) {
  if (context.data && context.params.user?.id) {
    context.data.created_by = context.params.user.id;
  }
  return context;
}

export function registerAnnouncementsService(app: Application) {
  const db = app.get('db') as Knex;
  app.use(
    'announcements',
    new KnexService({ Model: db, name: 'announcements', id: 'id', paginate: { default: 25, max: 100 } }),
  );
  app.service('announcements').hooks({
    before: {
      all: [authenticate('jwt'), tenantScope()],
      find: [authorize({ roles: ['ADMIN', 'BOARD', 'STAFF', 'OWNER', 'RESIDENT'] })],
      get: [authorize({ roles: ['ADMIN', 'BOARD', 'STAFF', 'OWNER', 'RESIDENT'] })],
      create: [authorize({ roles: ['ADMIN'] }), validateAnnouncementInput, attachAuthor],
      patch: [authorize({ roles: ['ADMIN'] })],
      remove: [authorize({ roles: ['ADMIN'] })],
    },
    after: {
      create: [auditLog('announcements')],
      patch: [auditLog('announcements')],
      remove: [auditLog('announcements')],
    },
  });
}
