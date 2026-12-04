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

async function load() {
  loading.value = true;
  try {
    const [dash, rates] = await Promise.allSettled([
      api.request<any>('/dashboard'),
      api.request<any>('/exchange-rates'),
    ]);
    if (dash.status === 'fulfilled') {
      dashboard.value = dash.value;
      auth.pendingDocumentsCount = dash.value?.kpis?.pending_documents ?? 0;
    }
    if (rates.status === 'fulfilled' && rates.value?.usdVes) {
      bcvRate.value = Number(rates.value.usdVes);
    }
  } finally {
    loading.value = false;
  }
}

const collectedUsd = computed(() => Number(dashboard.value?.kpis.month_collected ?? 0));
const overdueUsd = computed(() => Number(dashboard.value?.kpis.total_overdue ?? 0));
const collectedVes = computed(() => (collectedUsd.value * (bcvRate.value || 41.5)).toFixed(2));
const overdueVes = computed(() => (overdueUsd.value * (bcvRate.value || 41.5)).toFixed(2));

const avgCollectionPct = computed(() => {
  const list = dashboard.value?.recentPeriods ?? [];
  if (!list.length) return '0%';
  const avg = list.reduce((a, p) => a + Number(p.collection_pct || 0), 0) / list.length;
  return `${avg.toFixed(0)}%`;
});

// Datos para la gráfica de área suave estilo Nuxt UI Pro
const chartPoints = computed(() => {
  const periods = [...(dashboard.value?.recentPeriods ?? [])].reverse();
  if (periods.length >= 2) {
    return periods.map((p) => ({
      label: p.label,
      value: Number(p.total_collected || p.total_charged || 0),
    }));
  }
  // Curva de referencia si solo hay 0-1 períodos emitidos aún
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
  const h = 240;
  const padX = 16;
  const padY = 24;
  const maxVal = Math.max(...pts.map((p) => p.value), 1) * 1.15;
  const minVal = 0;

  const coords = pts.map((p, idx) => {
    const x = padX + (idx / Math.max(pts.length - 1, 1)) * (w - padX * 2);
    const y = h - padY - ((p.value - minVal) / (maxVal - minVal)) * (h - padY * 2);
    return { x, y, label: p.label, value: p.value };
  });

  // Curva suave (Catmull-Rom / cubic bezier aproximado)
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
    <!-- Barra de filtros superior estilo Nuxt UI Pro -->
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

    <!-- Franja unificada de 4 KPIs (exacta al diseño de referencia) -->
    <section
      class="rounded-xl bg-surface-lowest border border-outline-variant grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-outline-variant overflow-hidden"
    >
      <div class="p-5 space-y-3">
        <div class="h-9 w-9 rounded-full bg-primary/10 text-primary flex items-center justify-center">
          <Icon name="lucide:circle-dollar-sign" class="w-4 h-4" />
        </div>
        <div>
          <div class="text-[11px] font-semibold uppercase tracking-wider text-on-surface-variant">
            Recaudado del mes
          </div>
          <div class="mt-1.5 flex items-baseline gap-2 flex-wrap">
            <span class="text-2xl font-bold tabular-money text-on-surface">
              US$ {{ dashboard?.kpis.month_collected ?? '0.00' }}
            </span>
            <span class="px-1.5 py-0.5 rounded text-[11px] font-semibold bg-primary/10 text-primary">
              {{ avgCollectionPct }}
            </span>
          </div>
          <div class="mt-1 text-[11px] font-mono text-on-surface-variant">
            Bs. {{ collectedVes }} (BCV)
          </div>
        </div>
      </div>

      <div class="p-5 space-y-3">
        <div class="h-9 w-9 rounded-full bg-danger-container text-danger flex items-center justify-center">
          <Icon name="lucide:clock-alert" class="w-4 h-4" />
        </div>
        <div>
          <div class="text-[11px] font-semibold uppercase tracking-wider text-on-surface-variant">
            Morosidad total
          </div>
          <div class="mt-1.5 flex items-baseline gap-2 flex-wrap">
            <span class="text-2xl font-bold tabular-money text-on-surface">
              US$ {{ dashboard?.kpis.total_overdue ?? '0.00' }}
            </span>
            <span
              v-if="overdueUsd > 0"
              class="px-1.5 py-0.5 rounded text-[11px] font-semibold bg-danger-container text-danger-on-container"
            >
              Vencido
            </span>
            <span
              v-else
              class="px-1.5 py-0.5 rounded text-[11px] font-semibold bg-primary/10 text-primary"
            >
              Al día
            </span>
          </div>
          <div class="mt-1 text-[11px] font-mono text-on-surface-variant">
            Bs. {{ overdueVes }} (BCV)
          </div>
        </div>
      </div>

      <div class="p-5 space-y-3">
        <div class="h-9 w-9 rounded-full bg-primary/10 text-primary flex items-center justify-center">
          <Icon name="lucide:inbox" class="w-4 h-4" />
        </div>
        <div>
          <div class="text-[11px] font-semibold uppercase tracking-wider text-on-surface-variant">
            Docs. por revisar
          </div>
          <div class="mt-1.5 flex items-baseline gap-2">
            <span class="text-2xl font-bold font-display text-on-surface">
              {{ dashboard?.kpis.pending_documents ?? 0 }}
            </span>
            <span class="px-1.5 py-0.5 rounded text-[11px] font-semibold bg-warning-container text-warning-on-container">
              Bandeja
            </span>
          </div>
          <div class="mt-1 text-[11px] text-on-surface-variant">Facturas Excel/PDF entrantes</div>
        </div>
      </div>

      <div class="p-5 space-y-3">
        <div class="h-9 w-9 rounded-full bg-primary/10 text-primary flex items-center justify-center">
          <Icon name="lucide:check-circle-2" class="w-4 h-4" />
        </div>
        <div>
          <div class="text-[11px] font-semibold uppercase tracking-wider text-on-surface-variant">
            Pagos por verificar
          </div>
          <div class="mt-1.5 flex items-baseline gap-2">
            <span class="text-2xl font-bold font-display text-on-surface">
              {{ dashboard?.kpis.pending_payments ?? 0 }}
            </span>
            <span class="px-1.5 py-0.5 rounded text-[11px] font-semibold bg-primary/10 text-primary">
              FIFO
            </span>
          </div>
          <div class="mt-1 text-[11px] text-on-surface-variant">Pendientes de conciliación</div>
        </div>
      </div>
    </section>

    <!-- Tarjeta de Gráfica de Área (Recaudación) -->
    <section class="rounded-xl bg-surface-lowest border border-outline-variant p-6 space-y-4">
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
        <svg :viewBox="`0 0 ${svgChart.w} ${svgChart.h}`" class="w-full h-56" preserveAspectRatio="none">
          <defs>
            <linearGradient id="condoAreaFill" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stop-color="#00C16A" stop-opacity="0.22" />
              <stop offset="100%" stop-color="#00C16A" stop-opacity="0.01" />
            </linearGradient>
          </defs>
          <!-- Líneas verticales sutiles -->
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
