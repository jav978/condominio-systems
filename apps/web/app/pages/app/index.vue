<script setup lang="ts">
definePageMeta({ layout: 'admin', middleware: 'auth' });

const api = useApi();
const auth = useAuthStore();

const loading = ref(true);
const rangeLabel = ref('Últimos 6 meses');
const granularity = ref<'Mensual' | 'Trimestral'>('Mensual');
const bcvRate = ref<number>(0);

const dashboard = ref<{
  kpis: {
    month_collected: string;
    total_overdue: string;
    pending_documents: number;
    pending_payments: number;
  };
  recentPeriods: Array<{
    billing_period_id: string;
    label: string;
    status: string;
    total_charged: string;
    total_collected: string;
    collection_pct: string;
  }>;
} | null>(null);

const delinquencyKpis = ref<{
  totalUnits: number;
  delinquentUnitsCount: number;
  delinquencyRatePct: number;
  totalReceivableUsd: string;
  totalOverdueUsd: string;
  bucketCounts: { CURRENT: number; '1_30': number; '31_60': number; '61_90': number; '90_PLUS': number };
} | null>(null);

async function load() {
  loading.value = true;
  try {
    const [dash, rates, delinq] = await Promise.allSettled([
      api.request<any>('/dashboard'),
      api.request<any>('/exchange-rates'),
      api.request<any>('/delinquency'),
    ]);
    if (dash.status === 'fulfilled') {
      dashboard.value = dash.value;
      auth.pendingDocumentsCount = dash.value?.kpis?.pending_documents ?? 0;
    }
    if (rates.status === 'fulfilled' && rates.value?.usdVes) {
      bcvRate.value = Number(rates.value.usdVes);
    }
    if (delinq.status === 'fulfilled' && delinq.value?.kpis) {
      delinquencyKpis.value = delinq.value.kpis;
    }
  } finally {
    loading.value = false;
  }
}

const collectedUsd = computed(() => Number(dashboard.value?.kpis.month_collected ?? 0));
const overdueUsd = computed(() => Number(dashboard.value?.kpis.total_overdue ?? 0));
const collectedVes = computed(() => (collectedUsd.value * (bcvRate.value || 41.5)).toFixed(2));
const overdueVes = computed(() => (overdueUsd.value * (bcvRate.value || 41.5)).toFixed(2));

const avgCollectionNum = computed(() => {
  const list = dashboard.value?.recentPeriods ?? [];
  if (!list.length) return 0;
  const avg = list.reduce((a, p) => a + Number(p.collection_pct || 0), 0) / list.length;
  return Math.min(100, Math.max(0, Math.round(avg)));
});

const delinquencyRateNum = computed(() => {
  if (delinquencyKpis.value) return Math.round(delinquencyKpis.value.delinquencyRatePct || 0);
  const total = collectedUsd.value + overdueUsd.value;
  return total > 0 ? Math.round((overdueUsd.value / total) * 100) : 0;
});

const pendingDocsNum = computed(() => Number(dashboard.value?.kpis.pending_documents ?? 0));
const pendingPaysNum = computed(() => Number(dashboard.value?.kpis.pending_payments ?? 0));

// Helper para mini-donuts SVG en las 4 tarjetas KPI (r = 22, C = 138.23)
const RING_C = 2 * Math.PI * 22;
function ringDash(pct: number) {
  const clamped = Math.min(100, Math.max(0, pct));
  return `${(clamped / 100) * RING_C} ${RING_C}`;
}

// Datos para el Gráfico de Torta (Donut) de Distribución de Cartera
const pieSegments = computed(() => {
  const b = delinquencyKpis.value?.bucketCounts ?? { CURRENT: 1, '1_30': 0, '31_60': 0, '61_90': 0, '90_PLUS': 0 };
  const items = [
    { label: 'Al día', count: b.CURRENT, color: '#00C16A' },
    { label: '1–30 días', count: b['1_30'], color: '#F59E0B' },
    { label: '31–60 días', count: b['31_60'], color: '#F97316' },
    { label: '+60 días', count: (b['61_90'] || 0) + (b['90_PLUS'] || 0), color: '#DC2626' },
  ];
  const total = items.reduce((acc, i) => acc + i.count, 0) || 1;
  const C = 2 * Math.PI * 52;
  let offset = 0;
  return items.map((item) => {
    const pct = (item.count / total) * 100;
    const len = (item.count / total) * C;
    const seg = {
      ...item,
      pct: Math.round(pct),
      dasharray: `${len} ${C}`,
      dashoffset: -offset,
    };
    offset += len;
    return seg;
  });
});

// Datos para la gráfica de área suave
const chartPoints = computed(() => {
  const periods = [...(dashboard.value?.recentPeriods ?? [])].reverse();
  if (periods.length >= 2) {
    return periods.map((p) => ({
      label: p.label,
      value: Number(p.total_collected || p.total_charged || 0),
    }));
  }
  const base = Math.max(collectedUsd.value, 572.09);
  return [
    { label: 'May', value: base * 0.72 },
    { label: 'Jun', value: base * 0.88 },
    { label: 'Jul', value: base * 0.79 },
    { label: 'Ago', value: base * 0.96 },
    { label: 'Sep', value: base * 0.91 },
    { label: 'Oct', value: base },
  ];
});

const svgChart = computed(() => {
  const pts = chartPoints.value;
  const w = 900;
  const h = 230;
  const padX = 16;
  const padY = 22;
  const maxVal = Math.max(...pts.map((p) => p.value), 1) * 1.15;

  const coords = pts.map((p, idx) => {
    const x = padX + (idx / Math.max(pts.length - 1, 1)) * (w - padX * 2);
    const y = h - padY - (p.value / maxVal) * (h - padY * 2);
    return { x, y, label: p.label, value: p.value };
  });

  let linePath = `M ${coords[0]!.x} ${coords[0]!.y}`;
  for (let i = 0; i < coords.length - 1; i++) {
    const p0 = coords[i]!;
    const p1 = coords[i + 1]!;
    const cx = (p0.x + p1.x) / 2;
    linePath += ` C ${cx} ${p0.y}, ${cx} ${p1.y}, ${p1.x} ${p1.y}`;
  }

  const areaPath = `${linePath} L ${coords[coords.length - 1]!.x} ${h} L ${coords[0]!.x} ${h} Z`;
  return { w, h, coords, linePath, areaPath };
});

onMounted(load);
</script>

<template>
  <div class="space-y-6">
    <!-- Barra de filtros superior -->
    <div class="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-outline-variant">
      <div class="flex flex-wrap items-center gap-3">
        <div class="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg border border-outline-variant bg-surface-lowest text-xs font-medium text-on-surface">
          <Icon name="lucide:calendar" class="w-3.5 h-3.5 text-on-surface-variant" />
          <select v-model="rangeLabel" class="bg-transparent focus:outline-none cursor-pointer">
            <option>Últimos 6 meses</option>
            <option>Año fiscal 2026</option>
            <option>Mes en curso</option>
          </select>
        </div>

        <div class="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-outline-variant bg-surface-lowest text-xs font-medium text-on-surface">
          <select v-model="granularity" class="bg-transparent focus:outline-none cursor-pointer">
            <option>Mensual</option>
            <option>Trimestral</option>
          </select>
        </div>
      </div>

      <div class="flex items-center gap-2">
        <NuxtLink to="/app/morosidad">
          <UiAppButton variant="secondary" size="sm">
            <span class="inline-flex items-center gap-1.5">
              <Icon name="lucide:clock-alert" class="w-3.5 h-3.5" />
              <span>Ver Morosidad</span>
            </span>
          </UiAppButton>
        </NuxtLink>
        <NuxtLink to="/app/finanzas">
          <UiAppButton size="sm">
            <span class="inline-flex items-center gap-1.5">
              <Icon name="lucide:credit-card" class="w-3.5 h-3.5" />
              <span>Ir a Finanzas</span>
            </span>
          </UiAppButton>
        </NuxtLink>
      </div>
    </div>

    <!-- Franja unificada de 4 KPIs CON MINI-GRÁFICOS ESTADÍSTICOS DINÁMICOS -->
    <section
      class="rounded-xl bg-surface-lowest border border-outline-variant grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-outline-variant overflow-hidden"
    >
      <!-- KPI 1: Recaudado + Mini Donut Cobranza -->
      <div class="p-5 flex items-center justify-between gap-3">
        <div class="space-y-2 min-w-0">
          <div class="h-8 w-8 rounded-full bg-primary/10 text-primary flex items-center justify-center">
            <Icon name="lucide:circle-dollar-sign" class="w-4 h-4" />
          </div>
          <div>
            <div class="text-[11px] font-semibold uppercase tracking-wider text-on-surface-variant">
              Recaudado del mes
            </div>
            <div class="mt-1 text-xl font-bold tabular-money text-on-surface">
              US$ {{ dashboard?.kpis.month_collected ?? '0.00' }}
            </div>
            <div class="text-[11px] font-mono text-on-surface-variant">Bs. {{ collectedVes }}</div>
          </div>
        </div>
        <div class="relative h-16 w-16 shrink-0 flex items-center justify-center" title="Porcentaje promedio de cobranza">
          <svg class="h-16 w-16 -rotate-90" viewBox="0 0 56 56">
            <circle cx="28" cy="28" r="22" fill="none" stroke="currentColor" class="text-outline-variant/50" stroke-width="5" />
            <circle cx="28" cy="28" r="22" fill="none" stroke="#00C16A" stroke-width="5" stroke-linecap="round" :stroke-dasharray="ringDash(avgCollectionNum)" />
          </svg>
          <span class="absolute text-xs font-mono font-bold text-primary">{{ avgCollectionNum }}%</span>
        </div>
      </div>

      <!-- KPI 2: Morosidad + Mini Donut Índice de Mora -->
      <div class="p-5 flex items-center justify-between gap-3">
        <div class="space-y-2 min-w-0">
          <div class="h-8 w-8 rounded-full bg-danger-container text-danger flex items-center justify-center">
            <Icon name="lucide:clock-alert" class="w-4 h-4" />
          </div>
          <div>
            <div class="text-[11px] font-semibold uppercase tracking-wider text-on-surface-variant">
              Morosidad total
            </div>
            <div class="mt-1 text-xl font-bold tabular-money text-on-surface">
              US$ {{ dashboard?.kpis.total_overdue ?? '0.00' }}
            </div>
            <div class="text-[11px] font-mono text-on-surface-variant">Bs. {{ overdueVes }}</div>
          </div>
        </div>
        <div class="relative h-16 w-16 shrink-0 flex items-center justify-center" title="Índice de morosidad del condominio">
          <svg class="h-16 w-16 -rotate-90" viewBox="0 0 56 56">
            <circle cx="28" cy="28" r="22" fill="none" stroke="currentColor" class="text-outline-variant/50" stroke-width="5" />
            <circle cx="28" cy="28" r="22" fill="none" stroke="#DC2626" stroke-width="5" stroke-linecap="round" :stroke-dasharray="ringDash(delinquencyRateNum)" />
          </svg>
          <span class="absolute text-xs font-mono font-bold text-danger">{{ delinquencyRateNum }}%</span>
        </div>
      </div>

      <!-- KPI 3: Documentos por revisar + Mini Barras -->
      <div class="p-5 flex items-center justify-between gap-3">
        <div class="space-y-2 min-w-0">
          <div class="h-8 w-8 rounded-full bg-warning-container text-warning flex items-center justify-center">
            <Icon name="lucide:inbox" class="w-4 h-4" />
          </div>
          <div>
            <div class="text-[11px] font-semibold uppercase tracking-wider text-on-surface-variant">
              Docs. por revisar
            </div>
            <div class="mt-1 flex items-baseline gap-2">
              <span class="text-xl font-bold font-display text-on-surface">{{ pendingDocsNum }}</span>
              <span class="px-1.5 py-0.5 rounded text-[10px] font-semibold bg-warning-container text-warning-on-container">Bandeja</span>
            </div>
            <div class="text-[11px] text-on-surface-variant">Excel / PDF entrantes</div>
          </div>
        </div>
        <svg class="h-14 w-16 shrink-0" viewBox="0 0 64 56" title="Actividad de bandeja">
          <rect x="4" y="28" width="9" height="24" rx="3" fill="#E2E8F0" />
          <rect x="18" y="18" width="9" height="34" rx="3" fill="#E2E8F0" />
          <rect x="32" y="22" width="9" height="30" rx="3" fill="#FDE68A" />
          <rect x="46" :y="pendingDocsNum > 0 ? 10 : 40" width="9" :height="pendingDocsNum > 0 ? 42 : 12" rx="3" fill="#D97706" />
        </svg>
      </div>

      <!-- KPI 4: Pagos por verificar + Mini Progreso FIFO -->
      <div class="p-5 flex items-center justify-between gap-3">
        <div class="space-y-2 min-w-0">
          <div class="h-8 w-8 rounded-full bg-primary/10 text-primary flex items-center justify-center">
            <Icon name="lucide:check-circle-2" class="w-4 h-4" />
          </div>
          <div>
            <div class="text-[11px] font-semibold uppercase tracking-wider text-on-surface-variant">
              Pagos por verificar
            </div>
            <div class="mt-1 flex items-baseline gap-2">
              <span class="text-xl font-bold font-display text-on-surface">{{ pendingPaysNum }}</span>
              <span class="px-1.5 py-0.5 rounded text-[10px] font-semibold bg-primary/10 text-primary">FIFO</span>
            </div>
            <div class="text-[11px] text-on-surface-variant">Pendientes de conciliación</div>
          </div>
        </div>
        <div class="relative h-16 w-16 shrink-0 flex items-center justify-center" title="Cola de conciliación FIFO">
          <svg class="h-16 w-16 -rotate-90" viewBox="0 0 56 56">
            <circle cx="28" cy="28" r="22" fill="none" stroke="currentColor" class="text-outline-variant/50" stroke-width="5" />
            <circle
              cx="28"
              cy="28"
              r="22"
              fill="none"
              :stroke="pendingPaysNum > 0 ? '#0284C7' : '#00C16A'"
              stroke-width="5"
              stroke-linecap="round"
              :stroke-dasharray="ringDash(pendingPaysNum > 0 ? Math.min(100, pendingPaysNum * 15) : 100)"
            />
          </svg>
          <span class="absolute text-xs font-mono font-bold text-on-surface">{{ pendingPaysNum }}</span>
        </div>
      </div>
    </section>

    <!-- Fila de Gráficos: Área de Recaudación (8 cols) + Torta de Cartera/Morosidad (4 cols) -->
    <div class="grid grid-cols-1 lg:grid-cols-12 gap-6">
      <section class="lg:col-span-8 rounded-xl bg-surface-lowest border border-outline-variant p-6 space-y-4">
        <div class="flex flex-wrap items-start justify-between gap-4">
          <div>
            <div class="text-[11px] font-semibold uppercase tracking-wider text-on-surface-variant">
              Recaudación acumulada ({{ granularity }})
            </div>
            <div class="mt-1 flex items-baseline gap-3 flex-wrap">
              <span class="text-3xl font-bold tracking-tight tabular-money text-on-surface">
                US$ {{ dashboard?.kpis.month_collected ?? '0.00' }}
              </span>
              <span class="text-xs font-mono text-on-surface-variant">
                ≈ Bs. {{ collectedVes }} a tasa BCV
              </span>
            </div>
          </div>
          <UiAppButton variant="ghost" size="sm" @click="load">
            <span class="inline-flex items-center gap-1.5">
              <Icon name="lucide:refresh-cw" class="w-3.5 h-3.5" />
              <span>Actualizar</span>
            </span>
          </UiAppButton>
        </div>

        <div class="w-full overflow-hidden">
          <svg :viewBox="`0 0 ${svgChart.w} ${svgChart.h}`" class="w-full h-52" preserveAspectRatio="none">
            <defs>
              <linearGradient id="condoAreaFill" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stop-color="#00C16A" stop-opacity="0.22" />
                <stop offset="100%" stop-color="#00C16A" stop-opacity="0.01" />
              </linearGradient>
            </defs>
            <line
              v-for="(pt, idx) in svgChart.coords"
              :key="`grid-${idx}`"
              :x1="pt.x"
              y1="0"
              :x2="pt.x"
              :y2="svgChart.h"
              stroke="currentColor"
              class="text-outline-variant/60"
              stroke-width="1"
            />
            <path :d="svgChart.areaPath" fill="url(#condoAreaFill)" />
            <path
              :d="svgChart.linePath"
              fill="none"
              stroke="#00C16A"
              stroke-width="2.5"
              stroke-linecap="round"
              stroke-linejoin="round"
            />
            <circle
              v-for="(pt, idx) in svgChart.coords"
              :key="`dot-${idx}`"
              :cx="pt.x"
              :cy="pt.y"
              r="3.5"
              fill="#FFFFFF"
              stroke="#00C16A"
              stroke-width="2"
            />
          </svg>
          <div class="flex justify-between px-2 pt-2 text-[11px] font-mono text-on-surface-variant">
            <span v-for="(pt, idx) in svgChart.coords" :key="`lbl-${idx}`">{{ pt.label }}</span>
          </div>
        </div>
      </section>

      <!-- Gráfico de Torta / Donut de Salud de Cartera -->
      <section class="lg:col-span-4 rounded-xl bg-surface-lowest border border-outline-variant p-6 flex flex-col justify-between gap-4">
        <div>
          <div class="text-[11px] font-semibold uppercase tracking-wider text-on-surface-variant">
            Distribución de Cartera
          </div>
          <div class="text-sm font-semibold text-on-surface mt-0.5">
            Unidades al día vs. tramos de mora
          </div>
        </div>

        <div class="flex items-center justify-center py-1">
          <div class="relative h-36 w-36 flex items-center justify-center">
            <svg class="h-36 w-36 -rotate-90" viewBox="0 0 132 132">
              <circle cx="66" cy="66" r="52" fill="none" stroke="currentColor" class="text-outline-variant/40" stroke-width="16" />
              <circle
                v-for="seg in pieSegments"
                :key="seg.label"
                cx="66"
                cy="66"
                r="52"
                fill="none"
                :stroke="seg.color"
                stroke-width="16"
                :stroke-dasharray="seg.dasharray"
                :stroke-dashoffset="seg.dashoffset"
              />
            </svg>
            <div class="absolute text-center">
              <div class="text-lg font-bold font-mono text-on-surface">
                {{ delinquencyKpis?.totalUnits ?? 0 }}
              </div>
              <div class="text-[10px] uppercase text-on-surface-variant">Unidades</div>
            </div>
          </div>
        </div>

        <div class="space-y-1.5 text-xs">
          <div v-for="seg in pieSegments" :key="seg.label" class="flex items-center justify-between">
            <span class="flex items-center gap-2 text-on-surface-variant">
              <span class="h-2.5 w-2.5 rounded-full shrink-0" :style="{ backgroundColor: seg.color }" />
              <span>{{ seg.label }}</span>
            </span>
            <span class="font-mono font-semibold text-on-surface">
              {{ seg.count }} <span class="text-on-surface-variant font-normal">({{ seg.pct }}%)</span>
            </span>
          </div>
        </div>
      </section>
    </div>

    <!-- Tabla de Períodos Recientes -->
    <section class="rounded-xl bg-surface-lowest border border-outline-variant overflow-hidden">
      <div class="px-5 py-3.5 border-b border-outline-variant flex items-center justify-between">
        <h2 class="text-sm font-semibold text-on-surface">Períodos de Facturación Recientes</h2>
        <NuxtLink to="/app/finanzas" class="text-xs font-medium text-primary hover:underline">
          Ver todos →
        </NuxtLink>
      </div>
      <div class="overflow-x-auto">
        <table class="w-full text-sm">
          <thead class="bg-surface-low text-on-surface-variant text-[11px] uppercase tracking-wider">
            <tr>
              <th class="text-left px-5 py-3">Período</th>
              <th class="text-left px-5 py-3">Estado</th>
              <th class="text-right px-5 py-3">Emitido (US$)</th>
              <th class="text-right px-5 py-3">Cobrado (US$)</th>
              <th class="text-right px-5 py-3">% Cobranza</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-outline-variant">
            <tr v-if="loading">
              <td colspan="5" class="px-5 py-6 text-center text-xs text-on-surface-variant">Cargando métricas…</td>
            </tr>
            <tr v-else-if="!dashboard?.recentPeriods.length">
              <td colspan="5" class="px-5 py-6 text-center text-xs text-on-surface-variant">
                Aún no hay períodos emitidos. Crea uno en Finanzas.
              </td>
            </tr>
            <tr v-for="p in dashboard?.recentPeriods" :key="p.billing_period_id" class="hover:bg-surface-low/60">
              <td class="px-5 py-3 font-medium text-on-surface">{{ p.label }}</td>
              <td class="px-5 py-3"><UiAppStatusPill :status="p.status" /></td>
              <td class="px-5 py-3 text-right tabular-money">US$ {{ p.total_charged }}</td>
              <td class="px-5 py-3 text-right tabular-money">US$ {{ p.total_collected }}</td>
              <td class="px-5 py-3 text-right tabular-money font-semibold text-primary">{{ p.collection_pct }} %</td>
            </tr>
          </tbody>
        </table>
      </div>
    </section>
  </div>
</template>
