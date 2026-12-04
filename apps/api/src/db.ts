import knex, { type Knex } from 'knex';

export function createDb(): Knex {
  return knex({
    client: 'pg',
    connection:
      process.env.DATABASE_URL ??
      'postgresql://postgres:postgres@localhost:5432/condominio_systems',
    pool: {
      min: Number(process.env.DATABASE_POOL_MIN ?? 2),
      max: Number(process.env.DATABASE_POOL_MAX ?? 10),
    },
  });
}
