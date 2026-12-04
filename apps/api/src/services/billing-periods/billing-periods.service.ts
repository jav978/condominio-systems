import { authenticate } from '@feathersjs/authentication';
import { BadRequest } from '@feathersjs/errors';
import { KnexService } from '@feathersjs/knex';
import type { Application, Id, Params } from '@feathersjs/feathers';
import type { Knex } from 'knex';
import { issueBillingPeriod, previewBillingPeriod } from '../../domain/finance/billing.js';
import { auditLog } from '../../hooks/audit.js';
import { authorize } from '../../hooks/authorize.js';
import { tenantScope } from '../../hooks/tenant-scope.js';
import { validateBillingPeriodInput } from '../../hooks/validate-finance.js';
import type { CondoParams } from '../../types.js';

class BillingPeriodsService extends KnexService {
  override async patch(id: Id | null, data: Record<string, any>, params?: Params) {
    if (!id || !data?.action) {
      return super.patch(id, data, params);
    }
    const db = this.options.Model as Knex;
    const condoParams = (params ?? {}) as CondoParams;
    const condoId = condoParams.condominiumId!;
    const userId = condoParams.user?.id ?? null;

    switch (data.action) {
      case 'preview':
        return previewBillingPeriod(db, condoId, String(id));
      case 'issue':
        return issueBillingPeriod(db, condoId, String(id), userId);
      case 'close':
        return super.patch(id, { status: 'CLOSED', closed_at: new Date() }, params);
      default:
        throw new BadRequest(`Acción no soportada en billing-periods: ${data.action}`);
    }
  }
}

export function registerBillingPeriodsService(app: Application) {
  const db = app.get('db') as Knex;
  app.use(
    'billing-periods',
    new BillingPeriodsService({
      Model: db,
      name: 'billing_periods',
      id: 'id',
      paginate: { default: 25, max: 100 },
    }),
  );
  app.service('billing-periods').hooks({
    before: {
      all: [authenticate('jwt'), tenantScope()],
      find: [authorize({ roles: ['ADMIN', 'BOARD', 'OWNER'] })],
      get: [authorize({ roles: ['ADMIN', 'BOARD', 'OWNER'] })],
      create: [authorize({ roles: ['ADMIN'] }), validateBillingPeriodInput],
      patch: [authorize({ roles: ['ADMIN'] })],
      remove: [authorize({ roles: ['ADMIN'] })],
    },
    after: {
      create: [auditLog('billing_periods')],
      patch: [auditLog('billing_periods')],
    },
  });
}
