import { defineStore } from 'pinia';

export interface Membership {
  id: string;
  condominium_id: string;
  role: 'ADMIN' | 'BOARD' | 'STAFF' | 'OWNER' | 'RESIDENT';
  condominium_name?: string;
  condominium_slug?: string;
}

export interface AuthUser {
  id: string;
  email: string;
  first_name: string;
  last_name: string;
  is_super_admin: boolean;
  memberships?: Membership[];
}

export const useAuthStore = defineStore('auth', {
  state: () => ({
    accessToken: '' as string,
    refreshToken: '' as string,
    user: null as AuthUser | null,
    activeCondominiumId: '' as string,
    pendingDocumentsCount: 0 as number,
  }),

  getters: {
    isAuthenticated: (state) => Boolean(state.accessToken && state.user),
    memberships: (state) => state.user?.memberships ?? [],
    activeCondominium(state) {
      return state.user?.memberships?.find(
        (m) => m.condominium_id === state.activeCondominiumId,
      );
    },
    activeRole(state): 'SUPER_ADMIN' | 'ADMIN' | 'BOARD' | 'STAFF' | 'OWNER' | 'RESIDENT' {
      if (state.user?.is_super_admin) return 'SUPER_ADMIN';
      const active = state.user?.memberships?.find((m) => m.condominium_id === state.activeCondominiumId);
      return active?.role ?? state.user?.memberships?.[0]?.role ?? 'OWNER';
    },
    fullName: (state) =>
      state.user ? `${state.user.first_name} ${state.user.last_name}`.trim() : '',
  },

  actions: {
    hydrateFromStorage() {
      if (!import.meta.client) return;
      this.accessToken = sessionStorage.getItem('condo_access') ?? '';
      // Limpieza preventiva: el refresh token ahora vive en cookie HttpOnly
      localStorage.removeItem('condo_refresh');
      this.activeCondominiumId = localStorage.getItem('condo_tenant') ?? '';
      const rawUser = sessionStorage.getItem('condo_user');
      if (rawUser) {
        try {
          this.user = JSON.parse(rawUser);
        } catch {
          this.user = null;
        }
      }
    },

    persist() {
      if (!import.meta.client) return;
      sessionStorage.setItem('condo_access', this.accessToken);
      // Refresh token gestionado vía cookie HttpOnly (no localStorage)
      if (this.activeCondominiumId) localStorage.setItem('condo_tenant', this.activeCondominiumId);
      if (this.user) sessionStorage.setItem('condo_user', JSON.stringify(this.user));
    },

    setActiveCondominium(condoId: string) {
      this.activeCondominiumId = condoId;
      if (import.meta.client) localStorage.setItem('condo_tenant', condoId);
    },

    async login(email: string, password: string) {
      const config = useRuntimeConfig();
      const res = await $fetch<{ accessToken: string; user: AuthUser }>(
        `${config.public.apiUrl}/authentication`,
        {
          method: 'POST',
          body: { strategy: 'local', email, password },
        },
      );

      this.accessToken = res.accessToken;
      this.user = res.user;
      if (!this.activeCondominiumId && res.user.memberships?.length) {
        this.activeCondominiumId = res.user.memberships[0]!.condominium_id;
      }

      // Solicitar refresh token rotativo en Redis
      try {
        const rt = await $fetch<{ refreshToken: string }>(
          `${config.public.apiUrl}/auth-management`,
          {
            method: 'POST',
            credentials: 'include',
            headers: { Authorization: `Bearer ${this.accessToken}` },
            body: { action: 'issue_refresh' },
          },
        );
        this.refreshToken = rt.refreshToken;
      } catch {
        // Opcional en entornos sin Redis activo
      }

      this.persist();
    },

    async refreshSession(): Promise<boolean> {
      const config = useRuntimeConfig();
      try {
        const res = await $fetch<{ accessToken: string; refreshToken?: string }>(
          `${config.public.apiUrl}/auth-management`,
          {
            method: 'POST',
            credentials: 'include',
            body: {
              action: 'refresh',
              ...(this.refreshToken ? { refreshToken: this.refreshToken } : {}),
            },
          },
        );
        this.accessToken = res.accessToken;
        this.refreshToken = res.refreshToken ?? '';
        this.persist();
        return true;
      } catch {
        this.clearSession();
        return false;
      }
    },

    async logout() {
      const config = useRuntimeConfig();
      await $fetch(`${config.public.apiUrl}/auth-management`, {
        method: 'POST',
        credentials: 'include',
        headers: this.accessToken ? { Authorization: `Bearer ${this.accessToken}` } : {},
        body: {
          action: 'logout',
          ...(this.refreshToken ? { refreshToken: this.refreshToken } : {}),
        },
      }).catch(() => {});
      this.clearSession();
    },

    clearSession() {
      this.accessToken = '';
      this.refreshToken = '';
      this.user = null;
      this.activeCondominiumId = '';
      if (import.meta.client) {
        sessionStorage.removeItem('condo_access');
        sessionStorage.removeItem('condo_user');
        localStorage.removeItem('condo_refresh');
        localStorage.removeItem('condo_tenant');
      }
    },
  },
});
