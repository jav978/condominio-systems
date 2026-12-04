<script setup lang="ts">
definePageMeta({ layout: 'admin', middleware: 'auth' });

const api = useApi();
const toast = useToastStore();
const uploadModalOpen = ref(false);
const uploading = ref(false);
const uploadForm = reactive({
  doc_kind: "SUPPLIER_INVOICE",
  filename: "",
  reference: "",
  amount: "",
  currency: "USD",
  notes: "",
});
const statusFilter = ref<'PENDING_REVIEW' | 'QUARANTINED' | 'APPROVED' | 'REJECTED'>('PENDING_REVIEW');
const docs = ref<any[]>([]);
const selected = ref<any | null>(null);
const rejectReason = ref('');
const loading = ref(false);
const actionLoading = ref(false);

async function load() {
  loading.value = true;
  try {
    const res = await api.request<{ data: any[] }>('/inbound-documents', {
      query: { status: statusFilter.value, '$sort[created_at]': -1 },
    });
    docs.value = res.data ?? [];
    selected.value = docs.value[0] ?? null;
  } finally {
    loading.value = false;
  }
}

async function approveSelected() {
  if (!selected.value) return;
  actionLoading.value = true;
  try {
    await api.request(`/inbound-documents/${selected.value.id}`, {
      method: 'PATCH',
      body: { action: 'approve' },
    });
    await load();
  } finally {
    actionLoading.value = false;
  }
}

async function rejectSelected() {
  if (!selected.value || !rejectReason.value.trim()) return;
  actionLoading.value = true;
  try {
    await api.request(`/inbound-documents/${selected.value.id}`, {
      method: 'PATCH',
      body: { action: 'reject', reject_reason: rejectReason.value.trim() },
    });
    rejectReason.value = '';
    await load();
  } finally {
    actionLoading.value = false;
  }
}

async function reprocessSelected() {
  if (!selected.value) return;
  actionLoading.value = true;
  try {
    await api.request(`/inbound-documents/${selected.value.id}`, {
      method: 'PATCH',
      body: { action: 'reprocess' },
    });
    await load();
  } finally {
    actionLoading.value = false;
  }
}

function onFileSelected(ev: Event) {
  const f = (ev.target as HTMLInputElement).files?.[0];
  if (!f) return;
  uploadForm.filename = f.name;
}

async function submitManualUpload() {
  uploading.value = true;
  try {
    await api.request("/inbound-documents", {
      method: "POST",
      body: {
        doc_kind: uploadForm.doc_kind,
        status: "PENDING_REVIEW",
        confidence: 1,
        parsed_data: {
          source: "MANUAL_UPLOAD",
          filename: uploadForm.filename || "carga-manual",
          reference: uploadForm.reference || null,
          amount: uploadForm.amount ? Number(uploadForm.amount) : null,
          currency: uploadForm.currency,
          notes: uploadForm.notes || null,
        },
      },
    });
    toast.success("Documento cargado", "Ingresó a Bandeja en estado Por revisar.");
    uploadModalOpen.value = false;
    uploadForm.filename = "";
    uploadForm.reference = "";
    uploadForm.amount = "";
    uploadForm.notes = "";
    statusFilter.value = "PENDING_REVIEW";
    await load();
  } catch (err: any) {
    toast.error("Error al subir documento", err?.data?.message || "Verifica los campos.");
  } finally {
    uploading.value = false;
  }
}

watch(statusFilter, load);
onMounted(load);
</script>

<template>
  <div class="space-y-4">
    <div class="flex flex-wrap items-center justify-between gap-3">
      <div>
        <h1 class="font-display text-2xl font-bold">Bandeja de Documentos Entrantes</h1>
        <p class="text-sm text-on-surface-variant">
          Facturas Excel y PDF recibidas por correo electrónico pendientes de revisión humana.
        </p>
      </div>
      <div class="flex flex-wrap items-center gap-2">
        <UiAppButton size="sm" @click="uploadModalOpen = true">
          <span class="inline-flex items-center gap-1.5">
            <Icon name="lucide:upload" class="w-4 h-4" />
            <span>Subir documento</span>
          </span>
        </UiAppButton>
        <div class="flex gap-1 bg-surface-low p-1 rounded border border-outline-variant">
        <button
          v-for="tab in [
            { id: 'PENDING_REVIEW', label: 'Por revisar' },
            { id: 'QUARANTINED', label: 'Cuarentena' },
            { id: 'APPROVED', label: 'Aprobados' },
            { id: 'REJECTED', label: 'Rechazados' },
          ]"
          :key="tab.id"
          class="px-3 py-1.5 rounded text-xs font-medium transition-colors"
          :class="statusFilter === tab.id ? 'bg-primary text-primary-on' : 'text-on-surface-variant hover:text-on-surface'"
          @click="statusFilter = tab.id as any"
        >
          {{ tab.label }}
        </button>
        </div>
      </div>
    </div>

    <div class="grid grid-cols-1 lg:grid-cols-12 gap-4">
      <!-- Lista izquierda (40%) -->
      <div class="lg:col-span-5 rounded-md bg-surface-lowest dark:bg-surface-container border border-outline-variant divide-y divide-outline-variant">
        <div v-if="loading" class="p-6 text-center text-sm text-on-surface-variant">Cargando bandeja…</div>
        <div v-else-if="!docs.length" class="p-6 text-center text-sm text-on-surface-variant">
          No hay documentos en este estado.
        </div>
        <button
          v-for="d in docs"
          :key="d.id"
          class="w-full text-left p-4 hover:bg-surface-low transition-colors flex items-start justify-between gap-3"
          :class="selected?.id === d.id && 'bg-primary/5 border-l-2 border-l-primary'"
          @click="selected = d"
        >
          <div class="min-w-0">
            <div class="text-sm font-semibold truncate">{{ d.doc_kind }}</div>
            <div class="text-xs text-on-surface-variant font-mono mt-0.5 truncate">{{ d.id }}</div>
            <div class="text-xs text-on-surface-variant mt-1">
              Confianza: <span class="font-mono font-medium">{{ Math.round(Number(d.confidence || 0) * 100) }}%</span>
            </div>
          </div>
          <UiAppStatusPill :status="d.status" />
        </button>
      </div>

      <!-- Panel de detalle derecha (60%) -->
      <div class="lg:col-span-7 rounded-md bg-surface-lowest dark:bg-surface-container border border-outline-variant p-5">
        <div v-if="!selected" class="py-12 text-center text-sm text-on-surface-variant">
          Selecciona un documento para inspeccionar los datos extraídos y aprobar o rechazar.
        </div>
        <div v-else class="space-y-4">
          <div class="flex items-center justify-between border-b border-outline-variant pb-3">
            <div>
              <h2 class="font-semibold text-base">{{ selected.doc_kind }}</h2>
              <p class="text-xs text-on-surface-variant font-mono">{{ selected.id }}</p>
            </div>
            <UiAppStatusPill :status="selected.status" />
          </div>

          <div>
            <h3 class="text-xs font-semibold uppercase text-on-surface-variant mb-2">Datos extraídos (Excel / PDF)</h3>
            <pre class="p-3 rounded bg-surface-low border border-outline-variant text-xs font-mono overflow-x-auto max-h-72">{{ JSON.stringify(selected.parsed_data, null, 2) }}</pre>
          </div>

          <div v-if="selected.parse_errors?.length" class="p-3 rounded bg-warning-container text-warning-on-container border border-warning/30 text-xs">
            <strong>Observaciones del parser:</strong> {{ selected.parse_errors.join(' · ') }}
          </div>

          <div v-if="['PENDING_REVIEW', 'PARSED', 'QUARANTINED'].includes(selected.status)" class="space-y-3 pt-2 border-t border-outline-variant">
            <div class="flex flex-wrap gap-2">
              <UiAppButton :loading="actionLoading" @click="approveSelected">
                <span class="inline-flex items-center gap-1.5"><Icon name="lucide:check" class="w-4 h-4" /><span>Aprobar documento</span></span>
              </UiAppButton>
              <UiAppButton variant="secondary" :loading="actionLoading" @click="reprocessSelected">
                ↻ Reprocesar
              </UiAppButton>
            </div>

            <div class="flex gap-2">
              <input
                v-model="rejectReason"
                type="text"
                placeholder="Motivo de rechazo (requerido para rechazar)…"
                class="flex-1 rounded border border-outline-variant bg-surface-low px-3 py-1.5 text-sm"
              />
              <UiAppButton variant="danger" size="sm" :loading="actionLoading" @click="rejectSelected">
                Rechazar
              </UiAppButton>
            </div>
          </div>
        </div>
      </div>
    </div>
    <!-- Modal de Carga Manual de Factura / Comprobante -->
    <div
      v-if="uploadModalOpen"
      class="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4"
      @click.self="uploadModalOpen = false"
    >
      <form
        class="w-full max-w-md rounded-xl bg-surface-lowest border border-outline-variant p-6 space-y-4 shadow-xl"
        @submit.prevent="submitManualUpload"
      >
        <div class="flex items-center justify-between border-b border-outline-variant pb-3">
          <h2 class="font-display text-base font-bold">Cargar Documento a Bandeja</h2>
          <button type="button" class="text-on-surface-variant hover:text-on-surface" @click="uploadModalOpen = false">
            <Icon name="lucide:x" class="w-4 h-4" />
          </button>
        </div>

        <div class="space-y-3">
          <div>
            <label class="block text-xs font-medium text-on-surface-variant mb-1">Tipo de documento</label>
            <select v-model="uploadForm.doc_kind" class="w-full rounded-lg border border-outline-variant bg-surface-low px-3 py-2 text-sm">
              <option value="SUPPLIER_INVOICE">Factura de proveedor (gasto)</option>
              <option value="PAYMENT_PROOF">Comprobante de pago (propietario)</option>
              <option value="BANK_STATEMENT">Estado de cuenta bancario</option>
            </select>
          </div>
          <div>
            <label class="block text-xs font-medium text-on-surface-variant mb-1">Archivo (Excel, CSV o PDF)</label>
            <input type="file" accept=".pdf,.xlsx,.xls,.csv,.jpg,.png" class="w-full text-xs" @change="onFileSelected" />
          </div>
          <div class="grid grid-cols-2 gap-3">
            <div>
              <label class="block text-xs font-medium text-on-surface-variant mb-1">Referencia / N° Factura</label>
              <input v-model="uploadForm.reference" placeholder="ej. FAC-00124" class="w-full rounded-lg border border-outline-variant bg-surface-low px-3 py-2 text-sm font-mono" />
            </div>
            <div>
              <label class="block text-xs font-medium text-on-surface-variant mb-1">Monto</label>
              <input v-model="uploadForm.amount" type="number" step="0.01" placeholder="0.00" class="w-full rounded-lg border border-outline-variant bg-surface-low px-3 py-2 text-sm font-mono" />
            </div>
          </div>
          <div>
            <label class="block text-xs font-medium text-on-surface-variant mb-1">Observaciones</label>
            <input v-model="uploadForm.notes" placeholder="Proveedor, apartamento o detalle..." class="w-full rounded-lg border border-outline-variant bg-surface-low px-3 py-2 text-sm" />
          </div>
        </div>

        <div class="flex justify-end gap-2 pt-2">
          <UiAppButton type="button" variant="secondary" @click="uploadModalOpen = false">Cancelar</UiAppButton>
          <UiAppButton type="submit" :loading="uploading">Cargar a Bandeja</UiAppButton>
        </div>
      </form>
    </div>
  </div>
</template>
