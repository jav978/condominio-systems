<script setup lang="ts">
definePageMeta({ layout: 'admin', middleware: 'auth' });

const api = useApi();
const auth = useAuthStore();
const toast = useToastStore();
const { downloadDelinquencyPdf } = useDelinquencyPdf();
const exportingPdf = ref(false);

const activeTab = ref<'aging' | 'history' | 'emails'>('aging');
const loading = ref(false);
const savingAction = ref(false);

const bcvRate = ref<number>(0);
const kpis = ref<any>({
  totalUnits: 0,
  delinquentUnitsCount: 0,
  delinquencyRatePct: 0,
  totalReceivableUsd: '0.00',
  totalReceivableVes: '0.00',
  totalOverdueUsd: '0.00',
  totalOverdueVes: '0.00',
  bucketCounts: { CURRENT: 0, '1_30': 0, '31_60': 0, '61_90': 0, '90_PLUS': 0 },
});
const rows = ref<any[]>([]);
const historicalSeries = ref<any[]>([]);
const dispatches = ref<any[]>([]);

const bucketFilter = ref<string>('ALL');
const onlyDelinquent = ref(false);
const search = ref('');

// Drawer de detalle histórico por apartamento
const detailOpen = ref(false);
useEscapeKey(() => { detailOpen.value = false; }, detailOpen);
const detailLoading = ref(false);
const detail = ref<any | null>(null);
const receiptUnitId = ref<string | null>(null);

const newEvent = reactive({
  event_type: 'PAYMENT_PROMISE',
  promise_date: new Date(Date.now() + 7 * 86400_000).toISOString().slice(0, 10),
  notes: '',
});

const isAdmin = computed(() => ['SUPER_ADMIN', 'ADMIN'].includes(auth.activeRole));

const filteredRows = computed(() => {
  const q = search.value.trim().toLowerCase();
  return rows.value.filter((r) => {
    if (bucketFilter.value !== 'ALL' && r.agingBucket !== bucketFilter.value) return false;
    if (onlyDelinquent.value && Number(r.overdueUsd) <= 0) return false;
    if (!q) return true;
    return (
      String(r.unitCode).toLowerCase().includes(q) ||
      String(r.ownerName).toLowerCase().includes(q) ||
      String(r.ownerDoc).toLowerCase().includes(q)
    );
  });
});

function bucketLabel(bucket: string) {
  switch (bucket) {
    case 'CURRENT':
      return 'Al día';
    case '1_30':
      return '1–30 días';
    case '31_60':
      return '31–60 días';
    case '61_90':
      return '61–90 días';
    case '90_PLUS':
      return '+90 días';
    default:
      return bucket;
  }
}

function bucketClass(bucket: string) {
  switch (bucket) {
    case 'CURRENT':
      return 'bg-success-container text-success-on-container';
    case '1_30':
      return 'bg-warning-container text-warning-on-container';
    case '31_60':
      return 'bg-orange-100 text-orange-800 dark:bg-orange-950/60 dark:text-orange-200';
    case '61_90':
    case '90_PLUS':
      return 'bg-danger-container text-danger-on-container';
    default:
      return 'bg-surface-low text-on-surface-variant';
  }
}

function eventLabel(type: string) {
  const map: Record<string, string> = {
    ENTERED_DELINQUENCY: 'Ingreso a mora',
    REMINDER_SENT: 'Aviso enviado',
    PAYMENT_PROMISE: 'Promesa de pago',
    PARTIAL_PAYMENT: 'Abono parcial',
    REGULARIZED: 'Regularizado',
    NOTE: 'Nota de gestión',
  };
  return map[type] ?? type;
}

async function loadDelinquency() {
  loading.value = true;
  try {
    const res = await api.request<any>('/delinquency');
    bcvRate.value = Number(res.bcvRate || 0);
    kpis.value = res.kpis ?? kpis.value;
    rows.value = res.data ?? [];
    historicalSeries.value = res.historicalSeries ?? [];
  } catch (err: any) {
    toast.error('Error cargando morosidad', err?.data?.message || 'No se pudo consultar la cartera.');
  } finally {
    loading.value = false;
  }
}

async function loadEmails() {
  loading.value = true;
  try {
    const res = await api.request<{ data: any[] }>('/email-dispatches', { query: { $limit: 100 } });
    dispatches.value = res.data ?? [];
  } catch (err: any) {
    toast.error('Error cargando correos', err?.data?.message || 'No se pudo consultar el historial.');
  } finally {
    loading.value = false;
  }
}

function exportDelinquencyExcel() {
  if (!import.meta.client) return;
  const today = new Date().toISOString().slice(0, 10);
  const condoName = auth.activeCondominium?.condominium_name || 'Condominio';
  const list = filteredRows.value;
  const firstDataRow = 6;
  const lastDataRow = Math.max(firstDataRow, firstDataRow + list.length - 1);

  const rows: any[] = [
    [{ v: `${condoName} — REPORTE DE MOROSIDAD Y CUENTAS POR COBRAR`, s: 'title', colSpan: 9 }],
    [{ v: `Emitido: ${today} · Unidades listadas: ${list.length} · Índice de mora: ${kpis.value.delinquencyRatePct}%`, s: 'subtitle', colSpan: 9 }],
    [
      { v: 'TASA BCV (Bs./US$)', s: 'metaLabel', colSpan: 2 },
      { v: Number(bcvRate.value || 0), s: 'metaRate' }, // C3 usada en fórmula Bs.
      { v: 'UNIDADES EN MORA', s: 'metaLabel', colSpan: 2 },
      { v: `${kpis.value.delinquentUnitsCount} / ${kpis.value.totalUnits}`, s: 'metaValue' },
      { v: 'REPORTE N°', s: 'metaLabel', colSpan: 2 },
      { v: `MOR-${today.slice(0, 4)}-${today.slice(5, 7)}${today.slice(8, 10)}`, s: 'metaValue' },
    ],
    [],
    [
      { v: 'UNIDAD', s: 'headerCenter' },
      { v: 'PROPIETARIO / RAZÓN SOCIAL', s: 'header' },
      { v: 'C.I. / R.I.F.', s: 'headerCenter' },
      { v: 'CORREO', s: 'header' },
      { v: 'ESTADO', s: 'headerCenter' },
      { v: 'DÍAS MORA', s: 'headerRight' },
      { v: 'RECIBOS VENC.', s: 'headerRight' },
      { v: 'SALDO (US$)', s: 'headerRight' },
      { v: 'EQUIVALENTE (Bs. BCV)', s: 'headerRight' },
    ],
    ...list.map((r, idx) => {
      const rNum = firstDataRow + idx;
      const zebra = idx % 2 === 1;
      const isOk = r.agingBucket === 'CURRENT';
      return [
        { v: String(r.unitCode || ''), s: zebra ? 'centerZebra' : 'center' },
        { v: String(r.ownerName || ''), s: zebra ? 'cellZebra' : 'cell' },
        { v: String(r.ownerDoc || ''), s: zebra ? 'centerZebra' : 'center' },
        { v: String(r.ownerEmail || '—'), s: zebra ? 'cellZebra' : 'cell' },
        { v: bucketLabel(r.agingBucket), s: isOk ? 'statusGood' : 'statusBad' },
        { v: Number(r.daysOverdue || 0), s: zebra ? 'centerZebra' : 'center' },
        { v: Number(r.overdueChargesCount || 0), s: zebra ? 'centerZebra' : 'center' },
        { v: Number(r.totalDueUsd || 0), s: zebra ? 'moneyUsdZebra' : 'moneyUsd' },
        {
          v: Number(r.totalDueVes || 0),
          f: `ROUND(H${rNum}*$C$3,2)`,
          s: zebra ? 'moneyVesZebra' : 'moneyVes',
        },
      ];
    }),
    [
      { v: 'TOTAL CARTERA LISTADA (FÓRMULA AUTOMÁTICA)', s: 'totalNavyLabel', colSpan: 7 },
      {
        v: list.reduce((a, x) => a + Number(x.totalDueUsd || 0), 0),
        f: list.length ? `SUM(H${firstDataRow}:H${lastDataRow})` : undefined,
        s: 'totalNavyUsd',
      },
      {
        v: list.reduce((a, x) => a + Number(x.totalDueVes || 0), 0),
        f: list.length ? `SUM(I${firstDataRow}:I${lastDataRow})` : undefined,
        s: 'totalNavyVes',
      },
    ],
  ];

  downloadStyledXlsx({
    filename: `morosidad-${today}.xlsx`,
    sheetName: 'Cartera Morosidad',
    colWidths: [12, 30, 16, 26, 15, 13, 15, 18, 22],
    rows,
  });
  toast.success('Excel (.xlsx) con fórmulas exportado', `${list.length} unidades con fórmulas SUM y conversión BCV en vivo.`);
}

async function exportDelinquencyPdf() {
  if (!import.meta.client) return;
  exportingPdf.value = true;
  try {
    const slug = auth.activeCondominium?.condominium_slug;
    const condoName = auth.activeCondominium?.condominium_name || 'Condominio';
    const logoUrl = slug === 'residencias-aracay' ? '/logos/residencias-aracay.jpg' : null;
    await downloadDelinquencyPdf({
      condominiumName: condoName,
      logoUrl,
      bcvRate: bcvRate.value,
      kpis: kpis.value,
      rows: filteredRows.value,
      bucketLabel,
    });
    toast.success('PDF nativo descargado', `Reporte de morosidad tamaño Carta (${filteredRows.value.length} unidades).`);
  } catch (err: any) {
    toast.error('Error generando PDF', err?.message || 'No se pudo generar el reporte PDF.');
  } finally {
    exportingPdf.value = false;
  }
}

async function takeSnapshot() {
  savingAction.value = true;
  try {
    const res = await api.request<any>('/delinquency', {
      method: 'POST',
      body: { action: 'snapshot' },
    });
    toast.success(
      'Corte mensual guardado',
      `${res.unitsSnapshotted} unidades registradas a tasa BCV ${res.bcvRate} Bs./US$.`,
    );
    await loadDelinquency();
  } catch (err: any) {
    toast.error('Error guardando snapshot', err?.data?.message || 'Intenta nuevamente.');
  } finally {
    savingAction.value = false;
  }
}

async function notifyBulkDelinquent() {
  if (!confirm('¿Enviar aviso de morosidad por correo a todos los propietarios con cuotas vencidas?')) return;
  savingAction.value = true;
  try {
    const res = await api.request<any>('/delinquency', {
      method: 'POST',
      body: { action: 'notify', min_days_overdue: 1 },
    });
    toast.success(
      'Avisos de morosidad encolados',
      `Encolados: ${res.queuedCount} · Omitidos (sin correo): ${res.skippedCount}.`,
    );
    await loadDelinquency();
  } catch (err: any) {
    toast.error('Error enviando avisos', err?.data?.message || 'No se pudieron encolar los correos.');
  } finally {
    savingAction.value = false;
  }
}

async function notifyUnit(unitId: string, unitCode: string) {
  savingAction.value = true;
  try {
    const res = await api.request<any>('/delinquency', {
      method: 'POST',
      body: { action: 'notify', unit_id: unitId },
    });
    if (res.queuedCount > 0) {
      toast.success('Aviso encolado', `Se programó el correo de cobro para ${unitCode}.`);
      if (detailOpen.value && detail.value?.summary?.unitId === unitId) {
        await openUnitDetail(unitId);
      }
    } else {
      toast.warning('Sin correo registrado', `${unitCode} no tiene correo electrónico de propietario.`);
    }
  } catch (err: any) {
    toast.error('Error enviando aviso', err?.data?.message || 'No se pudo enviar.');
  } finally {
    savingAction.value = false;
  }
}

async function openUnitDetail(unitId: string) {
  detailOpen.value = true;
  detailLoading.value = true;
  try {
    detail.value = await api.request<any>(`/delinquency/${unitId}`);
  } catch (err: any) {
    toast.error('Error', err?.data?.message || 'No se pudo cargar el histórico de la unidad.');
    detailOpen.value = false;
  } finally {
    detailLoading.value = false;
  }
}

const eventValidation = useFormValidation(newEvent, {
  promise_date: (v, f) =>
    f.event_type === 'PAYMENT_PROMISE' && !String(v ?? '').trim()
      ? 'Indica la fecha de compromiso de pago.'
      : null,
  notes: validators.required('El detalle de la gestión'),
});

async function saveEvent() {
  if (!detail.value?.summary?.unitId) return;
  if (!eventValidation.validateAll()) return;
  savingAction.value = true;
  try {
    await api.request('/delinquency', {
      method: 'POST',
      body: {
        action: 'event',
        unit_id: detail.value.summary.unitId,
        person_id: detail.value.summary.ownerPersonId,
        event_type: newEvent.event_type,
        amount_usd: detail.value.summary.totalDueUsd,
        promise_date: newEvent.event_type === 'PAYMENT_PROMISE' ? newEvent.promise_date : null,
        notes: newEvent.notes,
      },
    });
    toast.success('Gestión registrada', 'El evento quedó guardado en el histórico de morosidad.');
    newEvent.notes = '';
    eventValidation.reset();
    await openUnitDetail(detail.value.summary.unitId);
  } catch (err: any) {
    toast.error('Error al registrar evento', err?.data?.message || 'Revisa los datos.');
  } finally {
    savingAction.value = false;
  }
}

watch(activeTab, (tab) => {
  if (tab === 'emails') loadEmails();
  else loadDelinquency();
});

onMounted(loadDelinquency);
</script>

<template>
  <div class="space-y-5">
    <!-- Encabezado y Acciones -->
    <div class="flex flex-wrap items-center justify-between gap-3">
      <div>
        <h1 class="font-display text-2xl font-bold">Morosidad y Cuentas por Cobrar</h1>
        <p class="text-sm text-on-surface-variant">
          Control dual en <span class="font-semibold">US$</span> y <span class="font-semibold">Bs. (Tasa Oficial BCV: {{ bcvRate.toFixed(4) }})</span> con histórico de cartera y avisos por correo.
        </p>
      </div>
      <div class="flex flex-wrap items-center gap-2">
        <UiAppButton variant="secondary" size="sm" data-tooltip="Descargar cartera de morosidad en formato Excel / CSV con tasa BCV" @click="exportDelinquencyExcel">
          <span class="inline-flex items-center gap-1.5"><Icon name="lucide:file-spreadsheet" class="w-4 h-4" /><span>Excel (.xlsx)</span></span>
        </UiAppButton>
        <UiAppButton variant="secondary" size="sm" data-tooltip="Generar reporte institucional de morosidad en PDF tamaño Carta con marca de agua" @click="exportDelinquencyPdf">
          <span class="inline-flex items-center gap-1.5"><Icon name="lucide:file-text" class="w-4 h-4" /><span>PDF</span></span>
        </UiAppButton>
        <UiAppButton
          v-if="isAdmin"
          variant="secondary"
          size="sm"
          :loading="savingAction"
          title="Congela el saldo moroso de hoy (en US$ y Bs. BCV) en el histórico mensual para comparar mes a mes."
          @click="takeSnapshot"
        >
          <span class="inline-flex items-center gap-1.5"><Icon name="lucide:calendar-check" class="w-4 h-4" /><span>Guardar corte mensual</span></span>
        </UiAppButton>
        <UiAppButton v-if="isAdmin" size="sm" :loading="savingAction" data-tooltip="Enviar recordatorio formal de pago por correo a todas las unidades con cuotas vencidas" @click="notifyBulkDelinquent">
          <span class="inline-flex items-center gap-1.5"><Icon name="lucide:mail" class="w-4 h-4" /><span>Enviar aviso a morosos</span></span>
        </UiAppButton>
      </div>
    </div>

    <!-- Tarjetas KPI Duales (US$ / Bs.) -->
    <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
      <div class="rounded-md bg-surface-lowest dark:bg-surface-container border border-outline-variant p-4">
        <div class="text-xs font-medium text-on-surface-variant">Total por Cobrar</div>
        <div class="mt-1 font-mono text-xl font-bold text-on-surface">US$ {{ kpis.totalReceivableUsd }}</div>
        <div class="text-xs font-mono text-on-surface-variant mt-0.5">Bs. {{ kpis.totalReceivableVes }}</div>
      </div>

      <div class="rounded-md bg-surface-lowest dark:bg-surface-container border border-danger/30 p-4">
        <div class="text-xs font-medium text-danger">Cartera Vencida (Mora)</div>
        <div class="mt-1 font-mono text-xl font-bold text-danger">US$ {{ kpis.totalOverdueUsd }}</div>
        <div class="text-xs font-mono text-on-surface-variant mt-0.5">Bs. {{ kpis.totalOverdueVes }}</div>
      </div>

      <div class="rounded-md bg-surface-lowest dark:bg-surface-container border border-outline-variant p-4">
        <div class="text-xs font-medium text-on-surface-variant">Unidades en Mora</div>
        <div class="mt-1 font-mono text-xl font-bold text-on-surface">
          {{ kpis.delinquentUnitsCount }} / {{ kpis.totalUnits }}
        </div>
        <div class="text-xs text-on-surface-variant mt-0.5">Índice de morosidad: {{ kpis.delinquencyRatePct }}%</div>
      </div>

      <div class="rounded-md bg-surface-lowest dark:bg-surface-container border border-outline-variant p-4">
        <div class="text-xs font-medium text-on-surface-variant">Tasa Oficial BCV Aplicada</div>
        <div class="mt-1 font-mono text-xl font-bold text-primary">{{ bcvRate.toFixed(4) }}</div>
        <div class="text-xs text-on-surface-variant mt-0.5">Bs. por cada US$ 1,00</div>
      </div>
    </div>

    <!-- Tabs -->
    <div class="flex flex-wrap items-center justify-between gap-3">
      <div class="flex gap-1 bg-surface-low p-1 rounded border border-outline-variant">
        <button
          v-for="tab in [
            { id: 'aging', label: 'Cartera y Antigüedad' },
            { id: 'history', label: 'Histórico Mensual' },
            { id: 'emails', label: 'Correos Enviados' },
          ]"
          :key="tab.id"
          class="px-3 py-1.5 rounded text-xs font-medium"
          :class="activeTab === tab.id ? 'bg-primary text-primary-on' : 'text-on-surface-variant hover:text-on-surface'"
          @click="activeTab = tab.id as any"
        >
          {{ tab.label }}
        </button>
      </div>

      <div v-if="activeTab === 'aging'" class="flex flex-wrap items-center gap-2">
        <input
          v-model="search"
          placeholder="Buscar apto, propietario o C.I..."
          class="rounded border border-outline-variant bg-surface-low px-3 py-1.5 text-xs w-56"
        />
        <label class="flex items-center gap-1.5 text-xs text-on-surface-variant">
          <input v-model="onlyDelinquent" type="checkbox" /> Solo morosos
        </label>
      </div>
    </div>

    <!-- TAB 1: CARTERA Y ANTIGÜEDAD -->
    <div v-if="activeTab === 'aging'" class="space-y-3">
      <div class="flex flex-wrap gap-2">
        <button
          v-for="b in [
            { id: 'ALL', label: `Todos (${rows.length})` },
            { id: 'CURRENT', label: `Al día (${kpis.bucketCounts?.CURRENT ?? 0})` },
            { id: '1_30', label: `1–30 d (${kpis.bucketCounts?.['1_30'] ?? 0})` },
            { id: '31_60', label: `31–60 d (${kpis.bucketCounts?.['31_60'] ?? 0})` },
            { id: '61_90', label: `61–90 d (${kpis.bucketCounts?.['61_90'] ?? 0})` },
            { id: '90_PLUS', label: `+90 d (${kpis.bucketCounts?.['90_PLUS'] ?? 0})` },
          ]"
          :key="b.id"
          class="px-3 py-1 rounded-full text-xs font-medium border transition-colors"
          :class="
            bucketFilter === b.id
              ? 'bg-primary text-primary-on border-primary'
              : 'bg-surface-lowest border-outline-variant text-on-surface-variant hover:border-primary'
          "
          @click="bucketFilter = b.id"
        >
          {{ b.label }}
        </button>
      </div>

      <div class="rounded-md bg-surface-lowest dark:bg-surface-container border border-outline-variant overflow-x-auto">
        <table class="w-full text-sm">
          <thead class="bg-surface-low text-on-surface-variant text-xs uppercase">
            <tr>
              <th class="text-left px-4 py-3">Unidad</th>
              <th class="text-left px-4 py-3">Propietario</th>
              <th class="text-center px-4 py-3">Estado</th>
              <th class="text-right px-4 py-3">Días Mora</th>
              <th class="text-right px-4 py-3">Saldo US$</th>
              <th class="text-right px-4 py-3">Equiv. Bs. (BCV)</th>
              <th class="text-right px-4 py-3">Acciones</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-outline-variant">
            <tr v-if="loading">
              <td colspan="7" class="px-4 py-8 text-center text-on-surface-variant text-xs">Calculando morosidad…</td>
            </tr>
            <tr v-else-if="filteredRows.length === 0">
              <td colspan="7" class="px-4 py-8 text-center text-on-surface-variant text-xs">No hay unidades que coincidan con el filtro.</td>
            </tr>
            <tr v-for="r in filteredRows" :key="r.unitId" class="hover:bg-surface-low/50">
              <td class="px-4 py-3 font-mono font-semibold">{{ r.unitCode }}</td>
              <td class="px-4 py-3">
                <div class="font-medium text-on-surface">{{ r.ownerName }}</div>
                <div class="text-[11px] text-on-surface-variant">
                  {{ r.ownerDoc }} · {{ r.ownerEmail || 'Sin correo' }}
                </div>
              </td>
              <td class="px-4 py-3 text-center">
                <span class="inline-block px-2 py-0.5 rounded-full text-[11px] font-semibold" :class="bucketClass(r.agingBucket)">
                  {{ bucketLabel(r.agingBucket) }}
                </span>
              </td>
              <td class="px-4 py-3 text-right font-mono">
                <span :class="r.daysOverdue > 0 ? 'text-danger font-semibold' : 'text-on-surface-variant'">
                  {{ r.daysOverdue }} d
                </span>
                <div class="text-[10px] text-on-surface-variant">{{ r.overdueChargesCount }} venc.</div>
              </td>
              <td class="px-4 py-3 text-right font-mono font-semibold">US$ {{ r.totalDueUsd }}</td>
              <td class="px-4 py-3 text-right font-mono text-on-surface-variant">Bs. {{ r.totalDueVes }}</td>
              <td class="px-4 py-3 text-right whitespace-nowrap space-x-1">
                <UiAppButton size="sm" variant="secondary" data-tooltip="Ver bitácora de cobro, promesas de pago y evolución mensual de esta unidad" @click="openUnitDetail(r.unitId)">Histórico</UiAppButton>
                <UiAppButton size="sm" variant="ghost" data-tooltip="Abrir recibo oficial de condominio en PDF / CSV" @click="receiptUnitId = r.unitId">Recibo</UiAppButton>
                <UiAppButton
                  v-if="isAdmin && Number(r.totalDueUsd) > 0"
                  size="sm"
                  data-tooltip="Enviar aviso individual de morosidad por correo al propietario"
                  @click="notifyUnit(r.unitId, r.unitCode)"
                >
                  <span class="inline-flex items-center gap-1"><Icon name="lucide:mail" class="w-3.5 h-3.5" /><span>Aviso</span></span>
                </UiAppButton>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>

    <!-- TAB 2: HISTÓRICO MENSUAL DE MOROSIDAD -->
    <div v-if="activeTab === 'history'" class="rounded-md bg-surface-lowest dark:bg-surface-container border border-outline-variant overflow-x-auto">
      <table class="w-full text-sm">
        <thead class="bg-surface-low text-on-surface-variant text-xs uppercase">
          <tr>
            <th class="text-left px-4 py-3">Fecha de Corte</th>
            <th class="text-right px-4 py-3">Unidades con Saldo</th>
            <th class="text-right px-4 py-3">Total Cartera (US$)</th>
            <th class="text-right px-4 py-3">Total Cartera (Bs. BCV)</th>
          </tr>
        </thead>
        <tbody class="divide-y divide-outline-variant">
          <tr v-if="historicalSeries.length === 0">
            <td colspan="4" class="px-4 py-8 text-center text-xs text-on-surface-variant">
              Aún no hay fotos históricas guardadas. Haz clic en "Guardar foto histórica" para iniciar la serie mensual.
            </td>
          </tr>
          <tr v-for="s in historicalSeries" :key="s.snapshot_date">
            <td class="px-4 py-3 font-mono font-medium">{{ String(s.snapshot_date).slice(0, 10) }}</td>
            <td class="px-4 py-3 text-right font-mono">{{ s.units_count }}</td>
            <td class="px-4 py-3 text-right font-mono font-semibold">US$ {{ Number(s.total_due_usd).toFixed(2) }}</td>
            <td class="px-4 py-3 text-right font-mono text-on-surface-variant">Bs. {{ Number(s.total_due_ves).toFixed(2) }}</td>
          </tr>
        </tbody>
      </table>
    </div>

    <!-- TAB 3: HISTORIAL DE CORREOS ENVIADOS -->
    <div v-if="activeTab === 'emails'" class="rounded-md bg-surface-lowest dark:bg-surface-container border border-outline-variant overflow-x-auto">
      <table class="w-full text-sm">
        <thead class="bg-surface-low text-on-surface-variant text-xs uppercase">
          <tr>
            <th class="text-left px-4 py-3">Fecha</th>
            <th class="text-left px-4 py-3">Unidad</th>
            <th class="text-left px-4 py-3">Destinatario</th>
            <th class="text-left px-4 py-3">Tipo</th>
            <th class="text-center px-4 py-3">Estado</th>
          </tr>
        </thead>
        <tbody class="divide-y divide-outline-variant">
          <tr v-if="dispatches.length === 0">
            <td colspan="5" class="px-4 py-8 text-center text-xs text-on-surface-variant">
              No se han enviado correos todavía.
            </td>
          </tr>
          <tr v-for="d in dispatches" :key="d.id">
            <td class="px-4 py-3 font-mono text-xs">{{ new Date(d.created_at).toLocaleString('es-VE') }}</td>
            <td class="px-4 py-3 font-mono font-semibold">{{ d.unit_code || '—' }}</td>
            <td class="px-4 py-3">
              <div class="font-medium text-xs">{{ d.recipient_name || '—' }}</div>
              <div class="text-[11px] font-mono text-on-surface-variant">{{ d.recipient_email }}</div>
            </td>
            <td class="px-4 py-3 text-xs">{{ d.template_type }}</td>
            <td class="px-4 py-3 text-center">
              <span
                class="inline-block px-2 py-0.5 rounded-full text-[11px] font-semibold"
                :class="
                  d.status === 'SENT'
                    ? 'bg-success-container text-success-on-container'
                    : d.status === 'FAILED'
                      ? 'bg-danger-container text-danger-on-container'
                      : 'bg-warning-container text-warning-on-container'
                "
              >
                {{ d.status }}
              </span>
              <div v-if="d.error_message" class="text-[10px] text-danger mt-0.5 max-w-[200px] truncate">
                {{ d.error_message }}
              </div>
            </td>
          </tr>
        </tbody>
      </table>
    </div>

    <!-- MODAL DE HISTÓRICO POR APARTAMENTO -->
    <div v-if="detailOpen" class="fixed inset-0 !mt-0 z-50 bg-black/60 flex items-center justify-center p-3 sm:p-4" @click.self="detailOpen = false">
      <div class="w-full max-w-3xl max-h-[92vh] flex flex-col rounded-lg bg-surface-lowest dark:bg-surface-container border border-outline-variant shadow-xl overflow-hidden">
        <div class="px-5 py-4 border-b border-outline-variant flex items-center justify-between">
          <div>
            <h2 class="font-display text-lg font-bold">
              Histórico de Morosidad — Unidad {{ detail?.summary?.unitCode }}
            </h2>
            <p class="text-xs text-on-surface-variant">
              {{ detail?.summary?.ownerName }} · {{ detail?.summary?.ownerEmail || 'Sin correo' }}
            </p>
          </div>
          <button class="p-1 text-on-surface-variant hover:text-on-surface inline-flex items-center" aria-label="Cerrar" @click="detailOpen = false"><Icon name="lucide:x" class="w-5 h-5" /></button>
        </div>

        <div v-if="detailLoading" class="p-10 text-center text-xs text-on-surface-variant">Cargando histórico…</div>

        <div v-else-if="detail" class="p-5 space-y-5 max-h-[75vh] overflow-y-auto">
          <!-- Cuotas pendientes -->
          <div>
            <h3 class="text-xs font-semibold uppercase text-on-surface-variant mb-2">Cuotas Pendientes / Vencidas</h3>
            <div class="border border-outline-variant rounded overflow-hidden">
              <table class="w-full text-xs">
                <thead class="bg-surface-low">
                  <tr>
                    <th class="text-left px-3 py-2">Recibo</th>
                    <th class="text-left px-3 py-2">Descripción</th>
                    <th class="text-center px-3 py-2">Vence</th>
                    <th class="text-right px-3 py-2">Pendiente US$</th>
                    <th class="text-right px-3 py-2">Equiv. Bs.</th>
                  </tr>
                </thead>
                <tbody class="divide-y divide-outline-variant">
                  <tr v-if="detail.charges.length === 0">
                    <td colspan="5" class="px-3 py-4 text-center text-on-surface-variant">Sin cuotas pendientes.</td>
                  </tr>
                  <tr v-for="c in detail.charges" :key="c.id">
                    <td class="px-3 py-2 font-mono">{{ c.number }}</td>
                    <td class="px-3 py-2">{{ c.description }}</td>
                    <td class="px-3 py-2 text-center font-mono">{{ String(c.due_date).slice(0, 10) }}</td>
                    <td class="px-3 py-2 text-right font-mono font-semibold">US$ {{ c.remaining_usd }}</td>
                    <td class="px-3 py-2 text-right font-mono text-on-surface-variant">Bs. {{ c.remaining_ves }}</td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>

          <!-- Registrar gestión de cobranza -->
          <form v-if="isAdmin" novalidate class="rounded border border-outline-variant bg-surface-low p-3 space-y-3" @submit.prevent="saveEvent">
            <div class="text-xs font-semibold">Registrar Gestión de Cobranza / Promesa de Pago</div>
            <div class="grid grid-cols-1 sm:grid-cols-3 gap-2 items-start">
              <select v-model="newEvent.event_type" class="rounded border border-outline-variant bg-surface-lowest px-2.5 py-1.5 text-xs">
                <option value="PAYMENT_PROMISE">Promesa de pago</option>
                <option value="NOTE">Nota de gestión</option>
                <option value="REGULARIZED">Regularizado</option>
              </select>
              <div v-if="newEvent.event_type === 'PAYMENT_PROMISE'">
                <input
                  v-model="newEvent.promise_date"
                  type="date"
                  :class="eventValidation.borderClass('promise_date')"
                  class="w-full rounded border bg-surface-lowest px-2.5 py-1.5 text-xs"
                  @blur="eventValidation.touch('promise_date')"
                  @input="eventValidation.onInput('promise_date')"
                />
                <p v-if="eventValidation.errors.promise_date" class="mt-1 text-[11px] text-danger">{{ eventValidation.errors.promise_date }}</p>
              </div>
              <div class="sm:col-span-2">
                <input
                  v-model="newEvent.notes"
                  placeholder="Detalle / acuerdo con el propietario... *"
                  :class="eventValidation.borderClass('notes')"
                  class="w-full rounded border bg-surface-lowest px-2.5 py-1.5 text-xs"
                  @blur="eventValidation.touch('notes')"
                  @input="eventValidation.onInput('notes')"
                />
                <p v-if="eventValidation.errors.notes" class="mt-1 text-[11px] text-danger">{{ eventValidation.errors.notes }}</p>
              </div>
            </div>
            <div class="flex justify-end gap-2">
              <UiAppButton type="submit" size="sm" :loading="savingAction">Guardar gestión</UiAppButton>
            </div>
          </form>

          <!-- Línea de tiempo de eventos -->
          <div>
            <h3 class="text-xs font-semibold uppercase text-on-surface-variant mb-2">Bitácora de Morosidad y Avisos</h3>
            <div v-if="detail.events.length === 0" class="text-xs text-on-surface-variant">Sin eventos registrados.</div>
            <ul v-else class="space-y-2">
              <li
                v-for="ev in detail.events"
                :key="ev.id"
                class="p-3 rounded border border-outline-variant bg-surface-low/60 text-xs flex items-start justify-between gap-3"
              >
                <div>
                  <span class="font-semibold text-on-surface">{{ eventLabel(ev.event_type) }}</span>
                  <span v-if="ev.promise_date" class="ml-2 font-mono text-primary">
                    (Compromiso: {{ String(ev.promise_date).slice(0, 10) }})
                  </span>
                  <div class="text-on-surface-variant mt-0.5">{{ ev.notes || '—' }}</div>
                </div>
                <div class="text-right font-mono shrink-0">
                  <div>US$ {{ ev.amount_usd }}</div>
                  <div class="text-[10px] text-on-surface-variant">{{ new Date(ev.created_at).toLocaleDateString('es-VE') }}</div>
                </div>
              </li>
            </ul>
          </div>
        </div>
      </div>
    </div>

    <UiUnitReceiptModal :unit-id="receiptUnitId" @close="receiptUnitId = null" />
  </div>
</template>
