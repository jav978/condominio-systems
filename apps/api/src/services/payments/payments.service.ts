import { authenticate } from '@feathersjs/authentication';
import { BadRequest, MethodNotAllowed } from '@feathersjs/errors';
import { KnexService } from '@feathersjs/knex';
import { roundMoney } from '@condo/shared';
import { Decimal } from '@condo/shared';
import type { Application, Id, Params } from '@feathersjs/feathers';
import type { Knex } from 'knex';
import { verifyPaymentFifo } from '../../domain/finance/payments.js';
import { nextSequenceNumber } from '../../domain/finance/sequences.js';
import { auditLog } from '../../hooks/audit.js';
import { authorize } from '../../hooks/authorize.js';
import { tenantScope } from '../../hooks/tenant-scope.js';
import type { CondoHookContext, CondoParams } from '../../types.js';
import { resolveOwnerUnitIds } from '../charges/charges.service.js';


async function scopeOwnerPayments(context: CondoHookContext) {
  const role = context.params.membershipRole;
  if (role !== 'OWNER' && role !== 'RESIDENT') return context;
  const db = context.app.get('db') as Knex;
  const unitIds = await resolveOwnerUnitIds(
    db,
    context.params.condominiumId!,
    context.params.user?.id,
    context.params.user?.email,
  );
  const query = (context.params.query ??= {});
  query.unit_id = unitIds.length === 1 ? unitIds[0] : unitIds.length > 1 ? { $in: unitIds } : '00000000-0000-0000-0000-000000000000';
  return context;
}

async function preparePaymentCreate(context: CondoHookContext) {
  const db = context.app.get('db') as Knex;
  const condoId = context.params.condominiumId!;
  const data = context.data as Record<string, any>;

  const paidAt = data.paid_at ? new Date(data.paid_at) : new Date();
  data.number = await nextSequenceNumber(db, condoId, 'PAYMENT', paidAt.getUTCFullYear(), 'PAG');
  const rate = new Decimal(data.exchange_rate ?? 1);
  const amount = roundMoney(data.amount ?? 0);
  if (amount.lte(0)) {
    throw new BadRequest('El monto del pago debe ser mayor a 0.');
  }
  data.amount = amount.toFixed(2);
  data.amount_base = roundMoney(amount.div(rate.isZero() ? 1 : rate)).toFixed(2);
  data.status = 'REPORTED';
  return context;
}

class PaymentsService extends KnexService {
  override async patch(id: Id | null, data: Record<string, any>, params?: Params) {
    if (!id || !data?.action) {
      if (data?.number !== undefined) {
        throw new BadRequest('El código correlativo anual del pago es inmutable por auditoría.');
      }
      return super.patch(id, data, params);
    }
    const db = this.options.Model as Knex;
    const condoParams = (params ?? {}) as CondoParams;
    const condoId = condoParams.condominiumId!;
    const userId = condoParams.user?.id ?? null;

    switch (data.action) {
      case 'verify':
        return verifyPaymentFifo(db, condoId, String(id), userId);
      case 'reject': {
        const reason = String(data.reject_reason ?? '').trim();
        if (!reason) throw new BadRequest('Debes indicar reject_reason para rechazar el pago.');
        return super.patch(
          id,
          { status: 'REJECTED', verified_by: userId, verified_at: new Date(), reject_reason: reason },
          params,
        );
      }
      default:
        throw new BadRequest(`Acción desconocida en payments: ${data.action}`);
    }
  }
}

const noDeletePayment = () => {
  throw new MethodNotAllowed('Los pagos no se eliminan físicamente; usa reverso contable.');
};

export function registerPaymentsService(app: Application) {
  const db = app.get('db') as Knex;
  app.use(
    'payments',
    new PaymentsService({ Model: db, name: 'payments', id: 'id', paginate: { default: 50, max: 100 } }),
  );
  app.service('payments').hooks({
    before: {
      all: [authenticate('jwt'), tenantScope()],
      find: [authorize({ roles: ['ADMIN', 'BOARD', 'OWNER'] }), scopeOwnerPayments],
      get: [authorize({ roles: ['ADMIN', 'BOARD', 'OWNER'] })],
      create: [authorize({ roles: ['ADMIN', 'OWNER'] }), preparePaymentCreate],
      patch: [authorize({ roles: ['ADMIN'] })],
      remove: [noDeletePayment],
    },
    after: {
      create: [auditLog('payments')],
      patch: [auditLog('payments')],
    },
  });
}
