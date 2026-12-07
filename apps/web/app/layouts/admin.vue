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
const searchOpen = ref(false);
const searchQuery = ref('');

const navItems = computed(() =>
  ADMIN_NAV_ITEMS.filter((item) => item.roles.includes(auth.activeRole)).map((item) => ({
    ...item,
    badge: item.hasBadge ? () => auth.pendingDocumentsCount : undefined,
  })),
);

const filteredSearchItems = computed(() => {
  const q = searchQuery.value.trim().toLowerCase();
  if (!q) return navItems.value;
  return navItems.value.filter((item) => item.label.toLowerCase().includes(q));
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
  }
}

onMounted(() => window.addEventListener('keydown', handleKeydown));
onBeforeUnmount(() => window.removeEventListener('keydown', handleKeydown));

async function navigateFromSearch(to: string) {
  searchOpen.value = false;
  searchQuery.value = '';
  await navigateTo(to);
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
      class="fixed inset-0 z-20 bg-black/30 lg:hidden"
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
        <div class="space-y-0.5 pb-1">
          <a
            href="/ayuda/"
            target="_blank"
            rel="noopener"
            :title="sidebarCollapsed ? 'Manual de Usuario y Ayuda' : undefined"
            class="flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-xs text-on-surface-variant hover:bg-surface-container/70 hover:text-on-surface"
          >
            <Icon name="lucide:life-buoy" class="w-3.5 h-3.5 shrink-0" />
            <span v-if="!sidebarCollapsed">Manual y Ayuda</span>
          </a>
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
          <UiBcvRateTicker />

          <button
            type="button"
            class="p-2 rounded-lg text-on-surface-variant hover:bg-surface-container transition-colors"
            :title="colorMode.value === 'dark' ? 'Cambiar a modo claro' : 'Cambiar a modo oscuro'"
            @click="toggleTheme"
          >
            <Icon :name="colorMode.value === 'dark' ? 'lucide:sun' : 'lucide:moon'" class="w-4 h-4" />
          </button>

          <NuxtLink
            v-if="isAdmin"
            to="/app/bandeja"
            class="relative p-2 rounded-lg text-on-surface-variant hover:bg-surface-container transition-colors"
            title="Bandeja y notificaciones"
          >
            <Icon name="lucide:bell" class="w-4 h-4" />
            <span
              v-if="auth.pendingDocumentsCount > 0"
              class="absolute top-1.5 right-1.5 h-2 w-2 rounded-full bg-danger ring-2 ring-surface"
            />
          </NuxtLink>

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
      class="fixed inset-0 z-50 bg-black/40 backdrop-blur-[1px] flex items-start justify-center pt-20 p-4"
      @click.self="searchOpen = false"
    >
      <div class="w-full max-w-md rounded-xl bg-surface-lowest border border-outline-variant shadow-xl overflow-hidden">
        <div class="px-3.5 py-2.5 border-b border-outline-variant flex items-center gap-2">
          <Icon name="lucide:search" class="w-4 h-4 text-on-surface-variant" />
          <input
            v-model="searchQuery"
            autofocus
            placeholder="Ir a módulo..."
            class="flex-1 bg-transparent text-sm text-on-surface focus:outline-none"
          />
          <button
            type="button"
            class="text-[11px] font-mono px-1.5 py-0.5 rounded bg-surface-container text-on-surface-variant"
            @click="searchOpen = false"
          >
            ESC
          </button>
        </div>
        <div class="p-2 max-h-64 overflow-y-auto space-y-0.5">
          <button
            v-for="item in filteredSearchItems"
            :key="item.to"
            type="button"
            class="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-sm text-on-surface hover:bg-primary/10 hover:text-primary transition-colors text-left"
            @click="navigateFromSearch(item.to)"
          >
            <Icon :name="item.icon" class="w-4 h-4" />
            <span>{{ item.label }}</span>
          </button>
        </div>
      </div>
    </div>

    <UiAppToastContainer />
  </div>
</template>
