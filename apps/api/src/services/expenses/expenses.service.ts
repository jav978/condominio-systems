import { authenticate } from '@feathersjs/authentication';
import { BadRequest, MethodNotAllowed } from '@feathersjs/errors';
import { KnexService } from '@feathersjs/knex';
import { roundMoney } from '@condo/shared';
import { Decimal } from '@condo/shared';
import type { Application } from '@feathersjs/feathers';
import type { Knex } from 'knex';
import { nextSequenceNumber } from '../../domain/finance/sequences.js';
import { auditLog } from '../../hooks/audit.js';
import { authorize } from '../../hooks/authorize.js';
import { tenantScope } from '../../hooks/tenant-scope.js';
import { validateExpenseInput } from '../../hooks/validate-finance.js';
import type { CondoHookContext } from '../../types.js';

async function prepareExpenseCreate(context: CondoHookContext) {
  const db = context.app.get('db') as Knex;
  const condoId = context.params.condominiumId!;
  const data = context.data as Record<string, any>;

  const issueDate = data.issue_date ? new Date(data.issue_date) : new Date();
  const year = issueDate.getUTCFullYear();
  data.number = await nextSequenceNumber(db, condoId, 'EXPENSE', year, 'GST');
  data.created_by = context.params.user?.id ?? null;

  const rate = new Decimal(data.exchange_rate ?? 1);
  const total = roundMoney(data.total ?? 0);
  data.total = total.toFixed(2);
  data.total_base = roundMoney(total.div(rate.isZero() ? 1 : rate)).toFixed(2);

  // Verificar umbral de aprobación de la junta
  const thresholdSetting = await db('settings')
    .where({ condominium_id: condoId, key: 'expense.board_approval_threshold' })
    .first();
  const threshold = Number(thresholdSetting?.value?.amount ?? 0);

  if (!data.status) {
    data.status = threshold > 0 && new Decimal(data.total_base).gt(threshold)
      ? 'PENDING_APPROVAL'
      : 'APPROVED';
  }
  return context;
}

async function guardExpensePatch(context: CondoHookContext) {
  const db = context.app.get('db') as Knex;
  const current = await db('expenses')
    .where({ id: String(context.id), condominium_id: context.params.condominiumId! })
    .first();
  if (context.data?.number !== undefined && context.data.number !== current?.number) {
    throw new BadRequest('El código correlativo anual de la factura/gasto es inmutable por auditoría.');
  }
  if (context.data) {
    delete context.data.number;
  }
  if (current?.status === 'BILLED') {
    throw new BadRequest('No se puede modificar un gasto que ya fue facturado en un período.');
  }
  if (context.data?.status === 'APPROVED') {
    context.data.approved_by = context.params.user?.id ?? null;
    context.data.approved_at = new Date();
  }
  return context;
}

const noPhysicalDelete = () => {
  throw new MethodNotAllowed('Los gastos no se eliminan físicamente; usa estado VOID.');
};

export function registerExpensesService(app: Application) {
  const db = app.get('db') as Knex;
  app.use(
    'expenses',
    new KnexService({ Model: db, name: 'expenses', id: 'id', paginate: { default: 50, max: 100 } }),
  );
  app.service('expenses').hooks({
    before: {
      all: [authenticate('jwt'), tenantScope()],
      find: [authorize({ roles: ['ADMIN', 'BOARD', 'OWNER'] })],
      get: [authorize({ roles: ['ADMIN', 'BOARD', 'OWNER'] })],
      create: [authorize({ roles: ['ADMIN'] }), validateExpenseInput, prepareExpenseCreate],
      patch: [authorize({ roles: ['ADMIN', 'BOARD'] }), guardExpensePatch],
      remove: [noPhysicalDelete],
    },
    after: {
      create: [auditLog('expenses')],
      patch: [auditLog('expenses')],
    },
  });
}
