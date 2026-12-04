import { authenticate } from '@feathersjs/authentication';
import type { Application, Params } from '@feathersjs/feathers';
import type { Knex } from 'knex';
import type { Redis } from 'ioredis';
import { tenantScope } from '../../hooks/tenant-scope.js';
import type { CondoParams } from '../../types.js';

export interface BcvSnapshot {
  usdVes: number | null;
  eurVes: number | null;
  date: string;
  source: string;
  updatedAt: string;
}

const BCV_CACHE_KEY = 'cache:bcv:latest';

async function fetchLiveBcvRates(): Promise<BcvSnapshot> {
  const today = new Date().toISOString().slice(0, 10);
  let usdVes: number | null = null;
  let eurVes: number | null = null;
  let updatedAt = new Date().toISOString();

  try {
    const [usdRes, eurRes] = await Promise.allSettled([
      fetch('https://ve.dolarapi.com/v1/dolares/oficial', { signal: AbortSignal.timeout(5000) }),
      fetch('https://ve.dolarapi.com/v1/euros/oficial', { signal: AbortSignal.timeout(5000) }),
    ]);

    if (usdRes.status === 'fulfilled' && usdRes.value.ok) {
      const data = (await usdRes.value.json()) as { promedio?: number; fechaActualizacion?: string };
      if (typeof data.promedio === 'number' && data.promedio > 0) {
        usdVes = Number(data.promedio.toFixed(4));
        if (data.fechaActualizacion) updatedAt = data.fechaActualizacion;
      }
    }

    if (eurRes.status === 'fulfilled' && eurRes.value.ok) {
      const data = (await eurRes.value.json()) as { promedio?: number };
      if (typeof data.promedio === 'number' && data.promedio > 0) {
        eurVes = Number(data.promedio.toFixed(4));
      }
    }
  } catch {
    // Si no hay salida a internet, se usa el último valor persistido en BD
  }

  return {
    usdVes,
    eurVes,
    date: today,
    source: 'BCV (Oficial)',
    updatedAt,
  };
}

class ExchangeRatesService {
  constructor(
    private readonly db: Knex,
    private readonly redis: Redis,
  ) {}

  private async persistSnapshot(condominiumId: string, snap: BcvSnapshot) {
    const pairs: Array<{ from: string; rate: number | null }> = [
      { from: 'USD', rate: snap.usdVes },
      { from: 'EUR', rate: snap.eurVes },
    ];

    for (const pair of pairs) {
      if (!pair.rate) continue;
      await this.db('exchange_rates')
        .insert({
          condominium_id: condominiumId,
          date: snap.date,
          from_currency: pair.from,
          to_currency: 'VES',
          rate: pair.rate,
          source: snap.source,
        })
        .onConflict(['condominium_id', 'date', 'from_currency', 'to_currency'])
        .merge({ rate: pair.rate, source: snap.source, updated_at: new Date() });
    }
  }

  async find(params: Params) {
    const condoId = (params as CondoParams).condominiumId;
    let snapshot: BcvSnapshot | null = null;

    try {
      const cached = await this.redis.get(BCV_CACHE_KEY);
      if (cached) snapshot = JSON.parse(cached);
    } catch {
      // Ignorar fallo de Redis
    }

    if (!snapshot) {
      snapshot = await fetchLiveBcvRates();
      if (snapshot.usdVes || snapshot.eurVes) {
        try {
          await this.redis.set(BCV_CACHE_KEY, JSON.stringify(snapshot), 'EX', 900);
        } catch {
          // Ignorar
        }
        if (condoId) {
          await this.persistSnapshot(condoId, snapshot).catch(() => {});
        }
      }
    }

    // Fallback al último valor guardado en PostgreSQL si la consulta externa falló
    if (condoId && (!snapshot.usdVes || !snapshot.eurVes)) {
      const latestUsd = await this.db('exchange_rates')
        .where({ condominium_id: condoId, from_currency: 'USD', to_currency: 'VES' })
        .orderBy('date', 'desc')
        .first();
      const latestEur = await this.db('exchange_rates')
        .where({ condominium_id: condoId, from_currency: 'EUR', to_currency: 'VES' })
        .orderBy('date', 'desc')
        .first();

      if (!snapshot.usdVes && latestUsd) snapshot.usdVes = Number(latestUsd.rate);
      if (!snapshot.eurVes && latestEur) snapshot.eurVes = Number(latestEur.rate);
    }

    const history = condoId
      ? await this.db('exchange_rates')
          .where({ condominium_id: condoId })
          .orderBy('date', 'desc')
          .limit(10)
      : [];

    return { ...snapshot, history };
  }

  // POST /exchange-rates fuerza sincronización inmediata con BCV y emite evento en tiempo real
  async create(_data: unknown, params: Params) {
    const condoId = (params as CondoParams).condominiumId;
    const snapshot = await fetchLiveBcvRates();
    if (snapshot.usdVes || snapshot.eurVes) {
      try {
        await this.redis.set(BCV_CACHE_KEY, JSON.stringify(snapshot), 'EX', 900);
      } catch {
        // Ignorar
      }
      if (condoId) {
        await this.persistSnapshot(condoId, snapshot).catch(() => {});
      }
    }
    return { condominium_id: condoId, ...snapshot };
  }
}

export function registerExchangeRatesService(app: Application) {
  const db = app.get('db') as Knex;
  const redis = app.get('redis') as Redis;
  app.use('exchange-rates', new ExchangeRatesService(db, redis));
  app.service('exchange-rates').hooks({
    before: {
      all: [authenticate('jwt'), tenantScope({ required: false })],
    },
  });
}
