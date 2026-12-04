<script setup lang="ts">
const api = useApi();
const toast = useToastStore();

const usdVes = ref<number | null>(null);
const eurVes = ref<number | null>(null);
const updatedAt = ref<string>('');
const source = ref<string>('BCV Oficial');
const syncing = ref(false);
const popoverOpen = ref(false);

const calcUsd = ref<number>(15.94);
const calcVes = computed(() =>
  usdVes.value ? (Number(calcUsd.value || 0) * usdVes.value).toFixed(2) : '0.00',
);

async function fetchRates(force = false) {
  syncing.value = true;
  try {
    const res = await api.request<{
      usdVes: number | null;
      eurVes: number | null;
      updatedAt?: string;
      source?: string;
    }>('/exchange-rates', { method: force ? 'POST' : 'GET' });
    usdVes.value = res.usdVes;
    eurVes.value = res.eurVes;
    if (res.updatedAt) updatedAt.value = res.updatedAt;
    if (res.source) source.value = res.source;
    if (force && res.usdVes) {
      toast.success('Tasa BCV actualizada', `USD: Bs. ${res.usdVes.toFixed(2)} · EUR: Bs. ${res.eurVes?.toFixed(2) ?? '—'}`);
    }
  } catch {
    if (force) toast.warning('Sin conexión al BCV', 'Mostrando última tasa guardada.');
  } finally {
    syncing.value = false;
  }
}

let timer: ReturnType<typeof setInterval> | null = null;
onMounted(() => {
  fetchRates(false);
  timer = setInterval(() => fetchRates(false), 5 * 60 * 1000);
});
onBeforeUnmount(() => {
  if (timer) clearInterval(timer);
});
</script>

<template>
  <div class="relative">
    <div
      class="hidden md:flex items-center gap-2 px-3 py-1 rounded-full bg-surface-low border border-outline-variant text-xs hover:border-primary/50 transition-colors"
    >
      <button
        type="button"
        class="inline-flex items-center gap-2 text-left"
        title="Haz clic para abrir el conversor rápido US$ ⇄ Bs."
        @click="popoverOpen = !popoverOpen"
      >
        <span class="relative flex h-2 w-2">
          <span class="animate-ping absolute inline-flex h-full w-full rounded-full bg-primary opacity-75" />
          <span class="relative inline-flex rounded-full h-2 w-2 bg-primary" />
        </span>
        <span class="font-semibold text-on-surface">BCV</span>
        <span class="font-mono tabular-nums text-on-surface">
          US$: <strong>{{ usdVes ? `Bs. ${usdVes.toFixed(2)}` : '—' }}</strong>
        </span>
        <span class="text-outline-variant">|</span>
        <span class="font-mono tabular-nums text-on-surface-variant">
          EUR: {{ eurVes ? `Bs. ${eurVes.toFixed(2)}` : '—' }}
        </span>
      </button>

      <button
        type="button"
        class="ml-0.5 p-1 rounded-full text-on-surface-variant hover:text-primary hover:bg-primary/10 transition-colors inline-flex items-center"
        title="Sincronizar tasa BCV ahora"
        @click.stop="fetchRates(true)"
      >
        <Icon name="lucide:refresh-cw" class="w-3.5 h-3.5" :class="syncing && 'animate-spin'" />
      </button>
    </div>

    <!-- Popover interactivo: Conversor rápido US$ -> Bs. (BCV) -->
    <div
      v-if="popoverOpen"
      class="absolute right-0 mt-2 w-72 rounded-xl bg-surface-lowest border border-outline-variant shadow-lg p-4 space-y-3 z-40 text-xs"
    >
      <div class="flex items-center justify-between">
        <div class="font-semibold text-on-surface flex items-center gap-1.5">
          <Icon name="lucide:calculator" class="w-4 h-4 text-primary" />
          <span>Conversor Tasa Oficial BCV</span>
        </div>
        <button
          type="button"
          class="text-on-surface-variant hover:text-on-surface"
          @click="popoverOpen = false"
        >
          <Icon name="lucide:x" class="w-4 h-4" />
        </button>
      </div>

      <div class="grid grid-cols-2 gap-2">
        <div class="p-2.5 rounded-lg bg-surface-low border border-outline-variant">
          <div class="text-[10px] uppercase text-on-surface-variant font-semibold">Dólar BCV</div>
          <div class="mt-0.5 font-mono font-bold text-sm text-on-surface">
            Bs. {{ usdVes ? usdVes.toFixed(4) : '—' }}
          </div>
        </div>
        <div class="p-2.5 rounded-lg bg-surface-low border border-outline-variant">
          <div class="text-[10px] uppercase text-on-surface-variant font-semibold">Euro BCV</div>
          <div class="mt-0.5 font-mono font-bold text-sm text-on-surface">
            Bs. {{ eurVes ? eurVes.toFixed(4) : '—' }}
          </div>
        </div>
      </div>

      <div class="space-y-1.5">
        <label class="block text-[11px] font-medium text-on-surface-variant">Monto en Divisas (US$)</label>
        <input
          v-model.number="calcUsd"
          type="number"
          step="0.01"
          min="0"
          class="w-full rounded-lg border border-outline-variant bg-surface-low px-3 py-1.5 font-mono text-sm text-on-surface focus:outline-none focus:ring-2 focus:ring-primary"
        />
        <div class="p-2.5 rounded-lg bg-primary/10 text-primary flex items-center justify-between">
          <span class="font-medium">Equivalente en Bs.:</span>
          <span class="font-mono font-bold text-sm">Bs. {{ calcVes }}</span>
        </div>
      </div>

      <div class="flex items-center justify-between text-[10px] text-on-surface-variant pt-1 border-t border-outline-variant">
        <span>Fuente: {{ source }}</span>
        <button type="button" class="text-primary font-medium hover:underline" @click="fetchRates(true)">
          Sincronizar ahora
        </button>
      </div>
    </div>
  </div>
</template>
