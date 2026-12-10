import { defineStore } from 'pinia';

export interface Membership {
  id: string;
  condominium_id: string;
  role: 'SUPER_ADMIN' | 'ADMIN' | 'BOARD' | 'STAFF' | 'OWNER' | 'RESIDENT';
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

export interface LiveNotificationItem {
  id: string;
  kind: 'DOC_REVIEW' | 'DOC_QUARANTINE' | 'PAYMENT_REPORTED' | 'ANNOUNCEMENT';
  title: string;
  subtitle: string;
  to: string;
  createdAt: string;
  urgent: boolean;
}

let inflightRefresh: Promise<boolean> | null = null;

export const useAuthStore = defineStore('auth', {
  state: () => ({
    accessToken: '' as string,
    refreshToken: '' as string,
    user: null as AuthUser | null,
    activeCondominiumId: '' as string,
    pendingDocumentsCount: 0 as number,
    quarantinedDocumentsCount: 0 as number,
    pendingPaymentsCount: 0 as number,
    notifications: [] as LiveNotificationItem[],
    notificationsLoading: false as boolean,
    notificationsUpdatedAt: '' as string,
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
    inboxBadgeCount: (state) => state.pendingDocumentsCount + state.quarantinedDocumentsCount,
    totalAlertsCount: (state) =>
      state.pendingDocumentsCount + state.quarantinedDocumentsCount + state.pendingPaymentsCount,
  },

  actions: {
    hydrateFromStorage() {
      if (!import.meta.client) return;
      this.accessToken = sessionStorage.getItem('condo_access') ?? '';
      this.refreshToken = sessionStorage.getItem('condo_rt') ?? '';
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
      if (this.user?.memberships?.length) {
        const hasCurrent = this.user.memberships.some(
          (m) => m.condominium_id === this.activeCondominiumId,
        );
        if (!this.activeCondominiumId || !hasCurrent) {
          this.activeCondominiumId = this.user.memberships[0]!.condominium_id;
        }
      }
    },

    persist() {
      if (!import.meta.client) return;
      sessionStorage.setItem('condo_access', this.accessToken);
      if (this.refreshToken) sessionStorage.setItem('condo_rt', this.refreshToken);
      if (this.activeCondominiumId) localStorage.setItem('condo_tenant', this.activeCondominiumId);
      if (this.user) sessionStorage.setItem('condo_user', JSON.stringify(this.user));
    },

    setActiveCondominium(condoId: string) {
      this.activeCondominiumId = condoId;
      if (import.meta.client) localStorage.setItem('condo_tenant', condoId);
      this.syncNotifications();
    },

    async syncNotifications() {
      if (!this.accessToken || !this.activeCondominiumId) return;
      const role = this.activeRole;
      if (!['SUPER_ADMIN', 'ADMIN', 'BOARD'].includes(role)) return;

      const config = useRuntimeConfig();
      const headers: Record<string, string> = {
        Authorization: `Bearer ${this.accessToken}`,
        'x-condominium-id': this.activeCondominiumId,
      };

      this.notificationsLoading = true;
      try {
        const [pendingDocsRes, quarantinedRes, paymentsRes, noticesRes] = await Promise.all([
          $fetch<{ total?: number; data?: any[] }>(`${config.public.apiUrl}/inbound-documents`, {
            headers,
            query: { status: 'PENDING_REVIEW', '$sort[created_at]': -1, $limit: 5 },
          }).catch(() => ({ total: 0, data: [] })),
          $fetch<{ total?: number; data?: any[] }>(`${config.public.apiUrl}/inbound-documents`, {
            headers,
            query: { status: 'QUARANTINED', '$sort[created_at]': -1, $limit: 3 },
          }).catch(() => ({ total: 0, data: [] })),
          $fetch<{ total?: number; data?: any[] }>(`${config.public.apiUrl}/payments`, {
            headers,
            query: { status: 'REPORTED', '$sort[created_at]': -1, $limit: 5 },
          }).catch(() => ({ total: 0, data: [] })),
          $fetch<{ total?: number; data?: any[] }>(`${config.public.apiUrl}/announcements`, {
            headers,
            query: { '$sort[created_at]': -1, $limit: 2 },
          }).catch(() => ({ total: 0, data: [] })),
        ]);

        const pDocs = pendingDocsRes.data ?? [];
        const qDocs = quarantinedRes.data ?? [];
        const rPays = paymentsRes.data ?? [];
        const notices = noticesRes.data ?? [];

        this.pendingDocumentsCount = pendingDocsRes.total ?? pDocs.length;
        this.quarantinedDocumentsCount = quarantinedRes.total ?? qDocs.length;
        this.pendingPaymentsCount = paymentsRes.total ?? rPays.length;

        const items: LiveNotificationItem[] = [];

        for (const d of qDocs) {
          const parsed = typeof d.parsed_data === 'string' ? JSON.parse(d.parsed_data) : (d.parsed_data ?? {});
          items.push({
            id: `q-${d.id}`,
            kind: 'DOC_QUARANTINE',
            title: `Alerta en cuarentena (${d.doc_kind === 'PAYMENT_PROOF' ? 'Comprobante' : 'Factura'})`,
            subtitle: parsed.note || parsed.filename || parsed.supplierName || `ID ${String(d.id).slice(0, 8)}`,
            to: '/app/bandeja?tab=QUARANTINED',
            createdAt: d.created_at ?? new Date().toISOString(),
            urgent: true,
          });
        }

        for (const d of pDocs) {
          const parsed = typeof d.parsed_data === 'string' ? JSON.parse(d.parsed_data) : (d.parsed_data ?? {});
          const label = d.doc_kind === 'PAYMENT_PROOF' ? 'Comprobante entrante' : 'Factura en Bandeja';
          const detail =
            parsed.supplierName ||
            parsed.description ||
            parsed.reference ||
            parsed.invoiceNumber ||
            parsed.filename ||
            `Confianza ${Math.round(Number(d.confidence || 0) * 100)}%`;
          const amt = parsed.total || parsed.amount ? ` · ${parsed.currency || 'USD'} ${parsed.total || parsed.amount}` : '';
          items.push({
            id: `d-${d.id}`,
            kind: 'DOC_REVIEW',
            title: `${label} por aprobar`,
            subtitle: `${detail}${amt}`,
            to: '/app/bandeja?tab=PENDING_REVIEW',
            createdAt: d.created_at ?? new Date().toISOString(),
            urgent: true,
          });
        }

        for (const p of rPays) {
          items.push({
            id: `p-${p.id}`,
            kind: 'PAYMENT_REPORTED',
            title: `Pago reportado pendiente FIFO (${p.number || 'S/N'})`,
            subtitle: `Ref. ${p.bank_reference || p.method} · ${p.currency} ${p.amount}`,
            to: '/app/finanzas',
            createdAt: p.created_at ?? p.paid_at ?? new Date().toISOString(),
            urgent: true,
          });
        }

        for (const a of notices) {
          items.push({
            id: `a-${a.id}`,
            kind: 'ANNOUNCEMENT',
            title: a.title,
            subtitle: 'Comunicado oficial publicado',
            to: '/app/avisos',
            createdAt: a.published_at ?? a.created_at ?? new Date().toISOString(),
            urgent: false,
          });
        }

        this.notifications = items.slice(0, 10);
        this.notificationsUpdatedAt = new Date().toLocaleTimeString('es-VE', {
          hour: '2-digit',
          minute: '2-digit',
          second: '2-digit',
        });
      } finally {
        this.notificationsLoading = false;
      }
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
      const hasCurrent = res.user.memberships?.some(
        (m) => m.condominium_id === this.activeCondominiumId,
      );
      if ((!this.activeCondominiumId || !hasCurrent) && res.user.memberships?.length) {
        this.activeCondominiumId = res.user.memberships[0]!.condominium_id;
      }

      this.persist();

      // Emitir refresh token rotativo en segundo plano sin bloquear la transición inmediata al panel
      $fetch<{ refreshToken: string }>(`${config.public.apiUrl}/auth-management`, {
        method: 'POST',
        credentials: 'include',
        headers: { Authorization: `Bearer ${this.accessToken}` },
        body: { action: 'issue_refresh' },
      })
        .then((rt) => {
          this.refreshToken = rt.refreshToken;
          this.persist();
        })
        .catch(() => {});
    },

    async refreshSession(): Promise<boolean> {
      if (inflightRefresh) return inflightRefresh;
      const config = useRuntimeConfig();
      inflightRefresh = (async () => {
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
          if (res.refreshToken) this.refreshToken = res.refreshToken;
          this.persist();
          return true;
        } catch {
          this.clearSession();
          return false;
        } finally {
          inflightRefresh = null;
        }
      })();
      return inflightRefresh;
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
      this.pendingDocumentsCount = 0;
      this.quarantinedDocumentsCount = 0;
      this.pendingPaymentsCount = 0;
      this.notifications = [];
      if (import.meta.client) {
        sessionStorage.removeItem('condo_access');
        sessionStorage.removeItem('condo_rt');
        sessionStorage.removeItem('condo_user');
        localStorage.removeItem('condo_refresh');
        localStorage.removeItem('condo_tenant');
      }
    },
  },
});
