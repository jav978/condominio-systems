import crypto from 'node:crypto';
import { AuthenticationService, JWTStrategy } from '@feathersjs/authentication';
import { LocalStrategy } from '@feathersjs/authentication-local';
import { NotAuthenticated, TooManyRequests } from '@feathersjs/errors';
import bcrypt from 'bcryptjs';
import type { Application, Params } from '@feathersjs/feathers';
import type { Knex } from 'knex';
import type { Redis } from 'ioredis';
import type { CondoParams, MembershipInfo } from './types.js';


class CondoJWTStrategy extends JWTStrategy {
  override async authenticate(authentication: any, params: Params) {
    const result = await super.authenticate(authentication, params);
    const userId = (result as any)?.user?.id ?? result?.authentication?.payload?.sub;
    const tokenSid = result?.authentication?.payload?.sid;

    if (userId && tokenSid) {
      const redis = this.app?.get('redis') as Redis | undefined;
      try {
        const activeSid = await redis?.get(`session:active:${userId}`);
        if (!activeSid || activeSid !== tokenSid) {
          throw new NotAuthenticated(
            'Tu sesión fue cerrada porque iniciaste sesión en otra instancia o navegador.',
          );
        }
      } catch (err) {
        if (err instanceof NotAuthenticated) throw err;
        // Si Redis no responde en dev, no bloquear la sesión actual
      }
    }
    return result;
  }
}

class CondoAuthenticationService extends AuthenticationService {
  override async getPayload(authResult: any, params: Params) {
    const payload = await super.getPayload(authResult, params);
    if (authResult?.sessionId) {
      payload.sid = authResult.sessionId;
    }
    return payload;
  }
}

class CondoLocalStrategy extends LocalStrategy {
  override async authenticate(data: { email?: string; password?: string }, params: Params) {
    const rawEmail = String(data.email ?? '');
    const password = String(data.password ?? '');
    if (/\s/.test(rawEmail) || /\s/.test(password)) {
      throw new NotAuthenticated('El correo y la contraseña no pueden contener espacios en blanco.');
    }
    const email = rawEmail.toLowerCase();
    const app = this.app!;
    const db = app.get('db') as Knex;
    const redis = app.get('redis') as Redis | undefined;
    const condoParams = params as CondoParams;
    const ip = condoParams.ip ?? 'unknown';

    if (!email || !password) {
      throw new NotAuthenticated('Credenciales inválidas.');
    }

    const maxAttempts = Number(process.env.LOGIN_MAX_ATTEMPTS ?? 5);
    const lockMinutes = Number(process.env.LOGIN_LOCK_MINUTES ?? 15);
    const rateKey = `rl:login:${ip}:${email}`;

    let attempts = 0;
    try {
      attempts = Number((await redis?.get(rateKey)) ?? 0);
    } catch {
      // Si Redis no responde en local, no bloquear la autenticación
    }

    if (attempts >= maxAttempts) {
      throw new TooManyRequests(
        `Demasiados intentos fallidos. Intenta nuevamente en ${lockMinutes} minutos.`,
      );
    }

    const user = await db('users').where({ email }).first();

    const recordFailure = async (userId?: string) => {
      try {
        if (redis) {
          const nextCount = await redis.incr(rateKey);
          if (nextCount === 1) {
            await redis.expire(rateKey, lockMinutes * 60);
          }
        }
      } catch {
        // Ignorar fallo de Redis en rate limit
      }
      if (userId) {
        const failedCount = (user?.failed_login_count ?? 0) + 1;
        await db('users')
          .where({ id: userId })
          .update({
            failed_login_count: failedCount,
            locked_until:
              failedCount >= maxAttempts
                ? new Date(Date.now() + lockMinutes * 60 * 1000)
                : null,
          });
      }
      await db('audit_logs').insert({
        user_id: userId ?? null,
        action: 'LOGIN_FAILED',
        entity: 'users',
        entity_id: userId ?? null,
        after: { email },
        ip,
        user_agent: (condoParams.headers?.['user-agent'] as string | undefined) ?? null,
        request_id: condoParams.requestId ?? null,
      });
    };

    if (!user || !user.is_active) {
      await recordFailure(user?.id);
      throw new NotAuthenticated('Credenciales inválidas.');
    }

    if (user.locked_until && new Date(user.locked_until) > new Date()) {
      throw new TooManyRequests('Cuenta temporalmente bloqueada por intentos fallidos.');
    }

    const fetchMemberships = async (): Promise<MembershipInfo[]> => {
      if (user.is_super_admin) {
        const allCondos = await db('condominiums')
          .where({ is_active: true })
          .orderByRaw(
            "CASE WHEN slug = 'residencias-aracay' THEN 0 WHEN slug = 'torre-negrin' THEN 1 ELSE 2 END, name ASC",
          )
          .select('id', 'name', 'slug');
        return allCondos.map((c: { id: string; name: string; slug: string }) => ({
          id: `super-${c.id}`,
          condominium_id: c.id,
          role: 'SUPER_ADMIN',
          condominium_name: c.name,
          condominium_slug: c.slug,
        }));
      }
      return (await db('memberships as m')
        .join('condominiums as c', 'c.id', 'm.condominium_id')
        .where({ 'm.user_id': user.id, 'm.is_active': true, 'c.is_active': true })
        .select(
          'm.id',
          'm.condominium_id',
          'm.role',
          'c.name as condominium_name',
          'c.slug as condominium_slug',
        )) as MembershipInfo[];
    };

    const [valid, memberships] = await Promise.all([
      bcrypt.compare(password, user.password_hash),
      fetchMemberships(),
    ]);

    if (!valid) {
      await recordFailure(user.id);
      throw new NotAuthenticated('Credenciales inválidas.');
    }

    const sessionId = crypto.randomUUID();

    // Ejecutar actualización de sesión, limpieza de rate-limit y auditoría en paralelo (1 solo RTT)
    await Promise.all([
      Promise.resolve().then(() => redis?.del?.(rateKey)).catch(() => {}),
      Promise.resolve().then(() => redis?.set?.(`session:active:${user.id}`, sessionId, 'EX', 7 * 24 * 60 * 60)).catch(() => {}),
      db('users').where({ id: user.id }).update({
        failed_login_count: 0,
        locked_until: null,
        last_login_at: new Date(),
      }),
      db('audit_logs').insert({
        user_id: user.id,
        action: 'LOGIN',
        entity: 'users',
        entity_id: user.id,
        ip,
        user_agent: (condoParams.headers?.['user-agent'] as string | undefined) ?? null,
        request_id: condoParams.requestId ?? null,
      }),
    ]);

    const { password_hash: _ignored, ...safeUser } = user;

    return {
      authentication: { strategy: this.name ?? 'local' },
      sessionId,
      user: { ...safeUser, memberships },
    };
  }
}

export function configureAuthentication(app: Application) {
  const envSecret = process.env.JWT_SECRET?.trim();
  if (process.env.NODE_ENV === 'production' && (!envSecret || envSecret.length < 32)) {
    throw new Error('JWT_SECRET es obligatorio en producción (mínimo 32 caracteres).');
  }
  const jwtSecret =
    envSecret ||
    'dev_fallback_secret_change_in_env_min_64_chars_condominio_systems_2026';

  app.set('authentication', {
    entity: 'user',
    service: 'users',
    secret: jwtSecret,
    authStrategies: ['jwt', 'local'],
    jwtOptions: {
      header: { typ: 'access' },
      audience: 'condominio-systems',
      issuer: 'condominio-api',
      algorithm: 'HS256',
      expiresIn: process.env.JWT_ACCESS_EXPIRES_IN ?? '15m',
    },
    local: {
      usernameField: 'email',
      passwordField: 'password',
    },
  });

  const authentication = new CondoAuthenticationService(app);
  authentication.register('jwt', new CondoJWTStrategy());
  authentication.register('local', new CondoLocalStrategy());

  app.use('authentication', authentication);
}
