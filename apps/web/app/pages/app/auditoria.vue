<script setup lang="ts">
definePageMeta({ layout: 'admin', middleware: 'auth' });

const api = useApi();
const logs = ref<any[]>([]);
const loading = ref(true);
const search = ref('');
const actionFilter = ref('ALL');
const selectedLog = ref<any | null>(null);

const actionsList = computed(() => {
  const set = new Set(logs.value.map((l) => l.action).filter(Boolean));
  return ['ALL', ...Array.from(set).sort()];
});

const filteredLogs = computed(() => {
  const q = search.value.trim().toLowerCase();
  return logs.value.filter((l) => {
    if (actionFilter.value !== 'ALL' && l.action !== actionFilter.value) return false;
    if (!q) return true;
    return (
      String(l.action || '').toLowerCase().includes(q) ||
      String(l.entity || '').toLowerCase().includes(q) ||
      String(l.ip || '').toLowerCase().includes(q) ||
      JSON.stringify(l.after || '').toLowerCase().includes(q)
    );
  });
});

async function load() {
  loading.value = true;
  try {
    const res = await api.request<{ data: any[] }>('/audit-logs', {
      query: { '$sort[created_at]': -1, '$limit': 100 },
    });
    logs.value = res.data ?? [];
  } finally {
    loading.value = false;
  }
}

onMounted(load);
</script>

<template>
  <div class="space-y-5">
    <div class="flex flex-wrap items-center justify-between gap-3">
      <div>
        <h1 class="font-display text-2xl font-bold text-on-surface">Auditoría Inmutable</h1>
        <p class="text-sm text-on-surface-variant">
          Registro histórico de solo lectura de todas las operaciones del sistema. Ningún usuario puede modificar ni eliminar entradas.
        </p>
      </div>
      <UiAppButton variant="secondary" size="sm" @click="load">
        <span class="inline-flex items-center gap-1.5">
          <Icon name="lucide:refresh-cw" class="w-3.5 h-3.5" />
          <span>Actualizar</span>
        </span>
      </UiAppButton>
    </div>

    <!-- Banner de inmutabilidad -->
    <div class="rounded-xl bg-primary/5 border border-primary/20 p-4 flex items-start gap-3">
      <div class="h-9 w-9 rounded-full bg-primary/15 text-primary flex items-center justify-center shrink-0">
        <Icon name="lucide:lock" class="w-4 h-4" />
      </div>
      <div class="text-xs text-on-surface-variant space-y-0.5">
        <div class="font-semibold text-on-surface">Bitácora protegida contra manipulación (Solo Lectura)</div>
        <div>
          Cada inserción, edición, anulación, verificación de pago o inicio de sesión queda registrado con fecha/hora del servidor, dirección IP y valores Antes/Después. La API rechaza cualquier intento de edición o borrado (<span class="font-mono">405 Method Not Allowed</span>).
        </div>
      </div>
    </div>

    <!-- Filtros -->
    <div class="flex flex-wrap items-center gap-3">
      <input
        v-model="search"
        placeholder="Buscar por acción, entidad, IP o detalle..."
        class="rounded-lg border border-outline-variant bg-surface-low px-3 py-2 text-xs w-72 text-on-surface"
      />
      <select
        v-model="actionFilter"
        class="rounded-lg border border-outline-variant bg-surface-low px-3 py-2 text-xs text-on-surface"
      >
        <option v-for="a in actionsList" :key="a" :value="a">
          {{ a === 'ALL' ? 'Todas las acciones' : a }}
        </option>
      </select>
      <span class="text-xs text-on-surface-variant ml-auto font-mono">
        {{ filteredLogs.length }} registros
      </span>
    </div>

    <!-- Tabla de auditoría -->
    <div class="rounded-xl bg-surface-lowest border border-outline-variant overflow-x-auto">
      <table class="w-full text-sm">
        <thead class="bg-surface-low text-on-surface-variant text-xs uppercase">
          <tr>
            <th class="text-left px-4 py-3">Fecha y Hora</th>
            <th class="text-left px-4 py-3">Acción</th>
            <th class="text-left px-4 py-3">Módulo / Entidad</th>
            <th class="text-left px-4 py-3">IP Origen</th>
            <th class="text-right px-4 py-3">Inspección</th>
          </tr>
        </thead>
        <tbody class="divide-y divide-outline-variant">
          <tr v-if="loading">
            <td colspan="5" class="px-4 py-8 text-center text-xs text-on-surface-variant">Cargando bitácora…</td>
          </tr>
          <tr v-else-if="!filteredLogs.length">
            <td colspan="5" class="px-4 py-8 text-center text-xs text-on-surface-variant">
              No hay eventos registrados con ese filtro.
            </td>
          </tr>
          <tr v-for="l in filteredLogs" :key="l.id" class="hover:bg-surface-low/60">
            <td class="px-4 py-3 font-mono text-xs whitespace-nowrap">
              {{ new Date(l.created_at).toLocaleString('es-VE') }}
            </td>
            <td class="px-4 py-3">
              <span
                class="inline-block px-2 py-0.5 rounded-full text-[11px] font-mono font-semibold"
                :class="
                  String(l.action).includes('FAILED') || String(l.action).includes('REMOVE')
                    ? 'bg-danger-container text-danger-on-container'
                    : String(l.action).includes('CREATE') || String(l.action).includes('LOGIN')
                      ? 'bg-primary/10 text-primary'
                      : 'bg-surface-container text-on-surface'
                "
              >
                {{ l.action }}
              </span>
            </td>
            <td class="px-4 py-3 font-mono text-xs">{{ l.entity || '—' }}</td>
            <td class="px-4 py-3 font-mono text-xs text-on-surface-variant">{{ l.ip || '—' }}</td>
            <td class="px-4 py-3 text-right">
              <UiAppButton size="sm" variant="ghost" @click="selectedLog = l">
                <span class="inline-flex items-center gap-1 text-xs">
                  <Icon name="lucide:eye" class="w-3.5 h-3.5" />
                  <span>Ver detalle</span>
                </span>
              </UiAppButton>
            </td>
          </tr>
        </tbody>
      </table>
    </div>

    <!-- Modal de inspección Antes vs. Después (Solo lectura) -->
    <div
      v-if="selectedLog"
      class="fixed inset-0 !mt-0 z-50 bg-black/50 flex items-center justify-center p-4"
      @click.self="selectedLog = null"
    >
      <div class="w-full max-w-2xl rounded-xl bg-surface-lowest border border-outline-variant p-6 space-y-4 shadow-xl">
        <div class="flex items-start justify-between border-b border-outline-variant pb-3">
          <div>
            <div class="text-xs font-mono text-primary font-semibold">{{ selectedLog.action }} · {{ selectedLog.entity }}</div>
            <div class="text-xs text-on-surface-variant mt-0.5">
              {{ new Date(selectedLog.created_at).toLocaleString('es-VE') }} · IP {{ selectedLog.ip || '—' }}
            </div>
          </div>
          <button type="button" class="text-on-surface-variant hover:text-on-surface" @click="selectedLog = null">
            <Icon name="lucide:x" class="w-4 h-4" />
          </button>
        </div>

        <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <div class="text-xs font-semibold uppercase text-on-surface-variant mb-1.5">Antes (Before)</div>
            <pre class="p-3 rounded-lg bg-surface-low border border-outline-variant text-[11px] font-mono overflow-auto max-h-64">{{ JSON.stringify(selectedLog.before ?? null, null, 2) }}</pre>
          </div>
          <div>
            <div class="text-xs font-semibold uppercase text-on-surface-variant mb-1.5">Después (After)</div>
            <pre class="p-3 rounded-lg bg-surface-low border border-outline-variant text-[11px] font-mono overflow-auto max-h-64">{{ JSON.stringify(selectedLog.after ?? null, null, 2) }}</pre>
          </div>
        </div>

        <div class="flex justify-end">
          <UiAppButton size="sm" variant="secondary" @click="selectedLog = null">Cerrar</UiAppButton>
        </div>
      </div>
    </div>
  </div>
</template>
