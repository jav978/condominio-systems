import { Forbidden, NotAuthenticated } from '@feathersjs/errors';
import type { MembershipRole } from '@condo/shared';
import type { CondoHookContext } from '../types.js';

export interface AuthorizeOptions {
  roles?: MembershipRole[];
  allowSuperAdmin?: boolean;
  superAdminOnly?: boolean;
}

/**
 * Hook declarativo de control de acceso basado en roles (RBAC).
 */
export function authorize(options: AuthorizeOptions = {}) {
  const allowSuperAdmin = options.allowSuperAdmin ?? true;
  const superAdminOnly = options.superAdminOnly ?? false;
  const roles = options.roles ?? [];

  return async (context: CondoHookContext) => {
    if (!context.params.provider && !context.params.user) {
      return context;
    }

    const user = context.params.user;
    if (!user) {
      throw new NotAuthenticated('Autenticación requerida.');
    }

    if (user.is_super_admin) {
      if (allowSuperAdmin || superAdminOnly) {
        return context;
      }
    }

    if (superAdminOnly) {
      throw new Forbidden('Acción reservada para el Superadministrador.');
    }

    const activeRole = context.params.membershipRole;
    if (!activeRole || activeRole === 'SUPER_ADMIN' || !roles.includes(activeRole)) {
      throw new Forbidden('No cuentas con permisos suficientes para esta acción.');
    }

    return context;
  };
}
