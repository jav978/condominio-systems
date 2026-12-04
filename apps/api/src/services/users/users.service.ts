import { authenticate } from '@feathersjs/authentication';
import { BadRequest } from '@feathersjs/errors';
import { KnexService } from '@feathersjs/knex';
import bcrypt from 'bcryptjs';
import type { Application } from '@feathersjs/feathers';
import type { Knex } from 'knex';
import { auditLog } from '../../hooks/audit.js';
import { authorize } from '../../hooks/authorize.js';
import { tenantScope } from '../../hooks/tenant-scope.js';
import type { CondoHookContext } from '../../types.js';

function stripPassword(record: any) {
  if (!record || typeof record !== 'object') return record;
  const { password_hash: _ph, ...rest } = record;
  return rest;
}

function sanitizeResult(context: CondoHookContext) {
  if (!context.params.provider) return context;
  if (Array.isArray(context.result)) {
    context.result = context.result.map(stripPassword);
  } else if (context.result && Array.isArray(context.result.data)) {
    context.result.data = context.result.data.map(stripPassword);
  } else {
    context.result = stripPassword(context.result);
  }
  return context;
}

async function hashPasswordHook(context: CondoHookContext) {
  if (!context.data) return context;
  const data = context.data as Record<string, unknown>;

  if (typeof data.email === 'string') {
    data.email = data.email.trim().toLowerCase();
  }

  if (typeof data.password === 'string') {
    if (data.password.length < 8) {
      throw new BadRequest('La contraseña debe tener al menos 8 caracteres.');
    }
    const rounds = Number(process.env.BCRYPT_ROUNDS ?? 12);
    data.password_hash = await bcrypt.hash(data.password, rounds);
    data.password_changed_at = new Date();
    delete data.password;
  } else if (context.method === 'create' && !data.password_hash) {
    throw new BadRequest('La contraseña es requerida.');
  }

  // Nunca permitir escalar a super_admin desde un cliente no super_admin
  if (!context.params.user?.is_super_admin) {
    delete data.is_super_admin;
  }

  return context;
}

export function registerUsersService(app: Application) {
  const db = app.get('db') as Knex;

  app.use(
    'users',
    new KnexService({
      Model: db,
      name: 'users',
      id: 'id',
      paginate: { default: 25, max: 100 },
    }),
  );

  app.service('users').hooks({
    before: {
      all: [authenticate('jwt')],
      find: [tenantScope({ required: false }), authorize({ roles: ['ADMIN'] })],
      get: [tenantScope({ required: false })],
      create: [
        tenantScope({ required: false }),
        authorize({ roles: ['ADMIN'] }),
        hashPasswordHook,
      ],
      patch: [
        tenantScope({ required: false }),
        authorize({ roles: ['ADMIN'] }),
        hashPasswordHook,
      ],
      remove: [authorize({ superAdminOnly: true })],
    },
    after: {
      all: [sanitizeResult],
      create: [auditLog('users')],
      patch: [auditLog('users')],
      remove: [auditLog('users')],
    },
  });
}
