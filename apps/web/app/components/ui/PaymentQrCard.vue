<script setup lang="ts">
import QRCode from 'qrcode';

const props = defineProps<{
  bank: string;
  accountNumber: string;
  beneficiary: string;
  taxId: string;
  paymentEmail?: string;
  pagoMovilEnabled?: boolean;
  pagoMovilBank?: string;
  pagoMovilPhone?: string;
  pagoMovilDocId?: string;
  cashUsdEnabled?: boolean;
  cashUsdNotes?: string;
  compact?: boolean;
  amountUsd?: string;
  amountVes?: string;
}>();

const toast = useToastStore();
const mode = ref<'pago_movil' | 'transfer'>(props.pagoMovilEnabled ? 'pago_movil' : 'transfer');
const qrDataUrl = ref<string>('');

const qrText = computed(() => {
  if (mode.value === 'pago_movil' && props.pagoMovilEnabled) {
    const lines = [
      `PAGO MOVIL - ${props.beneficiary || 'CONDOMINIO'}`,
      `Banco: ${props.pagoMovilBank || props.bank}`,
      `Telefono: ${props.pagoMovilPhone || ''}`,
      `RIF/CI: ${props.pagoMovilDocId || props.taxId}`,
    ];
    if (props.amountVes) lines.push(`Monto Ref: Bs. ${props.amountVes}`);
    if (props.paymentEmail) lines.push(`Comprobante: ${props.paymentEmail}`);
    return lines.join('\n');
  }
  const lines = [
    `TRANSFERENCIA - ${props.beneficiary || 'CONDOMINIO'}`,
    `Banco: ${props.bank}`,
    `Cuenta: ${props.accountNumber}`,
    `RIF: ${props.taxId}`,
  ];
  if (props.amountUsd) lines.push(`Monto Ref: US$ ${props.amountUsd}`);
  if (props.paymentEmail) lines.push(`Comprobante: ${props.paymentEmail}`);
  return lines.join('\n');
});

async function renderQr() {
  if (!import.meta.client) return;
  try {
    qrDataUrl.value = await QRCode.toDataURL(qrText.value, {
      width: props.compact ? 140 : 220,
      margin: 1,
      color: { dark: '#1B3253', light: '#FFFFFF' },
    });
  } catch {
    qrDataUrl.value = '';
  }
}

function downloadQr() {
  if (!qrDataUrl.value || !import.meta.client) return;
  const a = document.createElement('a');
  a.href = qrDataUrl.value;
  a.download = `qr-${mode.value}-${(props.taxId || 'condominio').replace(/[^a-zA-Z0-9]/g, '')}.png`;
  a.click();
  toast.success('QR descargado', 'Imagen PNG lista para imprimir o compartir por WhatsApp.');
}

async function copyText() {
  if (!import.meta.client) return;
  try {
    await navigator.clipboard.writeText(qrText.value);
    toast.success('Datos copiados', 'Información de pago copiada al portapapeles.');
  } catch {
    toast.warning('No se pudo copiar', 'Copia manualmente los datos mostrados.');
  }
}

watch([qrText, () => props.compact], renderQr, { immediate: true });
watch(
  () => props.pagoMovilEnabled,
  (enabled) => {
    if (!enabled && mode.value === 'pago_movil') mode.value = 'transfer';
  },
);
</script>

<template>
  <div v-if="compact" class="flex items-center gap-3 p-2.5 rounded border border-gray-300 bg-white">
    <img v-if="qrDataUrl" :src="qrDataUrl" alt="QR de Pago" class="h-24 w-24 shrink-0" />
    <div class="text-[10px] leading-snug text-gray-700 space-y-0.5">
      <div class="font-bold text-[#1B3253] uppercase">Escanea para pagar</div>
      <div v-if="pagoMovilEnabled">
        <strong>Pago Móvil:</strong> {{ pagoMovilBank || bank }} · {{ pagoMovilPhone }} · {{ pagoMovilDocId || taxId }}
      </div>
      <div><strong>Transferencia:</strong> {{ bank }} · {{ accountNumber }}</div>
      <div v-if="cashUsdEnabled"><strong>Efectivo US$:</strong> {{ cashUsdNotes || 'Aceptado en oficina de administración' }}</div>
    </div>
  </div>

  <div v-else class="rounded-xl bg-surface-lowest border border-outline-variant p-5 space-y-4">
    <div class="flex items-center justify-between gap-2">
      <div class="flex items-center gap-2">
        <div class="h-8 w-8 rounded-full bg-primary/10 text-primary flex items-center justify-center">
          <Icon name="lucide:qr-code" class="w-4 h-4" />
        </div>
        <div>
          <h3 class="text-sm font-semibold text-on-surface">Código QR de Cobro</h3>
          <p class="text-[11px] text-on-surface-variant">Se actualiza en tiempo real con tus datos bancarios.</p>
        </div>
      </div>
    </div>

    <div class="flex gap-1 bg-surface-low p-1 rounded-lg border border-outline-variant text-xs">
      <button
        v-if="pagoMovilEnabled"
        type="button"
        class="flex-1 py-1.5 rounded-md font-medium transition-colors"
        :class="mode === 'pago_movil' ? 'bg-primary text-primary-on' : 'text-on-surface-variant hover:text-on-surface'"
        @click="mode = 'pago_movil'"
      >
        Pago Móvil
      </button>
      <button
        type="button"
        class="flex-1 py-1.5 rounded-md font-medium transition-colors"
        :class="mode === 'transfer' ? 'bg-primary text-primary-on' : 'text-on-surface-variant hover:text-on-surface'"
        @click="mode = 'transfer'"
      >
        Transferencia
      </button>
    </div>

    <div class="flex flex-col items-center justify-center p-4 rounded-xl bg-white border border-outline-variant">
      <img v-if="qrDataUrl" :src="qrDataUrl" alt="Código QR Bancario" class="w-44 h-44 object-contain" />
      <div v-else class="h-44 flex items-center text-xs text-on-surface-variant">Generando QR…</div>
      <div class="mt-3 w-full rounded-lg bg-[#F8FAFC] border border-gray-200 p-2.5 text-[11px] text-[#1B3253] space-y-1">
        <div class="text-[10px] font-bold uppercase tracking-wider text-[#BA8F55] text-center">
          {{ mode === 'pago_movil' ? 'Datos para captura · Pago Móvil' : 'Datos para captura · Transferencia' }}
        </div>
        <div class="flex justify-between gap-2">
          <span class="text-gray-500">Banco:</span>
          <span class="font-semibold text-right truncate">{{ mode === 'pago_movil' ? (pagoMovilBank || bank) : bank }}</span>
        </div>
        <div class="flex justify-between gap-2">
          <span class="text-gray-500">{{ mode === 'pago_movil' ? 'Teléfono:' : 'Cuenta:' }}</span>
          <span class="font-mono font-bold text-right">{{ mode === 'pago_movil' ? (pagoMovilPhone || '—') : (accountNumber || '—') }}</span>
        </div>
        <div class="flex justify-between gap-2">
          <span class="text-gray-500">RIF / C.I.:</span>
          <span class="font-mono font-semibold text-right">{{ mode === 'pago_movil' ? (pagoMovilDocId || taxId) : taxId }}</span>
        </div>
      </div>
    </div>

    <div class="grid grid-cols-2 gap-2">
      <UiAppButton type="button" size="sm" variant="secondary" @click="downloadQr">
        <span class="inline-flex items-center gap-1.5">
          <Icon name="lucide:download" class="w-3.5 h-3.5" />
          <span>Descargar PNG</span>
        </span>
      </UiAppButton>
      <UiAppButton type="button" size="sm" variant="ghost" @click="copyText">
        <span class="inline-flex items-center gap-1.5">
          <Icon name="lucide:copy" class="w-3.5 h-3.5" />
          <span>Copiar datos</span>
        </span>
      </UiAppButton>
    </div>
  </div>
</template>
