<script setup lang="ts">
definePageMeta({ layout: 'admin', middleware: 'auth' });

const api = useApi();
const reports = ref<any[]>([]);
const requesting = ref(false);

const catalog = [
  { type: 'ACCOUNT_STATEMENT', title: 'Estado de Cuenta por Unidad', desc: 'Saldos vigentes, alícuotas y vencimiento más antiguo.' },
  { type: 'EXPENSE_LIST', title: 'Relación de Gastos', desc: 'Detalle de facturas de proveedores y gastos aprobados/facturados.' },
  { type: 'DELINQUENCY', title: 'Morosidad y Antigüedad', desc: 'Tramos 1–30, 31–60, 61–90 y > 90 días por unidad.' },
];

async function load() {
  const res = await api.request<{ data: any[] }>('/reports', {
    query: { '$sort[created_at]': -1 },
  });
  reports.value = res.data ?? [];
}

async function requestReport(type: string, format: 'PDF' | 'XLSX') {
  requesting.value = true;
  try {
    await api.request('/reports', {
      method: 'POST',
      body: { type, format, filters: {} },
    });
    await load();
  } finally {
    requesting.value = false;
  }
}

async function downloadReport(fileId: string) {
  const res = await api.request<{ downloadUrl: string }>(`/files/${fileId}`);
  if (res.downloadUrl && import.meta.client) {
    window.open(res.downloadUrl, '_blank', 'noopener,noreferrer');
  }
}

onMounted(load);
</script>

<template>
  <div class="space-y-5">
    <div class="flex items-center justify-between">
      <div>
        <h1 class="font-display text-2xl font-bold">Reportes PDF y Excel</h1>
        <p class="text-sm text-on-surface-variant">Generación asíncrona con membrete institucional en PDF y libros .xlsx.</p>
      </div>
      <UiAppButton variant="secondary" size="sm" @click="load">Actualizar estado</UiAppButton>
    </div>

    <div class="grid grid-cols-1 md:grid-cols-3 gap-4">
      <div
        v-for="item in catalog"
        :key="item.type"
        class="rounded-md bg-surface-lowest dark:bg-surface-container border border-outline-variant p-5 flex flex-col justify-between gap-4"
      >
        <div>
          <h2 class="font-semibold text-base">{{ item.title }}</h2>
          <p class="text-xs text-on-surface-variant mt-1">{{ item.desc }}</p>
        </div>
        <div class="flex gap-2">
          <UiAppButton size="sm" :loading="requesting" @click="requestReport(item.type, 'PDF')">
            Exportar PDF
          </UiAppButton>
          <UiAppButton variant="secondary" size="sm" :loading="requesting" @click="requestReport(item.type, 'XLSX')">
            Exportar Excel
          </UiAppButton>
        </div>
      </div>
    </div>

    <div class="rounded-md bg-surface-lowest dark:bg-surface-container border border-outline-variant overflow-x-auto">
      <table class="w-full text-sm">
        <thead class="bg-surface-low text-on-surface-variant text-xs uppercase">
          <tr>
            <th class="text-left px-4 py-3">Tipo</th>
            <th class="text-left px-4 py-3">Formato</th>
            <th class="text-left px-4 py-3">Estado</th>
            <th class="text-left px-4 py-3">Fecha</th>
            <th class="text-right px-4 py-3">Descarga</th>
          </tr>
        </thead>
        <tbody class="divide-y divide-outline-variant">
          <tr v-if="!reports.length">
            <td colspan="5" class="px-4 py-6 text-center text-on-surface-variant">Aún no se han generado reportes.</td>
          </tr>
          <tr v-for="r in reports" :key="r.id">
            <td class="px-4 py-3 font-medium">{{ r.type }}</td>
            <td class="px-4 py-3 font-mono text-xs">{{ r.format }}</td>
            <td class="px-4 py-3"><UiAppStatusPill :status="r.status" /></td>
            <td class="px-4 py-3 text-xs">{{ String(r.created_at).slice(0, 19).replace('T', ' ') }}</td>
            <td class="px-4 py-3 text-right">
              <UiAppButton v-if="r.status === 'READY' && r.file_id" size="sm" variant="secondary" @click="downloadReport(r.file_id)">
                ↓ Descargar
              </UiAppButton>
            </td>
          </tr>
        </tbody>
      </table>
    </div>
  </div>
</template>
