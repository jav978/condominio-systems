import crypto from 'node:crypto';
import { authenticate } from '@feathersjs/authentication';
import { BadRequest, NotAuthenticated } from '@feathersjs/errors';
import bcrypt from 'bcryptjs';
import type { Application, Params } from '@feathersjs/feathers';
import type { Knex } from 'knex';
import type { Redis } from 'ioredis';
import { RefreshTokenManager } from '../../domain/auth/refresh-token.js';
import type { CondoParams, MembershipInfo } from '../../types.js';

export interface AuthManagementPayload {
  action: 'issue_refresh' | 'refresh' | 'logout' | 'forgot' | 'reset' | 'me';
  refreshToken?: string;
  email?: string;
  token?: string;
  newPassword?: string;
}

export class AuthManagementService {
  constructor(private readonly app: Application) {}

  async create(data: AuthManagementPayload, params: Params) {
    const db = this.app.get('db') as Knex;
    const redis = this.app.get('redis') as Redis;
    const condoParams = params as CondoParams;
    const rtManager = new RefreshTokenManager(redis);

    switch (data.action) {
      case 'issue_refresh': {
        if (!condoParams.user) {
          throw new NotAuthenticated('Debes estar autenticado para emitir un refresh token.');
        }
        const issued = await rtManager.issue(condoParams.user.id);
        condoParams.setRefreshCookie?.(issued.rawToken, issued.expiresAt);
        return {
          refreshToken: issued.rawToken,
          expiresAt: issued.expiresAt.toISOString(),
        };
      }

      case 'refresh': {
        const incomingToken = data.refreshToken || condoParams.refreshCookie;
        if (!incomingToken) {
          throw new BadRequest('Falta el refreshToken.');
        }
        const rotated = await rtManager.rotate(incomingToken);
        if ('error' in rotated) {
          throw new NotAuthenticated(
            rotated.error === 'REUSED'
              ? 'Sesión revocada por reutilización de token.'
              : 'Refresh token inválido o expirado.',
          );
        }

        const user = await db('users')
          .where({ id: rotated.userId, is_active: true })
          .first();
        if (!user) {
          await rtManager.revokeFamily(rotated.next.familyId);
          throw new NotAuthenticated('Usuario inactivo.');
        }

        const authService = this.app.service('authentication') as any;
        let activeSid: string | null = null;
        try {
          activeSid = await redis.get(`session:active:${user.id}`);
        } catch {
          // Ignorar fallo de Redis en dev
        }
        const accessToken = await authService.createAccessToken({
          sub: user.id,
          ...(activeSid ? { sid: activeSid } : {}),
        });
        condoParams.setRefreshCookie?.(rotated.next.rawToken, rotated.next.expiresAt);

        return {
          accessToken,
          refreshToken: rotated.next.rawToken,
          expiresAt: rotated.next.expiresAt.toISOString(),
        };
      }

      case 'logout': {
        const tokenToRevoke = data.refreshToken || condoParams.refreshCookie;
        if (tokenToRevoke) {
          await rtManager.revokeByToken(tokenToRevoke);
        }
        condoParams.clearRefreshCookie?.();
        if (condoParams.user) {
          try {
            await redis.del(`session:active:${condoParams.user.id}`);
          } catch {
            // Ignorar fallo de Redis
          }
          await db('audit_logs').insert({
            user_id: condoParams.user.id,
            action: 'LOGOUT',
            entity: 'users',
            entity_id: condoParams.user.id,
            ip: condoParams.ip ?? null,
            request_id: condoParams.requestId ?? null,
          });
        }
        return { ok: true };
      }

      case 'forgot': {
        const email = (data.email ?? '').trim().toLowerCase();
        if (!email) {
          throw new BadRequest('El correo es requerido.');
        }
        const user = await db('users').where({ email, is_active: true }).first();
        if (user) {
          const rawToken = crypto.randomBytes(32).toString('hex');
          const tokenHash = crypto.createHash('sha256').update(rawToken).digest('hex');
          await redis.set(`pwdreset:${tokenHash}`, user.id, 'EX', 30 * 60);
          // En Fase 3/4 se encola en `mail-send` (Mailpit/SMTP)
          await db('audit_logs').insert({
            user_id: user.id,
            action: 'PASSWORD_RESET_REQUESTED',
            entity: 'users',
            entity_id: user.id,
            ip: condoParams.ip ?? null,
            request_id: condoParams.requestId ?? null,
          });
        }
        // Siempre respuesta genérica para evitar enumeración de correos
        return {
          ok: true,
          message: 'Si el correo está registrado, recibirás instrucciones para restablecer tu contraseña.',
        };
      }

      case 'reset': {
        if (!data.token || !data.newPassword || data.newPassword.length < 8) {
          throw new BadRequest('Token inválido o contraseña menor a 8 caracteres.');
        }
        const tokenHash = crypto.createHash('sha256').update(data.token).digest('hex');
        const userId = await redis.get(`pwdreset:${tokenHash}`);
        if (!userId) {
          throw new BadRequest('El enlace de recuperación expiró o no es válido.');
        }

        const rounds = Number(process.env.BCRYPT_ROUNDS ?? 12);
        const passwordHash = await bcrypt.hash(data.newPassword, rounds);
        await db('users').where({ id: userId }).update({
          password_hash: passwordHash,
          password_changed_at: new Date(),
          failed_login_count: 0,
          locked_until: null,
        });
        await redis.del(`pwdreset:${tokenHash}`);

        await db('audit_logs').insert({
          user_id: userId,
          action: 'PASSWORD_RESET_COMPLETED',
          entity: 'users',
          entity_id: userId,
          ip: condoParams.ip ?? null,
          request_id: condoParams.requestId ?? null,
        });

        return { ok: true };
      }

      case 'me': {
        if (!condoParams.user) {
          throw new NotAuthenticated('No autenticado.');
        }
        const memberships = (await db('memberships as m')
          .join('condominiums as c', 'c.id', 'm.condominium_id')
          .where({ 'm.user_id': condoParams.user.id, 'm.is_active': true, 'c.is_active': true })
          .select(
            'm.id',
            'm.condominium_id',
            'm.role',
            'c.name as condominium_name',
            'c.slug as condominium_slug',
          )) as MembershipInfo[];

        return {
          user: {
            ...condoParams.user,
            memberships,
          },
        };
      }

      default:
        throw new BadRequest('Acción de autenticación no soportada.');
    }
  }
}

export function registerAuthManagementService(app: Application) {
  app.use('auth-management', new AuthManagementService(app));
  app.service('auth-management').hooks({
    before: {
      create: [
        async (context: any) => {
          if (['issue_refresh', 'me'].includes(context.data?.action)) {
            await authenticate('jwt')(context);
          }
          return context;
        },
      ],
    },
  });
}
