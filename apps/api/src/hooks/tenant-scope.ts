import { BadRequest, Forbidden, NotAuthenticated } from '@feathersjs/errors';
import type { Knex } from 'knex';
import type { MembershipRole } from '@condo/shared';
import type { CondoHookContext } from '../types.js';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export interface TenantScopeOptions {
  /** Si es true, exige el header x-condominium-id (por defecto true) */
  required?: boolean;
  /** Nombre de la columna de tenant en la tabla (por defecto 'condominium_id') */
  column?: string;
}

/**
 * Hook de aislamiento multi-tenant obligatorio.
 * - Valida que el usuario autenticado tenga membresía activa en el condominio solicitado
 *   (o sea SUPER_ADMIN).
 * - Inyecta `condominium_id` en `params.query` y `data`.
 * - Bloquea con 403 cualquier intento de suplantar otro `condominium_id` (anti-IDOR).
 */
export function tenantScope(options: TenantScopeOptions = {}) {
  const required = options.required ?? true;
  const column = options.column ?? 'condominium_id';

  return async (context: CondoHookContext) => {
    // Llamadas internas sin provider pueden omitir el scope si ya traen query explícita
    if (!context.params.provider && !context.params.user) {
      return context;
    }

    const user = context.params.user;
    if (!user) {
      throw new NotAuthenticated('Se requiere autenticación para acceder a este recurso.');
    }

    const headerVal = context.params.headers?.['x-condominium-id'];
    const requestedId =
      context.params.condominiumId ??
      (Array.isArray(headerVal) ? headerVal[0] : headerVal);

    if (!requestedId) {
      if (required) {
        throw new BadRequest('Falta el encabezado x-condominium-id.');
      }
      return context;
    }

    if (!UUID_RE.test(requestedId)) {
      throw new BadRequest('El encabezado x-condominium-id no es un UUID válido.');
    }

    let role: MembershipRole | 'SUPER_ADMIN' | undefined;

    if (user.is_super_admin) {
      role = 'SUPER_ADMIN';
    } else {
      const db = context.app.get('db') as Knex;
      const membership = await db('memberships')
        .where({
          user_id: user.id,
          condominium_id: requestedId,
          is_active: true,
        })
        .first<{ role: MembershipRole }>();

      if (!membership) {
        throw new Forbidden('No tienes acceso activo a este condominio.');
      }
      role = membership.role;
    }

    context.params.condominiumId = requestedId;
    context.params.membershipRole = role;

    // Forzar filtro en lecturas y mutaciones por ID
    if (['find', 'get', 'patch', 'update', 'remove'].includes(context.method)) {
      const query = (context.params.query ??= {});
      if (query[column] && query[column] !== requestedId) {
        throw new Forbidden('No está permitido consultar registros de otro condominio.');
      }
      query[column] = requestedId;
    }

    // Forzar columna en creación y bloquear cambio de tenant en patch/update
    if (context.method === 'create' && context.data) {
      const rows = Array.isArray(context.data) ? context.data : [context.data];
      for (const row of rows) {
        if (row[column] && row[column] !== requestedId) {
          throw new Forbidden('No está permitido crear registros en otro condominio.');
        }
        row[column] = requestedId;
      }
    }

    if ((context.method === 'patch' || context.method === 'update') && context.data) {
      if (context.data[column] && context.data[column] !== requestedId) {
        throw new Forbidden('No está permitido mover un registro a otro condominio.');
      }
      delete context.data[column];
    }

    return context;
  };
}
