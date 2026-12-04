<script setup lang="ts">
definePageMeta({ middleware: 'auth' });

const auth = useAuthStore();
const api = useApi();
const { colorMode, toggleTheme } = useThemeToggle();

const announcements = ref<any[]>([]);
const charges = ref<any[]>([]);
const loading = ref(true);



async function handleLogout() {
  await auth.logout();
  await navigateTo('/login');
}

onMounted(async () => {
  loading.value = true;
  try {
    const [annRes, chRes] = await Promise.allSettled([
      api.request<{ data: any[] }>('/announcements', { query: { '$sort[created_at]': -1 } }),
      api.request<{ data: any[] }>('/charges', { query: { '$sort[due_date]': -1 } }),
    ]);
    if (annRes.status === 'fulfilled') announcements.value = annRes.value.data ?? [];
    if (chRes.status === 'fulfilled') charges.value = chRes.value.data ?? [];
  } finally {
    loading.value = false;
  }
});
</script>

<template>
  <div class="min-h-screen bg-surface text-on-surface">
    <header class="h-16 bg-surface-lowest dark:bg-surface-low border-b border-outline-variant px-6 flex items-center justify-between">
      <div>
        <div class="font-display font-bold text-primary">Portal del Residente</div>
        <div class="text-xs text-on-surface-variant">
          {{ auth.activeCondominium?.condominium_name || 'Torre Negrín' }} · {{ auth.fullName }}
        </div>
      </div>
      <div class="flex items-center gap-2">
        <UiAppButton variant="secondary" size="sm" @click="toggleTheme">
          <span class="inline-flex items-center gap-1.5"><Icon :name="colorMode.value === 'dark' ? 'lucide:sun' : 'lucide:moon'" class="w-4 h-4" /><span>{{ colorMode.value === 'dark' ? 'Claro' : 'Oscuro' }}</span></span>
        </UiAppButton>
        <UiAppButton variant="ghost" size="sm" @click="handleLogout">Salir</UiAppButton>
      </div>
    </header>

    <main class="max-w-5xl mx-auto p-6 space-y-6">
      <section class="rounded-md bg-surface-lowest dark:bg-surface-container border border-outline-variant p-5">
        <h1 class="font-display text-xl font-bold">Mis Cuotas y Recibos</h1>
        <p class="text-xs text-on-surface-variant mt-1">
          Vista exclusiva para propietarios y residentes (sin acceso al panel administrativo).
        </p>

        <div class="mt-4 overflow-x-auto">
          <table class="w-full text-sm">
            <thead class="bg-surface-low text-on-surface-variant text-xs uppercase">
              <tr>
                <th class="text-left px-4 py-2.5">Recibo</th>
                <th class="text-left px-4 py-2.5">Concepto</th>
                <th class="text-left px-4 py-2.5">Vencimiento</th>
                <th class="text-left px-4 py-2.5">Estado</th>
                <th class="text-right px-4 py-2.5">Saldo</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-outline-variant">
              <tr v-if="loading">
                <td colspan="5" class="px-4 py-6 text-center text-on-surface-variant">Cargando recibos…</td>
              </tr>
              <tr v-else-if="!charges.length">
                <td colspan="5" class="px-4 py-6 text-center text-on-surface-variant">
                  No tienes recibos pendientes por ahora.
                </td>
              </tr>
              <tr v-for="c in charges" :key="c.id">
                <td class="px-4 py-2.5 font-mono text-xs">{{ c.number }}</td>
                <td class="px-4 py-2.5">{{ c.description }}</td>
                <td class="px-4 py-2.5 text-xs">{{ String(c.due_date).slice(0, 10) }}</td>
                <td class="px-4 py-2.5"><UiAppStatusPill :status="c.status" /></td>
                <td class="px-4 py-2.5 text-right tabular-money font-semibold">US$ {{ c.balance }}</td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>

      <section class="rounded-md bg-surface-lowest dark:bg-surface-container border border-outline-variant p-5 space-y-3">
        <h2 class="font-display text-lg font-bold">Avisos del Condominio</h2>
        <div v-if="!announcements.length" class="text-sm text-on-surface-variant">
          No hay avisos publicados recientemente.
        </div>
        <article
          v-for="a in announcements"
          :key="a.id"
          class="p-4 rounded bg-surface-low border border-outline-variant"
        >
          <h3 class="font-semibold text-sm">{{ a.title }}</h3>
          <p class="text-xs text-on-surface-variant mt-1 whitespace-pre-line">{{ a.body }}</p>
        </article>
      </section>
    </main>
    <UiAppToastContainer />
  </div>
</template>
