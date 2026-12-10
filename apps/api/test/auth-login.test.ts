import { describe, expect, it } from 'vitest';
import bcrypt from 'bcryptjs';
import { createApp } from '../src/app.js';

describe('Auth Login E2E (mocked DB)', () => {
  it('autentica admin@torrenegrin.local y genera JWT válido + memberships', async () => {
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

    const mockRedis: any = {
      get: async () => null,
      incr: async () => 1,
      expire: async () => 1,
      del: async () => 1,
      set: async () => 'OK',
    };

    app.set('db', mockDb);
    app.set('redis', mockRedis);

    const res: any = await app.service('authentication').create(
      {
        strategy: 'local',
        email: 'admin@torrenegrin.local',
        password: 'ChangeMe123!',
      },
      { provider: 'rest', ip: '127.0.0.1', headers: {} } as any,
    );

    expect(res.accessToken).toBeTruthy();
    expect(res.user.email).toBe('admin@torrenegrin.local');
    expect(res.user.memberships).toHaveLength(1);
    expect(res.user.password_hash).toBeUndefined();
  });
});
