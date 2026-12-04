import { authenticate } from '@feathersjs/authentication';
import type { Application, Params } from '@feathersjs/feathers';
import type { Knex } from 'knex';
import type { Redis } from 'ioredis';
import { authorize } from '../../hooks/authorize.js';
import { tenantScope } from '../../hooks/tenant-scope.js';
import type { CondoParams } from '../../types.js';

class DashboardService {
  constructor(
    private readonly db: Knex,
    private readonly redis: Redis,
  ) {}

  async find(params: Params) {
    const condoId = (params as CondoParams).condominiumId!;
    const key = `cache:dashboard:${condoId}`;

    const cached = await this.redis.get(key);
    if (cached) return JSON.parse(cached);

    const kpis = await this.db('v_dashboard_kpis')
      .where({ condominium_id: condoId })
      .first();

    const periods = await this.db('v_period_summary')
      .where({ condominium_id: condoId })
      .orderBy('year', 'desc')
      .orderBy('month', 'desc')
      .limit(6);

    const payload = {
      kpis: kpis ?? {
        month_collected: '0.00',
        total_overdue: '0.00',
        pending_documents: 0,
        pending_payments: 0,
      },
      recentPeriods: periods,
    };

    await this.redis.set(key, JSON.stringify(payload), 'EX', 60);
    return payload;
  }
}

export function registerDashboardService(app: Application) {
  const db = app.get('db') as Knex;
  const redis = app.get('redis') as Redis;
  app.use('dashboard', new DashboardService(db, redis));
  app.service('dashboard').hooks({
    before: {
      all: [authenticate('jwt'), tenantScope(), authorize({ roles: ['ADMIN', 'BOARD'] })],
    },
  });
}
