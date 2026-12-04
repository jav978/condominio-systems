import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.resolve(__dirname, '../../../.env') });
dotenv.config();
import bcrypt from 'bcryptjs';
import type { Knex } from 'knex';

export async function seed(knex: Knex): Promise<void> {
  const rounds = Number(process.env.BCRYPT_ROUNDS ?? 12);

  const superEmail = process.env.SEED_SUPERADMIN_EMAIL ?? 'superadmin@condominio.local';
  const superPassword = process.env.SEED_SUPERADMIN_PASSWORD ?? 'ChangeMe123!';
  const adminEmail = process.env.SEED_ADMIN_EMAIL ?? 'admin@torrenegrin.local';
  const adminPassword = process.env.SEED_ADMIN_PASSWORD ?? 'ChangeMe123!';

  // 1. Condominio de demostración: Torre Negrín
  let condo = await knex('condominiums').where({ slug: 'torre-negrin' }).first();
  if (!condo) {
    [condo] = await knex('condominiums')
      .insert({
        name: 'Torre Negrín',
        slug: 'torre-negrin',
        type: 'RESIDENTIAL',
        tax_id: 'J-50012345-6',
        address: 'Av. Principal, Urb. El Bosque',
        city: 'Caracas',
        country: 'Venezuela',
        timezone: 'America/Caracas',
        base_currency: 'USD',
      })
      .returning('*');
  }

  // 2. Superadministrador
  let superUser = await knex('users').where({ email: superEmail }).first();
  if (!superUser) {
    [superUser] = await knex('users')
      .insert({
        email: superEmail,
        password_hash: await bcrypt.hash(superPassword, rounds),
        first_name: 'Super',
        last_name: 'Admin',
        is_super_admin: true,
        is_active: true,
        email_verified_at: new Date(),
      })
      .returning('*');
  }

  // 3. Administrador del Condominio Torre Negrín
  const adminHash = await bcrypt.hash(adminPassword, rounds);
  let adminUser = await knex('users').where({ email: adminEmail }).first();
  if (!adminUser) {
    [adminUser] = await knex('users')
      .insert({
        email: adminEmail,
        password_hash: adminHash,
        first_name: 'Carlos',
        last_name: 'Mendoza',
        is_super_admin: false,
        is_active: true,
        email_verified_at: new Date(),
      })
      .returning('*');
  } else {
    // Asegurar acceso en desarrollo: desbloquear y sincronizar contraseña del .env
    [adminUser] = await knex('users')
      .where({ id: adminUser.id })
      .update({
        password_hash: adminHash,
        is_active: true,
        failed_login_count: 0,
        locked_until: null,
      })
      .returning('*');
  }

  // 4. Membresía ADMIN para Torre Negrín
  await knex('memberships')
    .insert({
      user_id: adminUser.id,
      condominium_id: condo.id,
      role: 'ADMIN',
      is_active: true,
    })
    .onConflict(['user_id', 'condominium_id'])
    .ignore();

  // 5. Configuración inicial por defecto
  const defaultSettings = [
    {
      key: 'letterhead',
      value: {
        title: 'Condominio Torre Negrín',
        subtitle: 'Administración de Condominio',
        taxId: 'J-50012345-6',
      },
      is_public: true,
    },
    {
      key: 'late_fee',
      value: { enabled: true, type: 'PERCENT', rate: 5, graceDays: 5 },
      is_public: false,
    },
    {
      key: 'ingest.auto_quarantine_unknown',
      value: { enabled: true },
      is_public: false,
    },
    {
      key: 'expense.board_approval_threshold',
      value: { amount: 1500, currency: 'USD' },
      is_public: false,
    },
  ];

  for (const setting of defaultSettings) {
    await knex('settings')
      .insert({
        condominium_id: condo.id,
        key: setting.key,
        value: JSON.stringify(setting.value),
        is_public: setting.is_public,
      })
      .onConflict(['condominium_id', 'key'])
      .ignore();
  }
}
