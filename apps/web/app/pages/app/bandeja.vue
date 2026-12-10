<script setup lang="ts">
definePageMeta({ layout: 'admin', middleware: 'auth' });

const api = useApi();
const auth = useAuthStore();
const toast = useToastStore();
const route = useRoute();

const canMutate = computed(() => ['SUPER_ADMIN', 'ADMIN'].includes(auth.activeRole));

const uploadModalOpen = ref(false);
const uploading = ref(false);
const uploadError = ref('');
const uploadForm = reactive({
  doc_kind: 'EXPENSE_INVOICE',
  filename: '',
  reference: '',
  amount: '',
  currency: 'USD',
  notes: '',
});

type InboxTab = 'PENDING_REVIEW' | 'QUARANTINED' | 'APPROVED' | 'REJECTED';
const VALID_TABS: InboxTab[] = ['PENDING_REVIEW', 'QUARANTINED', 'APPROVED', 'REJECTED'];

const initialTab = VALID_TABS.includes(route.query.tab as InboxTab)
  ? (route.query.tab as InboxTab)
  : 'PENDING_REVIEW';

const statusFilter = ref<InboxTab>(initialTab);
const docs = ref<any[]>([]);
const tabCounts = reactive<Record<InboxTab, number>>({
  PENDING_REVIEW: 0,
  QUARANTINED: 0,
  APPROVED: 0,
  REJECTED: 0,
});
const selected = ref<any | null>(null);
const rejectReason = ref('');
const loading = ref(false);
const actionLoading = ref(false);
const lastSynced = ref('');

const DOC_KIND_LABELS: Record<string, string> = {
  EXPENSE_INVOICE: 'Factura de gasto / proveedor',
  SUPPLIER_INVOICE: 'Factura de proveedor',
  PAYMENT_PROOF: 'Comprobante de pago (propietario)',
  UNITS: 'Plantilla de unidades (Excel)',
  PEOPLE: 'Directorio de personas (Excel)',
};

function formatDocKind(kind?: string) {
  if (!kind) return 'Documento';
  return DOC_KIND_LABELS[kind] ?? kind;
}

function getParsedSummary(d: any) {
  const p = typeof d?.parsed_data === 'string' ? JSON.parse(d.parsed_data) : (d?.parsed_data ?? {});
  return (
    p.supplierName ||
    p.description ||
    p.reference ||
    p.invoiceNumber ||
    p.filename ||
    p.note ||
    `ID ${String(d?.id || '').slice(0, 8)}`
  );
}

async function refreshTabCounts() {
  const results = await Promise.all(
    VALID_TABS.map((st) =>
      api
        .request<{ total?: number; data?: any[] }>('/inbound-documents', {
          query: { status: st, $limit: 1 },
        })
        .catch(() => ({ total: 0, data: [] })),
    ),
  );
  VALID_TABS.forEach((st, idx) => {
    tabCounts[st] = results[idx]?.total ?? results[idx]?.data?.length ?? 0;
  });
}

async function load(silent = false) {
  if (!silent) loading.value = true;
  try {
    const [res] = await Promise.all([
      api.request<{ data: any[] }>('/inbound-documents', {
        query: { status: statusFilter.value, '$sort[created_at]': -1 },
      }),
      refreshTabCounts(),
    ]);
    const prevId = selected.value?.id;
    docs.value = res.data ?? [];
    selected.value = docs.value.find((item) => item.id === prevId) ?? docs.value[0] ?? null;
    lastSynced.value = new Date().toLocaleTimeString('es-VE', {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });
  } catch (err: any) {
    if (!silent) {
      toast.error('No se pudo cargar la Bandeja', err?.data?.message || 'Verifica la conexión con la API.');
    }
  } finally {
    if (!silent) loading.value = false;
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
    toast.success('Documento aprobado', 'Registrado en auditoría y movido a Aprobados.');
    await Promise.all([load(), auth.syncNotifications()]);
  } catch (err: any) {
    toast.error('No se pudo aprobar', err?.data?.message || 'Verifica el estado del documento.');
  } finally {
    actionLoading.value = false;
  }
}

async function rejectSelected() {
  if (!selected.value) return;
  if (!rejectReason.value.trim()) {
    toast.warning('Motivo requerido', 'Escribe el motivo de rechazo antes de continuar.');
    return;
  }
  actionLoading.value = true;
  try {
    await api.request(`/inbound-documents/${selected.value.id}`, {
      method: 'PATCH',
      body: { action: 'reject', reject_reason: rejectReason.value.trim() },
    });
    rejectReason.value = '';
    toast.info('Documento rechazado', 'Se registró el motivo en la bitácora.');
    await Promise.all([load(), auth.syncNotifications()]);
  } catch (err: any) {
    toast.error('No se pudo rechazar', err?.data?.message || 'Intenta nuevamente.');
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
    toast.success('Reprocesamiento solicitado', 'El documento fue enviado a revisión.');
    await Promise.all([load(), auth.syncNotifications()]);
  } catch (err: any) {
    toast.error('Error al reprocesar', err?.data?.message || 'Intenta nuevamente.');
  } finally {
    actionLoading.value = false;
  }
}

function onFileSelected(ev: Event) {
  const f = (ev.target as HTMLInputElement).files?.[0];
  if (!f) return;
  uploadForm.filename = f.name;
  uploadError.value = '';
}

async function submitManualUpload() {
  uploadError.value = '';
  if (!uploadForm.reference.trim() && !uploadForm.filename.trim() && !uploadForm.notes.trim()) {
    uploadError.value = 'Indica al menos una referencia, archivo u observación.';
    return;
  }
  if (uploadForm.amount && (Number.isNaN(Number(uploadForm.amount)) || Number(uploadForm.amount) <= 0)) {
    uploadError.value = 'El monto debe ser mayor a 0.';
    return;
  }

  uploading.value = true;
  try {
    await api.request('/inbound-documents', {
      method: 'POST',
      body: {
        doc_kind: uploadForm.doc_kind,
        status: 'PENDING_REVIEW',
        confidence: 1,
        parsed_data: {
          source: 'MANUAL_UPLOAD',
          filename: uploadForm.filename || 'carga-manual.pdf',
          reference: uploadForm.reference.trim() || null,
          amount: uploadForm.amount ? Number(uploadForm.amount).toFixed(2) : null,
          currency: uploadForm.currency,
          notes: uploadForm.notes.trim() || null,
          uploadedAt: new Date().toISOString(),
        },
      },
    });
    toast.success('Documento cargado', 'Ingresó a Bandeja en estado Por revisar.');
    uploadModalOpen.value = false;
    uploadForm.filename = '';
    uploadForm.reference = '';
    uploadForm.amount = '';
    uploadForm.notes = '';
    statusFilter.value = 'PENDING_REVIEW';
    await Promise.all([load(), auth.syncNotifications()]);
  } catch (err: any) {
    uploadError.value = err?.data?.message || 'No se pudo cargar el documento.';
    toast.error('Error al subir documento', uploadError.value);
  } finally {
    uploading.value = false;
  }
}

watch(
  () => route.query.tab,
  (nextTab) => {
    if (VALID_TABS.includes(nextTab as InboxTab) && nextTab !== statusFilter.value) {
      statusFilter.value = nextTab as InboxTab;
    }
  },
);
watch(statusFilter, () => load(false));

let pollTimer: ReturnType<typeof setInterval> | null = null;
onMounted(() => {
  load(false);
  pollTimer = setInterval(() => load(true), 15000);
});
onBeforeUnmount(() => {
  if (pollTimer) clearInterval(pollTimer);
});
</script>

<template>
  <div class="space-y-4">
    <div class="flex flex-wrap items-center justify-between gap-3">
      <div>
        <div class="flex items-center gap-2">
          <h1 class="font-display text-2xl font-bold">Bandeja de Documentos Entrantes</h1>
          <span
            class="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[11px] font-medium bg-primary/10 text-primary border border-primary/20"
          >
            <span class="h-1.5 w-1.5 rounded-full bg-primary animate-pulse" />
            <span>En vivo {{ lastSynced ? `· ${lastSynced}` : '' }}</span>
          </span>
        </div>
        <p class="text-sm text-on-surface-variant">
          Facturas Excel y comprobantes PDF recibidos por correo o carga manual pendientes de validación.
        </p>
      </div>

      <div class="flex flex-wrap items-center gap-2">
        <button
          type="button"
          class="p-2 rounded-lg border border-outline-variant bg-surface-lowest text-on-surface-variant hover:text-primary transition-colors"
          title="Sincronizar Bandeja ahora"
          @click="load(false); auth.syncNotifications()"
        >
          <Icon name="lucide:refresh-cw" class="w-4 h-4" :class="loading && 'animate-spin'" />
        </button>

        <UiAppButton v-if="canMutate" size="sm" @click="uploadModalOpen = true; uploadError = ''">
          <span class="inline-flex items-center gap-1.5">
            <Icon name="lucide:upload" class="w-4 h-4" />
            <span>Subir documento</span>
          </span>
        </UiAppButton>

        <div class="flex flex-wrap gap-1 bg-surface-low p-1 rounded border border-outline-variant">
          <button
            v-for="tab in [
              { id: 'PENDING_REVIEW', label: 'Por revisar' },
              { id: 'QUARANTINED', label: 'Cuarentena' },
              { id: 'APPROVED', label: 'Aprobados' },
              { id: 'REJECTED', label: 'Rechazados' },
            ]"
            :key="tab.id"
            type="button"
            class="px-2.5 py-1.5 rounded text-xs font-medium transition-colors inline-flex items-center gap-1.5"
            :class="
              statusFilter === tab.id
                ? 'bg-primary text-primary-on'
                : 'text-on-surface-variant hover:text-on-surface'
            "
            @click="statusFilter = tab.id as InboxTab"
          >
            <span>{{ tab.label }}</span>
            <span
              class="px-1.5 py-0.2 rounded-full text-[10px] font-mono"
              :class="
                statusFilter === tab.id
                  ? 'bg-white/20 text-white'
                  : 'bg-surface-lowest border border-outline-variant text-on-surface-variant'
              "
            >
              {{ tabCounts[tab.id as InboxTab] }}
            </span>
          </button>
        </div>
      </div>
    </div>

    <div class="grid grid-cols-1 lg:grid-cols-12 gap-4">
      <!-- Lista izquierda (40%) -->
      <div class="lg:col-span-5 rounded-md bg-surface-lowest dark:bg-surface-container border border-outline-variant divide-y divide-outline-variant">
        <div v-if="loading" class="p-6 text-center text-sm text-on-surface-variant">Cargando bandeja…</div>
        <div v-else-if="!docs.length" class="p-6 text-center text-sm text-on-surface-variant">
          No hay documentos en estado <strong>{{ statusFilter }}</strong> para este condominio.
        </div>
        <button
          v-for="d in docs"
          :key="d.id"
          type="button"
          class="w-full text-left p-4 hover:bg-surface-low transition-colors flex items-start justify-between gap-3"
          :class="selected?.id === d.id && 'bg-primary/5 border-l-2 border-l-primary'"
          @click="selected = d"
        >
          <div class="min-w-0">
            <div class="text-sm font-semibold truncate">{{ formatDocKind(d.doc_kind) }}</div>
            <div class="text-xs text-on-surface truncate mt-0.5">{{ getParsedSummary(d) }}</div>
            <div class="text-[11px] text-on-surface-variant mt-1 flex items-center gap-2">
              <span>Confianza: <strong class="font-mono">{{ Math.round(Number(d.confidence || 0) * 100) }}%</strong></span>
              <span>·</span>
              <span class="font-mono">{{ String(d.id).slice(0, 8) }}</span>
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
              <h2 class="font-semibold text-base">{{ formatDocKind(selected.doc_kind) }}</h2>
              <p class="text-xs text-on-surface-variant font-mono">{{ selected.id }}</p>
            </div>
            <UiAppStatusPill :status="selected.status" />
          </div>

          <div>
            <h3 class="text-xs font-semibold uppercase text-on-surface-variant mb-2">Datos extraídos (Excel / PDF)</h3>
            <pre class="p-3 rounded bg-surface-low border border-outline-variant text-xs font-mono overflow-x-auto max-h-72">{{ JSON.stringify(selected.parsed_data, null, 2) }}</pre>
          </div>

          <div v-if="selected.reject_reason" class="p-3 rounded bg-danger-container text-danger-on-container border border-danger/30 text-xs">
            <strong>Motivo de rechazo:</strong> {{ selected.reject_reason }}
          </div>

          <div v-if="selected.parse_errors?.length" class="p-3 rounded bg-warning-container text-warning-on-container border border-warning/30 text-xs">
            <strong>Observaciones del parser:</strong> {{ selected.parse_errors.join(' · ') }}
          </div>

          <div
            v-if="canMutate && ['PENDING_REVIEW', 'PARSED', 'QUARANTINED'].includes(selected.status)"
            class="space-y-3 pt-2 border-t border-outline-variant"
          >
            <div class="flex flex-wrap gap-2">
              <UiAppButton :loading="actionLoading" @click="approveSelected">
                <span class="inline-flex items-center gap-1.5">
                  <Icon name="lucide:check" class="w-4 h-4" />
                  <span>Aprobar documento</span>
                </span>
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
                @keydown.enter.prevent="rejectSelected"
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
      class="fixed inset-0 !mt-0 z-50 bg-black/50 flex items-center justify-center p-4"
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

        <div
          v-if="uploadError"
          class="p-2.5 rounded bg-danger-container text-danger-on-container border border-danger/30 text-xs font-medium"
        >
          {{ uploadError }}
        </div>

        <div class="space-y-3">
          <div>
            <label class="block text-xs font-medium text-on-surface-variant mb-1">Tipo de documento</label>
            <select v-model="uploadForm.doc_kind" class="w-full rounded-lg border border-outline-variant bg-surface-low px-3 py-2 text-sm">
              <option value="EXPENSE_INVOICE">Factura de proveedor (gasto)</option>
              <option value="PAYMENT_PROOF">Comprobante de pago (propietario)</option>
              <option value="UNITS">Plantilla de unidades (Excel)</option>
              <option value="PEOPLE">Directorio de personas (Excel)</option>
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
              <label class="block text-xs font-medium text-on-surface-variant mb-1">Monto (USD)</label>
              <input v-model="uploadForm.amount" type="number" min="0.01" step="0.01" placeholder="0.00" class="w-full rounded-lg border border-outline-variant bg-surface-low px-3 py-2 text-sm font-mono" />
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
