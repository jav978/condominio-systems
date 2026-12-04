import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import type { Knex } from 'knex';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
// Cargar primero .env de la raíz del monorepo y luego apps/api/.env si existiera
dotenv.config({ path: path.resolve(__dirname, '../../.env') });
dotenv.config({ path: path.resolve(__dirname, '.env') });

const config: Knex.Config = {
  client: 'pg',
  connection:
    process.env.DATABASE_URL ??
    'postgresql://postgres:postgres@localhost:5432/condominio_systems',
  pool: {
    min: Number(process.env.DATABASE_POOL_MIN ?? 2),
    max: Number(process.env.DATABASE_POOL_MAX ?? 10),
  },
  migrations: {
    directory: './migrations',
    extension: 'ts',
    tableName: 'knex_migrations',
  },
  seeds: {
    directory: './seeds',
    extension: 'ts',
  },
};

export default config;
