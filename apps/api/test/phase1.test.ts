import { describe, expect, it } from 'vitest';
import { distributeByAliquot } from '@condo/shared';
import { RefreshTokenManager, type RedisLike } from '../src/domain/auth/refresh-token.js';
import { authorize } from '../src/hooks/authorize.js';
import { tenantScope } from '../src/hooks/tenant-scope.js';

function createMemoryRedis(): RedisLike {
  const store = new Map<string, string>();
  return {
    async get(key) {
      return store.get(key) ?? null;
    },
    async set(key, value) {
      store.set(key, value);
      return 'OK';
    },
    async del(...keys) {
      let count = 0;
      for (const k of keys) {
        if (store.delete(k)) count++;
      }
      return count;
    },
  };
}

describe('Fase 1 — RefreshTokenManager (rotación y detección de reuso)', () => {
  it('rota un token válido y revoca toda la familia si se reutiliza el token anterior', async () => {
    const redis = createMemoryRedis();
    const manager = new RefreshTokenManager(redis, 7);

    const first = await manager.issue('user-1');
    const rotated = await manager.rotate(first.rawToken);
    expect('error' in rotated).toBe(false);
    if ('error' in rotated) return;

    expect(rotated.userId).toBe('user-1');
    expect(rotated.next.familyId).toBe(first.familyId);
    expect(rotated.next.rawToken).not.toBe(first.rawToken);

    // Reintentar el token ya rotado debe detectar REUSED y revocar la familia
    const reuseAttempt = await manager.rotate(first.rawToken);
    expect(reuseAttempt).toEqual({ error: 'REUSED' });

    // El nuevo token emitido también queda invalidado al revocarse la familia
    const afterRevoke = await manager.rotate(rotated.next.rawToken);
    expect(afterRevoke).toEqual({ error: 'INVALID' });
  });
});

describe('Fase 1 — Hook tenantScope (aislamiento multi-tenant anti-IDOR)', () => {
  const CONDO_A = '11111111-1111-1111-1111-111111111111';
  const CONDO_B = '22222222-2222-2222-2222-222222222222';

  function mockDb(role: string | null) {
    return () => ({
      where: () => ({
        first: async () => (role ? { role } : undefined),
      }),
    });
  }

  it('inyecta condominium_id en consultas para un miembro válido', async () => {
    const hook = tenantScope();
    const ctx: any = {
      method: 'find',
      app: { get: () => mockDb('ADMIN') },
      params: {
        provider: 'rest',
        user: { id: 'u1', is_super_admin: false },
        headers: { 'x-condominium-id': CONDO_A },
        query: {},
      },
    };

    await hook(ctx);
    expect(ctx.params.condominiumId).toBe(CONDO_A);
    expect(ctx.params.membershipRole).toBe('ADMIN');
    expect(ctx.params.query.condominium_id).toBe(CONDO_A);
  });

  it('bloquea con 403 si el cliente intenta consultar otro condominio en query', async () => {
    const hook = tenantScope();
    const ctx: any = {
      method: 'find',
      app: { get: () => mockDb('ADMIN') },
      params: {
        provider: 'rest',
        user: { id: 'u1', is_super_admin: false },
        headers: { 'x-condominium-id': CONDO_A },
        query: { condominium_id: CONDO_B },
      },
    };

    await expect(hook(ctx)).rejects.toThrow(/otro condominio/i);
  });

  it('bloquea con 403 si el usuario no tiene membresía en el condominio', async () => {
    const hook = tenantScope();
    const ctx: any = {
      method: 'find',
      app: { get: () => mockDb(null) },
      params: {
        provider: 'rest',
        user: { id: 'u2', is_super_admin: false },
        headers: { 'x-condominium-id': CONDO_B },
        query: {},
      },
    };

    await expect(hook(ctx)).rejects.toThrow(/acceso activo/i);
  });
});

describe('Fase 1 — Hook authorize (RBAC)', () => {
  it('permite acceso si el rol coincide y rechaza con 403 si no', async () => {
    const hook = authorize({ roles: ['ADMIN'] });

    const okCtx: any = {
      params: {
        provider: 'rest',
        user: { id: 'u1', is_super_admin: false },
        membershipRole: 'ADMIN',
      },
    };
    await expect(hook(okCtx)).resolves.toBe(okCtx);

    const forbiddenCtx: any = {
      params: {
        provider: 'rest',
        user: { id: 'u2', is_super_admin: false },
        membershipRole: 'STAFF',
      },
    };
    await expect(hook(forbiddenCtx)).rejects.toThrow(/permisos suficientes/i);
  });
});

describe('Shared — distributeByAliquot (exactitud financiera)', () => {
  it('conserva exactamente el total al distribuir entre 3 unidades iguales (100.00 / 3)', () => {
    const result = distributeByAliquot('100.00', [
      { id: 'u1', aliquot: '33.333333' },
      { id: 'u2', aliquot: '33.333333' },
      { id: 'u3', aliquot: '33.333334' },
    ]);

    const sum = result.reduce((acc, r) => acc + Number(r.amount), 0);
    expect(sum.toFixed(2)).toBe('100.00');
  });
});
