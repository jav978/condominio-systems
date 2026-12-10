<script setup lang="ts">
import { ADMIN_NAV_ITEMS } from '~/utils/rbac';

const auth = useAuthStore();
const toast = useToastStore();
const condoMenuOpen = ref(false);
const isAdmin = computed(() => ['SUPER_ADMIN', 'ADMIN'].includes(auth.activeRole));
const route = useRoute();
const { colorMode, toggleTheme } = useThemeToggle();

const mobileMenuOpen = ref(false);
const sidebarCollapsed = ref(false);
const quickMenuOpen = ref(false);
const notifMenuOpen = ref(false);
const canSeeNotifications = computed(() => ['SUPER_ADMIN', 'ADMIN', 'BOARD'].includes(auth.activeRole));
const api = useApi();
const searchOpen = ref(false);
const searchQuery = ref('');
const searchLoading = ref(false);
const searchEntities = ref<Array<{ id: string; group: string; label: string; sub: string; icon: string; to?: string; condoId?: string }>>([]);

const navItems = computed(() =>
  ADMIN_NAV_ITEMS.filter((item) => item.roles.includes(auth.activeRole)).map((item) => ({
    ...item,
    badge: item.hasBadge ? () => auth.inboxBadgeCount : undefined,
  })),
);

const filteredSearchItems = computed(() => {
  const q = searchQuery.value.trim().toLowerCase();
  if (!q) return navItems.value;
  return navItems.value.filter((item) => item.label.toLowerCase().includes(q));
});

let searchDebounce: ReturnType<typeof setTimeout> | null = null;
watch(searchQuery, (val) => {
  if (searchDebounce) clearTimeout(searchDebounce);
  const q = val.trim().toLowerCase();
  if (q.length < 2) {
    searchEntities.value = [];
    return;
  }
  searchDebounce = setTimeout(async () => {
    searchLoading.value = true;
    try {
      const results: Array<{ id: string; group: string; label: string; sub: string; icon: string; to?: string; condoId?: string }> = [];

      // 1. Condominios disponibles (útil para Superadmin y Administradoras multi-edificio)
      for (const m of auth.memberships) {
        if ((m.condominium_name || '').toLowerCase().includes(q) || (m.condominium_slug || '').toLowerCase().includes(q)) {
          results.push({
            id: `condo-${m.condominium_id}`,
            group: 'Condominio',
            label: m.condominium_name || m.condominium_id,
            sub: `Cambiar a este edificio (${m.role})`,
            icon: 'lucide:building',
            condoId: m.condominium_id,
          });
        }
      }

      // 2. Unidades, Personas y Avisos del condominio activo
      const [unitsRes, peopleRes, noticesRes] = await Promise.all([
        api.request<{ data: any[] }>('/units', { query: { is_active: true, $limit: 100 } }).catch(() => ({ data: [] })),
        ['SUPER_ADMIN', 'ADMIN', 'STAFF'].includes(auth.activeRole)
          ? api.request<{ data: any[] }>('/people', { query: { $limit: 100 } }).catch(() => ({ data: [] }))
          : Promise.resolve({ data: [] }),
        api.request<{ data: any[] }>('/announcements', { query: { $limit: 30 } }).catch(() => ({ data: [] })),
      ]);

      for (const u of (unitsRes.data ?? []).filter((x) => String(x.code || '').toLowerCase().includes(q) || String(x.floor || '').toLowerCase().includes(q)).slice(0, 5)) {
        results.push({
          id: `unit-${u.id}`,
          group: 'Unidad',
          label: `Unidad ${u.code}`,
          sub: `Piso ${u.floor || '—'} · Alícuota ${Number(u.aliquot || 0).toFixed(3)}%`,
          icon: 'lucide:building-2',
          to: '/app/unidades',
        });
      }

      for (const p of (peopleRes.data ?? []).filter((x) => {
        const name = (x.company_name || `${x.first_name || ''} ${x.last_name || ''}`).toLowerCase();
        const doc = String(x.document_number || '').toLowerCase();
        return name.includes(q) || doc.includes(q);
      }).slice(0, 5)) {
        results.push({
          id: `person-${p.id}`,
          group: p.kind === 'LEGAL' ? 'Figura Jurídica' : 'Persona CRM',
          label: p.company_name || `${p.first_name || ''} ${p.last_name || ''}`.trim(),
          sub: `${p.document_type || 'V'}-${p.document_number || '—'} · ${p.is_supplier ? 'Proveedor' : 'Propietario'}`,
          icon: 'lucide:user',
          to: '/app/personas',
        });
      }

      for (const a of (noticesRes.data ?? []).filter((x) => String(x.title || '').toLowerCase().includes(q)).slice(0, 3)) {
        results.push({
          id: `ann-${a.id}`,
          group: 'Aviso',
          label: a.title,
          sub: 'Comunicado oficial del condominio',
          icon: 'lucide:megaphone',
          to: '/app/avisos',
        });
      }

      searchEntities.value = results;
    } finally {
      searchLoading.value = false;
    }
  }, 180);
});

const currentPageTitle = computed(() => {
  const matched = navItems.value.find((item) =>
    item.to === '/app' ? route.path === '/app' : route.path.startsWith(item.to),
  );
  return matched?.label || 'Panel Principal';
});

const userInitials = computed(() => {
  const name = auth.fullName || auth.user?.email || 'U';
  return name
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() || '')
    .join('');
});

function handleKeydown(e: KeyboardEvent) {
  if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
    e.preventDefault();
    searchOpen.value = !searchOpen.value;
    searchQuery.value = '';
  } else if (e.key === 'Escape') {
    searchOpen.value = false;
    quickMenuOpen.value = false;
    condoMenuOpen.value = false;
    notifMenuOpen.value = false;
  }
}

let notifTimer: ReturnType<typeof setInterval> | null = null;
onMounted(() => {
  window.addEventListener('keydown', handleKeydown);
  auth.syncNotifications();
  notifTimer = setInterval(() => auth.syncNotifications(), 15000);
});
onBeforeUnmount(() => {
  window.removeEventListener('keydown', handleKeydown);
  if (notifTimer) clearInterval(notifTimer);
});

async function openNotificationTarget(to: string) {
  notifMenuOpen.value = false;
  await navigateTo(to);
}

async function navigateFromSearch(to?: string, condoId?: string) {
  searchOpen.value = false;
  searchQuery.value = '';
  searchEntities.value = [];
  if (condoId) {
    auth.setActiveCondominium(condoId);
    toast.info('Condominio activo cambiado', auth.activeCondominium?.condominium_name || condoId);
    return;
  }
  if (to) await navigateTo(to);
}

function selectCondominium(m: { condominium_id: string; condominium_name?: string }) {
  condoMenuOpen.value = false;
  if (m.condominium_id === auth.activeCondominiumId) return;
  auth.setActiveCondominium(m.condominium_id);
  toast.info('Condominio cambiado', m.condominium_name || m.condominium_id);
}

async function handleLogout() {
  await auth.logout();
  await navigateTo('/login');
}
</script>

<template>
  <div class="min-h-screen flex bg-surface text-on-surface">
    <!-- Backdrop móvil -->
    <div
      v-if="mobileMenuOpen"
      class="fixed inset-0 !mt-0 z-20 bg-black/30 lg:hidden"
      @click="mobileMenuOpen = false"
    />

    <!-- Sidebar estilo Nuxt UI Pro -->
    <aside
      class="fixed inset-y-0 left-0 z-30 bg-surface-low border-r border-outline-variant flex flex-col transition-all duration-200"
      :class="[
        sidebarCollapsed ? 'lg:w-16' : 'lg:w-64',
        'w-64',
        mobileMenuOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0',
      ]"
    >
      <!-- Selector de Condominio / Workspace -->
      <div class="px-3 py-3 flex items-center justify-between gap-2.5 border-b border-outline-variant">
        <div class="flex items-center gap-3 min-w-0 flex-1">
          <img
            v-if="auth.activeCondominium?.condominium_slug === 'residencias-aracay'"
            src="/logos/residencias-aracay.jpg"
            alt="Edificio Residencias Aracay"
            class="h-11 w-11 rounded-lg object-contain bg-white p-1 border border-outline-variant shadow-xs shrink-0"
          />
          <div
            v-else
            class="h-11 w-11 rounded-lg bg-primary/10 text-primary border border-primary/20 flex items-center justify-center shrink-0"
          >
            <Icon name="lucide:building-2" class="w-5 h-5" />
          </div>

          <div v-if="!sidebarCollapsed" class="relative min-w-0 flex-1">
            <button
              type="button"
              class="w-full text-left group flex items-center justify-between gap-1.5 rounded-md py-0.5 hover:text-primary transition-colors"
              :title="auth.activeCondominium?.condominium_name"
              @click="auth.memberships.length > 1 && (condoMenuOpen = !condoMenuOpen)"
            >
              <div class="min-w-0 flex-1">
                <div class="text-[10px] font-semibold uppercase tracking-wider text-on-surface-variant">
                  Condominio activo
                </div>
                <div class="mt-0.5 text-xs font-bold text-on-surface leading-tight line-clamp-2 group-hover:text-primary">
                  {{ auth.activeCondominium?.condominium_name || 'Edificio Residencias Aracay' }}
                </div>
              </div>
              <Icon
                v-if="auth.memberships.length > 1"
                name="lucide:chevrons-up-down"
                class="w-3.5 h-3.5 text-on-surface-variant shrink-0"
              />
            </button>

            <div
              v-if="condoMenuOpen"
              class="absolute left-0 top-full mt-2 w-64 max-h-80 overflow-y-auto rounded-xl bg-surface-lowest border border-outline-variant shadow-xl py-1.5 z-50"
            >
              <div class="px-3 py-1.5 text-[10px] font-semibold uppercase tracking-wider text-on-surface-variant border-b border-outline-variant">
                Cambiar edificio ({{ auth.memberships.length }})
              </div>
              <button
                v-for="m in auth.memberships"
                :key="m.condominium_id"
                type="button"
                class="w-full px-3 py-2 text-left text-xs flex items-center justify-between gap-2 hover:bg-surface-container transition-colors"
                :class="m.condominium_id === auth.activeCondominiumId ? 'bg-primary/10 text-primary font-semibold' : 'text-on-surface'"
                @click="selectCondominium(m)"
              >
                <span class="truncate">{{ m.condominium_name || m.condominium_id }}</span>
                <Icon
                  v-if="m.condominium_id === auth.activeCondominiumId"
                  name="lucide:check"
                  class="w-3.5 h-3.5 shrink-0 text-primary"
                />
              </button>
            </div>
          </div>
        </div>
        <button
          class="lg:hidden text-on-surface-variant inline-flex items-center justify-center p-1"
          aria-label="Cerrar menú"
          @click="mobileMenuOpen = false"
        >
          <Icon name="lucide:x" class="w-4 h-4" />
        </button>
      </div>

      <!-- Buscador rápido (⌘ K) -->
      <div v-if="!sidebarCollapsed" class="px-3 pt-3 pb-1">
        <button
          type="button"
          class="w-full flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg border border-outline-variant bg-surface-lowest text-xs text-on-surface-variant hover:border-outline transition-colors"
          @click="searchOpen = true; searchQuery = ''"
        >
          <span class="flex items-center gap-2">
            <Icon name="lucide:search" class="w-3.5 h-3.5" />
            <span>Buscar...</span>
          </span>
          <span class="flex items-center gap-0.5 text-[10px] font-mono">
            <kbd class="px-1 py-0.5 rounded bg-surface-container border border-outline-variant">⌘</kbd>
            <kbd class="px-1 py-0.5 rounded bg-surface-container border border-outline-variant">K</kbd>
          </span>
        </button>
      </div>

      <!-- Navegación principal -->
      <nav class="flex-1 px-2.5 py-3 space-y-0.5 overflow-y-auto">
        <NuxtLink
          v-for="item in navItems"
          :key="item.to"
          :to="item.to"
          :title="sidebarCollapsed ? item.label : undefined"
          class="flex items-center justify-between px-2.5 py-2 rounded-lg text-[13px] font-medium transition-colors"
          :class="
            (item.to === '/app' ? route.path === '/app' : route.path.startsWith(item.to))
              ? 'bg-primary/10 text-primary font-semibold'
              : 'text-on-surface-variant hover:bg-surface-container/70 hover:text-on-surface'
          "
          @click="mobileMenuOpen = false"
        >
          <span class="flex items-center gap-2.5 min-w-0">
            <Icon :name="item.icon" class="w-4 h-4 shrink-0" />
            <span v-if="!sidebarCollapsed" class="truncate">{{ item.label }}</span>
          </span>
          <span
            v-if="!sidebarCollapsed && item.badge && item.badge() > 0"
            class="px-1.5 py-0.5 min-w-[20px] text-center rounded text-[11px] font-mono font-medium bg-surface-lowest border border-outline-variant text-on-surface-variant"
          >
            {{ item.badge() }}
          </span>
        </NuxtLink>
      </nav>

      <!-- Enlaces secundarios y perfil de usuario -->
      <div class="p-2.5 border-t border-outline-variant space-y-2">
        <div class="flex items-center justify-between gap-1.5 pb-1">
          <a
            href="/ayuda/"
            target="_blank"
            rel="noopener"
            :title="sidebarCollapsed ? 'Manual de Usuario y Ayuda' : undefined"
            class="flex-1 min-w-0 flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-xs text-on-surface-variant hover:bg-surface-container/70 hover:text-on-surface"
          >
            <Icon name="lucide:life-buoy" class="w-3.5 h-3.5 shrink-0" />
            <span v-if="!sidebarCollapsed" class="truncate">Manual y Ayuda</span>
          </a>
          <UiAppVersionBadge v-if="!sidebarCollapsed" />
        </div>

        <div class="flex items-center justify-between gap-2 px-2 py-1.5 rounded-lg hover:bg-surface-container/70">
          <div class="flex items-center gap-2.5 min-w-0">
            <div class="h-7 w-7 rounded-full bg-primary/15 text-primary text-xs font-bold flex items-center justify-center shrink-0">
              {{ userInitials }}
            </div>
            <div v-if="!sidebarCollapsed" class="min-w-0">
              <div class="text-xs font-semibold text-on-surface truncate">
                {{ auth.fullName || auth.user?.email }}
              </div>
              <div class="text-[11px] text-on-surface-variant truncate">
                {{ auth.activeCondominium?.role || 'SUPER_ADMIN' }}
              </div>
            </div>
          </div>
          <button
            v-if="!sidebarCollapsed"
            type="button"
            title="Cerrar sesión"
            class="p-1.5 rounded-md text-on-surface-variant hover:text-danger hover:bg-danger-container/50 transition-colors"
            @click="handleLogout"
          >
            <Icon name="lucide:log-out" class="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    </aside>

    <!-- Área Principal -->
    <div
      class="flex-1 flex flex-col min-w-0 transition-all duration-200"
      :class="sidebarCollapsed ? 'lg:pl-16' : 'lg:pl-64'"
    >
      <!-- Header limpio de una sola línea (h-14) -->
      <header
        class="h-14 sticky top-0 z-20 bg-surface/95 backdrop-blur border-b border-outline-variant px-4 lg:px-6 flex items-center justify-between gap-4"
      >
        <div class="flex items-center gap-2.5 min-w-0">
          <button
            type="button"
            class="lg:hidden p-1.5 rounded-lg text-on-surface-variant hover:bg-surface-container"
            aria-label="Abrir menú"
            @click="mobileMenuOpen = !mobileMenuOpen"
          >
            <Icon name="lucide:menu" class="w-4 h-4" />
          </button>
          <button
            type="button"
            class="hidden lg:inline-flex p-1.5 rounded-lg text-on-surface-variant hover:bg-surface-container transition-colors"
            title="Contraer / expandir menú"
            @click="sidebarCollapsed = !sidebarCollapsed"
          >
            <Icon name="lucide:panel-left" class="w-4 h-4" />
          </button>
          <h1 class="text-sm font-semibold text-on-surface truncate">{{ currentPageTitle }}</h1>
        </div>

        <div class="flex items-center gap-2">
          <button
            type="button"
            data-tooltip="Búsqueda global del sistema: módulos, unidades, propietarios, RIF y edificios (Ctrl + K)"
            class="p-2 rounded-lg text-on-surface-variant hover:bg-surface-container transition-colors inline-flex items-center gap-1.5 text-xs"
            @click="searchOpen = true; searchQuery = ''"
          >
            <Icon name="lucide:search" class="w-4 h-4" />
            <span class="hidden xl:inline text-on-surface-variant">Buscar</span>
            <kbd class="hidden xl:inline px-1 py-0.2 rounded bg-surface-container border border-outline-variant text-[10px] font-mono">⌃K</kbd>
          </button>

          <UiBcvRateTicker />

          <button
            type="button"
            class="p-2 rounded-lg text-on-surface-variant hover:bg-surface-container transition-colors"
            :title="colorMode.value === 'dark' ? 'Cambiar a modo claro' : 'Cambiar a modo oscuro'"
            @click="toggleTheme"
          >
            <Icon :name="colorMode.value === 'dark' ? 'lucide:sun' : 'lucide:moon'" class="w-4 h-4" />
          </button>

          <div v-if="canSeeNotifications" class="relative">
            <button
              type="button"
              class="relative p-2 rounded-lg text-on-surface-variant hover:bg-surface-container transition-colors inline-flex items-center"
              title="Centro de notificaciones y Bandeja en tiempo real"
              @click="notifMenuOpen = !notifMenuOpen; quickMenuOpen = false; if (notifMenuOpen) auth.syncNotifications()"
            >
              <Icon name="lucide:bell" class="w-4 h-4" />
              <span
                v-if="auth.totalAlertsCount > 0"
                class="absolute -top-0.5 -right-0.5 min-w-[17px] h-[17px] px-1 rounded-full bg-danger text-white text-[10px] font-bold flex items-center justify-center ring-2 ring-surface"
              >
                {{ auth.totalAlertsCount > 99 ? '99+' : auth.totalAlertsCount }}
              </span>
            </button>

            <div
              v-if="notifMenuOpen"
              class="absolute right-0 mt-2 w-80 sm:w-96 rounded-xl bg-surface-lowest border border-outline-variant shadow-xl z-50 overflow-hidden text-xs"
            >
              <div class="px-3.5 py-2.5 border-b border-outline-variant flex items-center justify-between bg-surface-low/60">
                <div class="flex items-center gap-2">
                  <span class="relative flex h-2 w-2">
                    <span class="animate-ping absolute inline-flex h-full w-full rounded-full bg-primary opacity-75" />
                    <span class="relative inline-flex rounded-full h-2 w-2 bg-primary" />
                  </span>
                  <span class="font-semibold text-on-surface">Notificaciones en Vivo</span>
                  <span v-if="auth.notificationsUpdatedAt" class="text-[10px] font-mono text-on-surface-variant">
                    · {{ auth.notificationsUpdatedAt }}
                  </span>
                </div>
                <button
                  type="button"
                  class="p-1 rounded hover:bg-surface-container text-on-surface-variant hover:text-primary transition-colors"
                  title="Actualizar ahora"
                  @click.stop="auth.syncNotifications()"
                >
                  <Icon name="lucide:refresh-cw" class="w-3.5 h-3.5" :class="auth.notificationsLoading && 'animate-spin'" />
                </button>
              </div>

              <div class="grid grid-cols-3 gap-1.5 p-2.5 border-b border-outline-variant bg-surface-low/30 text-center">
                <button
                  type="button"
                  class="p-1.5 rounded-lg bg-surface-lowest border border-outline-variant hover:border-primary/50 transition-colors"
                  @click="openNotificationTarget('/app/bandeja?tab=PENDING_REVIEW')"
                >
                  <div class="font-mono font-bold text-sm text-primary">{{ auth.pendingDocumentsCount }}</div>
                  <div class="text-[10px] text-on-surface-variant">Por revisar</div>
                </button>
                <button
                  type="button"
                  class="p-1.5 rounded-lg bg-surface-lowest border border-outline-variant hover:border-warning/60 transition-colors"
                  @click="openNotificationTarget('/app/bandeja?tab=QUARANTINED')"
                >
                  <div class="font-mono font-bold text-sm text-warning">{{ auth.quarantinedDocumentsCount }}</div>
                  <div class="text-[10px] text-on-surface-variant">Cuarentena</div>
                </button>
                <button
                  type="button"
                  class="p-1.5 rounded-lg bg-surface-lowest border border-outline-variant hover:border-primary/50 transition-colors"
                  @click="openNotificationTarget('/app/finanzas')"
                >
                  <div class="font-mono font-bold text-sm text-on-surface">{{ auth.pendingPaymentsCount }}</div>
                  <div class="text-[10px] text-on-surface-variant">Pagos FIFO</div>
                </button>
              </div>

              <div class="max-h-72 overflow-y-auto divide-y divide-outline-variant">
                <div v-if="!auth.notifications.length" class="p-6 text-center text-on-surface-variant">
                  Sin alertas ni documentos pendientes en este condominio.
                </div>
                <button
                  v-for="n in auth.notifications"
                  :key="n.id"
                  type="button"
                  class="w-full text-left px-3.5 py-2.5 hover:bg-surface-low transition-colors flex items-start gap-2.5"
                  @click="openNotificationTarget(n.to)"
                >
                  <div
                    class="mt-0.5 h-6 w-6 rounded-full flex items-center justify-center shrink-0"
                    :class="
                      n.kind === 'DOC_QUARANTINE'
                        ? 'bg-danger/15 text-danger'
                        : n.kind === 'PAYMENT_REPORTED'
                          ? 'bg-warning/15 text-warning'
                          : 'bg-primary/15 text-primary'
                    "
                  >
                    <Icon
                      :name="
                        n.kind === 'DOC_QUARANTINE'
                          ? 'lucide:shield-alert'
                          : n.kind === 'PAYMENT_REPORTED'
                            ? 'lucide:wallet'
                            : n.kind === 'ANNOUNCEMENT'
                              ? 'lucide:megaphone'
                              : 'lucide:inbox'
                      "
                      class="w-3.5 h-3.5"
                    />
                  </div>
                  <div class="min-w-0 flex-1">
                    <div class="font-semibold text-on-surface truncate">{{ n.title }}</div>
                    <div class="text-[11px] text-on-surface-variant truncate mt-0.5">{{ n.subtitle }}</div>
                  </div>
                </button>
              </div>

              <div class="px-3.5 py-2 border-t border-outline-variant bg-surface-low/50 flex items-center justify-between">
                <button
                  type="button"
                  class="text-primary font-semibold hover:underline inline-flex items-center gap-1"
                  @click="openNotificationTarget('/app/bandeja')"
                >
                  <span>Abrir Bandeja completa</span>
                  <Icon name="lucide:arrow-right" class="w-3 h-3" />
                </button>
                <button
                  type="button"
                  class="text-on-surface-variant hover:text-on-surface"
                  @click="notifMenuOpen = false"
                >
                  Cerrar
                </button>
              </div>
            </div>
          </div>

          <!-- Botón verde '+ Nuevo' solo para Administrador -->
          <div v-if="isAdmin" class="relative">
            <button
              type="button"
              class="h-8 px-2.5 rounded-full bg-primary text-primary-on hover:opacity-90 inline-flex items-center gap-1 text-xs font-semibold shadow-sm transition-opacity"
              title="Acciones rápidas (gasto, morosidad, apartamento, propietario)"
              @click="quickMenuOpen = !quickMenuOpen"
            >
              <Icon name="lucide:plus" class="w-4 h-4" />
              <span class="hidden sm:inline">Nuevo</span>
            </button>

            <div
              v-if="quickMenuOpen"
              class="absolute right-0 mt-2 w-48 rounded-xl bg-surface-lowest border border-outline-variant shadow-lg py-1.5 text-xs z-40"
              @click="quickMenuOpen = false"
            >
              <NuxtLink
                to="/app/finanzas"
                class="flex items-center gap-2 px-3 py-2 text-on-surface hover:bg-surface-container"
              >
                <Icon name="lucide:receipt" class="w-3.5 h-3.5 text-primary" />
                <span>Registrar gasto común</span>
              </NuxtLink>
              <NuxtLink
                to="/app/morosidad"
                class="flex items-center gap-2 px-3 py-2 text-on-surface hover:bg-surface-container"
              >
                <Icon name="lucide:clock-alert" class="w-3.5 h-3.5 text-warning" />
                <span>Gestionar morosidad</span>
              </NuxtLink>
              <NuxtLink
                to="/app/unidades"
                class="flex items-center gap-2 px-3 py-2 text-on-surface hover:bg-surface-container"
              >
                <Icon name="lucide:building-2" class="w-3.5 h-3.5 text-on-surface-variant" />
                <span>Agregar apartamento</span>
              </NuxtLink>
              <NuxtLink
                to="/app/personas"
                class="flex items-center gap-2 px-3 py-2 text-on-surface hover:bg-surface-container"
              >
                <Icon name="lucide:user-plus" class="w-3.5 h-3.5 text-on-surface-variant" />
                <span>Registrar propietario</span>
              </NuxtLink>
            </div>
          </div>
        </div>
      </header>

      <main v-if="auth.isAuthenticated" :key="auth.activeCondominiumId" class="flex-1 p-4 lg:p-6 max-w-[1440px] w-full mx-auto">
        <slot />
      </main>

      <footer class="border-t border-outline-variant px-6 py-3 text-[11px] text-on-surface-variant flex flex-wrap items-center justify-between gap-2">
        <div>
          © {{ new Date().getFullYear() }} <strong class="text-on-surface">CondominioSystems</strong> · Todos los derechos reservados.
        </div>
        <div class="flex items-center gap-3">
          <UiAppVersionBadge show-commit />
          <a href="https://github.com/jav978/condominio-systems" target="_blank" rel="noopener" class="inline-flex items-center gap-1 hover:text-primary transition-colors">
            <Icon name="lucide:github" class="w-3.5 h-3.5" />
            <span>github.com/jav978</span>
          </a>
        </div>
      </footer>
    </div>

    <!-- Modal de Búsqueda Rápida (⌘ K) -->
    <div
      v-if="searchOpen"
      class="fixed inset-0 !mt-0 z-50 bg-black/40 backdrop-blur-[1px] flex items-start justify-center pt-20 p-4"
      @click.self="searchOpen = false"
    >
      <div class="w-full max-w-md rounded-xl bg-surface-lowest border border-outline-variant shadow-xl overflow-hidden">
        <div class="px-3.5 py-2.5 border-b border-outline-variant flex items-center gap-2">
          <Icon name="lucide:search" class="w-4 h-4 text-on-surface-variant" />
          <input
            v-model="searchQuery"
            autofocus
            placeholder="Buscar módulo, unidad (ej. 2-D), propietario, RIF o edificio..."
            class="flex-1 bg-transparent text-sm text-on-surface focus:outline-none"
          />
          <Icon v-if="searchLoading" name="lucide:loader-2" class="w-3.5 h-3.5 animate-spin text-primary" />
          <button
            type="button"
            class="text-[11px] font-mono px-1.5 py-0.5 rounded bg-surface-container text-on-surface-variant"
            @click="searchOpen = false"
          >
            ESC
          </button>
        </div>
        <div class="p-2 max-h-80 overflow-y-auto space-y-1">
          <div v-if="filteredSearchItems.length" class="px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wider text-on-surface-variant">
            Módulos
          </div>
          <button
            v-for="item in filteredSearchItems"
            :key="item.to"
            type="button"
            class="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-sm text-on-surface hover:bg-primary/10 hover:text-primary transition-colors text-left"
            @click="navigateFromSearch(item.to)"
          >
            <Icon :name="item.icon" class="w-4 h-4 shrink-0" />
            <span>{{ item.label }}</span>
          </button>

          <template v-if="searchEntities.length">
            <div class="px-2.5 pt-2 pb-1 text-[10px] font-semibold uppercase tracking-wider text-on-surface-variant border-t border-outline-variant">
              Resultados en el Sistema ({{ searchEntities.length }})
            </div>
            <button
              v-for="ent in searchEntities"
              :key="ent.id"
              type="button"
              class="w-full flex items-start justify-between gap-2 px-3 py-2 rounded-lg text-left hover:bg-primary/10 transition-colors"
              @click="navigateFromSearch(ent.to, ent.condoId)"
            >
              <div class="flex items-start gap-2.5 min-w-0">
                <Icon :name="ent.icon" class="w-4 h-4 mt-0.5 text-primary shrink-0" />
                <div class="min-w-0">
                  <div class="text-xs font-semibold text-on-surface truncate">{{ ent.label }}</div>
                  <div class="text-[11px] text-on-surface-variant truncate">{{ ent.sub }}</div>
                </div>
              </div>
              <span class="shrink-0 text-[10px] px-1.5 py-0.5 rounded bg-surface-container text-on-surface-variant">
                {{ ent.group }}
              </span>
            </button>
          </template>

          <div
            v-if="!filteredSearchItems.length && !searchEntities.length && !searchLoading"
            class="p-6 text-center text-xs text-on-surface-variant"
          >
            No se encontraron resultados para "{{ searchQuery }}".
          </div>
        </div>
      </div>
    </div>

    <UiAppToastContainer />
  </div>
</template>
