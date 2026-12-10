import { describe, expect, it } from 'vitest';
import bcrypt from 'bcryptjs';
import { createApp } from '../src/app.js';

describe('Auth HTTP E2E', () => {
  it('POST /authentication sobre HTTP real devuelve 201 + accessToken', async () => {
    const app = createApp();
    const hash = await bcrypt.hash('ChangeMe123!', 4);
    const fakeUser = {
      id: 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',
      email: 'admin@torrenegrin.local',
      password_hash: hash,
      first_name: 'Carlos',
      last_name: 'Mendoza',
      is_super_admin: false,
      is_active: true,
      failed_login_count: 0,
      locked_until: null,
    };

    const mockDb: any = (table: string) => {
      if (table === 'users') {
        return {
          where: () => ({
            first: async () => fakeUser,
            update: async () => 1,
          }),
        };
      }
      if (table.startsWith('memberships')) {
        return {
          join: () => ({
            where: () => ({
              select: async () => [
                {
                  id: 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb',
                  condominium_id: 'cccccccc-cccc-cccc-cccc-cccccccccccc',
                  role: 'ADMIN',
                  condominium_name: 'Torre Negrín',
                  condominium_slug: 'torre-negrin',
                },
              ],
            }),
          }),
        };
      }
      if (table === 'audit_logs') {
        return { insert: async () => [1] };
      }
      return { where: () => ({ first: async () => null }) };
    };

    app.set('db', mockDb);
    app.set('redis', {
      get: async () => null,
      incr: async () => 1,
      expire: async () => 1,
      del: async () => 1,
      set: async () => 'OK',
    });

    const server = await app.listen(0);
    const addr = server.address() as { port: number };
    try {
      const resp = await fetch(`http://127.0.0.1:${addr.port}/authentication`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Origin: 'http://localhost:3000' },
        body: JSON.stringify({
          strategy: 'local',
          email: 'admin@torrenegrin.local',
          password: 'ChangeMe123!',
        }),
      });
      const body = await resp.json();
      expect(resp.status).toBe(201);
      expect(body.accessToken).toBeTruthy();
      expect(body.user.email).toBe('admin@torrenegrin.local');
    } finally {
      await app.teardown();
    }
  });
});
