import { authenticate } from '@feathersjs/authentication';
import { KnexService } from '@feathersjs/knex';
import type { Application } from '@feathersjs/feathers';
import type { Knex } from 'knex';
import { auditLog } from '../../hooks/audit.js';
import { authorize } from '../../hooks/authorize.js';
import { tenantScope } from '../../hooks/tenant-scope.js';
import { getQueue } from '../../queues.js';
import type { CondoHookContext } from '../../types.js';

function prepareReport(context: CondoHookContext) {
  if (context.data) {
    context.data.status = 'QUEUED';
    context.data.requested_by = context.params.user?.id ?? null;
    context.data.expires_at = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
  }
  return context;
}

async function enqueueReportJob(context: CondoHookContext) {
  const report = context.result;
  if (report?.id && report?.condominium_id) {
    await getQueue('report-generate').add(
      'generate',
      { reportId: report.id, condominiumId: report.condominium_id },
      { jobId: `report:${report.id}` },
    );
  }
  return context;
}

export function registerReportsService(app: Application) {
  const db = app.get('db') as Knex;
  app.use(
    'reports',
    new KnexService({ Model: db, name: 'reports', id: 'id', paginate: { default: 25, max: 100 } }),
  );
  app.service('reports').hooks({
    before: {
      all: [authenticate('jwt'), tenantScope()],
      find: [authorize({ roles: ['ADMIN', 'BOARD'] })],
      get: [authorize({ roles: ['ADMIN', 'BOARD', 'OWNER'] })],
      create: [authorize({ roles: ['ADMIN', 'BOARD'] }), prepareReport],
    },
    after: {
      create: [enqueueReportJob, auditLog('reports')],
    },
  });
}
