import dns from 'node:dns';
import net from 'node:net';
import knex, { type Knex } from 'knex';

// Evitar AggregateError [ETIMEDOUT] en Node 20/22/24 dual-stack (Happy Eyeballs 250ms) contra Neon/Cloud PG
dns.setDefaultResultOrder('ipv4first');
if (typeof net.setDefaultAutoSelectFamilyAttemptTimeout === 'function') {
  net.setDefaultAutoSelectFamilyAttemptTimeout(5000);
}

export function createDb(): Knex {
  const connStr =
    process.env.DATABASE_URL ??
    'postgresql://postgres:postgres@localhost:5432/condominio_systems';

  const isSsl = connStr.includes('sslmode=require') || connStr.includes('neon.tech');

  return knex({
    client: 'pg',
    connection: {
      connectionString: connStr,
      connectionTimeoutMillis: 15000,
      keepAlive: true,
      ...(isSsl ? { ssl: { rejectUnauthorized: false } } : {}),
    },
    pool: {
      min: 0,
      max: Number(process.env.DATABASE_POOL_MAX ?? 10),
      acquireTimeoutMillis: 30000,
      createTimeoutMillis: 15000,
      idleTimeoutMillis: 20000,
      reapIntervalMillis: 5000,
    },
  });
}
