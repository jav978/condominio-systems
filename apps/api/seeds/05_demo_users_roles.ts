import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import bcrypt from 'bcryptjs';
import type { Knex } from 'knex';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.resolve(__dirname, '../../../.env') });
dotenv.config();

interface DemoUserDef {
  email: string;
  password: string;
  firstName: string;
  lastName: string;
  role: 'ADMIN' | 'BOARD' | 'STAFF' | 'OWNER';
}

export async function seed(knex: Knex): Promise<void> {
  const condo = await knex('condominiums').where({ slug: 'torre-negrin' }).first();
  if (!condo) return;

  const rounds = Number(process.env.BCRYPT_ROUNDS ?? 12);
  const demoPassword = process.env.SEED_DEMO_PASSWORD ?? 'Condo2026!';
  const passwordHash = await bcrypt.hash(demoPassword, rounds);

  const demoUsers: DemoUserDef[] = [
    {
      email: 'admin.torrenegrin@gmail.com',
      password: demoPassword,
      firstName: 'Carlos',
      lastName: 'Mendoza',
      role: 'ADMIN',
    },
    {
      email: 'junta.torrenegrin@gmail.com',
      password: demoPassword,
      firstName: 'Elena',
      lastName: 'Vargas',
      role: 'BOARD',
    },
    {
      email: 'operador.torrenegrin@gmail.com',
      password: demoPassword,
      firstName: 'Luis',
      lastName: 'Ramírez',
      role: 'STAFF',
    },
    {
      email: 'propietario.torrenegrin@gmail.com',
      password: demoPassword,
      firstName: 'Ana',
      lastName: 'García',
      role: 'OWNER',
    },
  ];

  for (const def of demoUsers) {
    let user = await knex('users').where({ email: def.email }).first();
    if (!user) {
      [user] = await knex('users')
        .insert({
          email: def.email,
          password_hash: passwordHash,
          first_name: def.firstName,
          last_name: def.lastName,
          is_super_admin: false,
          is_active: true,
          email_verified_at: new Date(),
        })
        .returning('*');
    } else {
      [user] = await knex('users')
        .where({ id: user.id })
        .update({
          password_hash: passwordHash,
          is_active: true,
          failed_login_count: 0,
          locked_until: null,
        })
        .returning('*');
    }

    const existingMembership = await knex('memberships')
      .where({ user_id: user.id, condominium_id: condo.id })
      .first();

    if (!existingMembership) {
      await knex('memberships').insert({
        user_id: user.id,
        condominium_id: condo.id,
        role: def.role,
        is_active: true,
      });
    } else {
      await knex('memberships')
        .where({ id: existingMembership.id })
        .update({ role: def.role, is_active: true });
    }
  }
}
