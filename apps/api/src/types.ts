import type { MembershipRole } from '@condo/shared';
import type { Application, HookContext, Params } from '@feathersjs/feathers';
import type { Knex } from 'knex';
import type { Redis } from 'ioredis';

export interface MembershipInfo {
  id: string;
  condominium_id: string;
  role: MembershipRole | 'SUPER_ADMIN';
  condominium_name?: string;
  condominium_slug?: string;
}

export interface AuthenticatedUser {
  id: string;
  email: string;
  first_name: string;
  last_name: string;
  phone?: string | null;
  is_super_admin: boolean;
  is_active: boolean;
  memberships?: MembershipInfo[];
}

export interface CondoParams extends Params {
  user?: AuthenticatedUser;
  condominiumId?: string;
  membershipRole?: MembershipRole | 'SUPER_ADMIN';
  headers?: Record<string, string | string[] | undefined>;
  ip?: string;
  requestId?: string;
  refreshCookie?: string;
  setRefreshCookie?: (token: string, expiresAt: Date) => void;
  clearRefreshCookie?: () => void;
}

export type CondoHookContext<S = any> = HookContext<Application, S> & {
  params: CondoParams;
};

export interface CondoAppHelpers {
  db: Knex;
  redis: Redis;
}
