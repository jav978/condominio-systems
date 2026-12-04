import { authenticate } from '@feathersjs/authentication';
import { NotFound } from '@feathersjs/errors';
import type { Application, Id, Params } from '@feathersjs/feathers';
import type { Knex } from 'knex';
import { authorize } from '../../hooks/authorize.js';
import { tenantScope } from '../../hooks/tenant-scope.js';
import type { CondoParams } from '../../types.js';

class AccountStatementsService {
  constructor(private readonly db: Knex) {}

  async find(params: Params) {
    const condoId = (params as CondoParams).condominiumId!;
    const rows = await this.db('v_unit_balances')
      .where({ condominium_id: condoId })
      .orderBy('unit_code', 'asc');
    return { total: rows.length, data: rows };
  }

  async get(unitId: Id, params: Params) {
    const condoId = (params as CondoParams).condominiumId!;
    const summary = await this.db('v_unit_balances')
      .where({ condominium_id: condoId, unit_id: String(unitId) })
      .first();
    if (!summary) throw new NotFound('Unidad no encontrada.');

    const entries = await this.db('ledger_entries')
      .where({ condominium_id: condoId, unit_id: String(unitId) })
      .orderBy('entry_date', 'asc')
      .orderBy('id', 'asc');

    return { summary, entries };
  }
}

export function registerAccountStatementsService(app: Application) {
  const db = app.get('db') as Knex;
  app.use('account-statements', new AccountStatementsService(db));
  app.service('account-statements').hooks({
    before: {
      all: [authenticate('jwt'), tenantScope()],
      find: [authorize({ roles: ['ADMIN', 'BOARD'] })],
      get: [authorize({ roles: ['ADMIN', 'BOARD', 'OWNER'] })],
    },
  });
}
