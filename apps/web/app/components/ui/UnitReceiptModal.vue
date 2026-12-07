<script setup lang="ts">
const props = defineProps<{ unitId: string | null }>();
const emit = defineEmits<{ close: [] }>();

const api = useApi();
const auth = useAuthStore();
const toast = useToastStore();
const { downloadReceiptPdf, formatReceiptDate } = useReceiptPdf();

const loading = ref(false);
const downloadingPdf = ref(false);
const sendingEmail = ref(false);
const receipt = ref<any | null>(null);

const isAdmin = computed(() => ['SUPER_ADMIN', 'ADMIN'].includes(auth.activeRole));
const formattedIssueDate = computed(() => formatReceiptDate(receipt.value?.issueDate));

function onKeydown(e: KeyboardEvent) {
  if (e.key === 'Escape' && props.unitId) {
    e.preventDefault();
    emit('close');
  }
}

onMounted(() => {
  if (import.meta.client) {
    window.addEventListener('keydown', onKeydown);
  }
});

onBeforeUnmount(() => {
  if (import.meta.client) {
    window.removeEventListener('keydown', onKeydown);
  }
});

async function load() {
  if (!props.unitId) return;
  loading.value = true;
  try {
    receipt.value = await api.request(`/receipts/${props.unitId}`);
  } catch (err: any) {
    toast.error('Error cargando recibo', err?.data?.message || 'No se pudo generar el recibo.');
    emit('close');
  } finally {
    loading.value = false;
  }
}

function formatAmount(val: string | number, isCredit = false) {
  const n = Number(val || 0);
  if (isCredit || n < 0) return `(${Math.abs(n).toFixed(2)})`;
  return n.toFixed(2);
}

async function downloadPdf() {
  if (!receipt.value || !import.meta.client) return;
  downloadingPdf.value = true;
  try {
    await downloadReceiptPdf(receipt.value);
    toast.success('PDF nativo descargado', `Recibo tamaño Carta de ${receipt.value.unit.code} generado.`);
  } catch (err: any) {
    toast.error('Error generando PDF', err?.message || 'No se pudo generar el archivo PDF.');
  } finally {
    downloadingPdf.value = false;
  }
}

async function sendByEmail() {
  if (!receipt.value) return;
  if (!receipt.value.unit?.ownerEmail) {
    toast.warning('Sin correo', 'Esta unidad no tiene un correo electrónico de propietario registrado.');
    return;
  }
  sendingEmail.value = true;
  try {
    const res = await api.request<any>('/email-dispatches', {
      method: 'POST',
      body: {
        template_type: 'RECEIPT',
        unit_id: receipt.value.unit.id,
      },
    });
    if (res.queuedCount > 0) {
      toast.success('Recibo encolado para envío', `Enviando a ${receipt.value.unit.ownerEmail}.`);
    } else {
      toast.warning('No enviado', res.skipped?.[0]?.reason || 'Verifica el correo del propietario.');
    }
  } catch (err: any) {
    toast.error('Error al enviar correo', err?.data?.message || 'No se pudo encolar el envío.');
  } finally {
    sendingEmail.value = false;
  }
}

function exportCsv() {
  if (!receipt.value || !import.meta.client) return;
  const r = receipt.value;
  const cleanDate = formatReceiptDate(r.issueDate);
  const lines = [
    `"${r.condominium.name} / RIF: ${r.condominium.taxId}"`,
    `"DIRECCIÓN: ${r.condominium.address}. ${r.condominium.city}"`,
    `"RELACIÓN DE GASTOS DE CONDOMINIO","${r.periodLabel}"`,
    `"${r.condominium.unitLabel}","${r.unit.code}","PERÍODO","${cleanDate}"`,
    `"PROPIETARIO","${r.unit.ownerName}","C.I. / RIF","${r.unit.ownerDoc}","ALÍCUOTA","${r.unit.aliquotDecimal} (${r.unit.aliquot}%)"`,
    '',
    '"N°","DESCRIPCIÓN DE GASTOS COMUNES","MONTO (US$)","MONTO POR ALÍCUOTA (US$)"',
    ...r.commonExpenses.map(
      (e: any) => `${e.number},"${e.description}",${e.amount},${e.aliquotAmount}`,
    ),
    `"","TOTAL GASTOS COMUNES",${r.subtotalCommonExpenses},${r.subtotalCommonQuota}`,
    `"","FONDO DE RESERVA (${r.condominium.reservePct}%)",${r.reserveAmount},${r.reserveQuota}`,
    `"","TOTAL FONDO Y GASTOS COMUNES",${r.totalCommonExpenses},${r.commonQuota}`,
    '',
    `"TOTAL A PAGAR (US$)",${r.totalToPayUsd}`,
    `"EQUIVALENTE EN Bs. (TASA BCV ${r.bcvRate})",${r.totalToPayVes}`,
  ];
  const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `recibo-${r.unit.code}-${cleanDate}.csv`;
  a.click();
  URL.revokeObjectURL(url);
  toast.success('Excel / CSV descargado', `Recibo de ${r.unit.code} exportado.`);
}

watch(() => props.unitId, load, { immediate: true });
</script>

<template>
  <div
    v-if="unitId"
    class="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-3 sm:p-4"
    @click.self="emit('close')"
  >
    <div
      class="w-full max-w-3xl max-h-[92vh] flex flex-col rounded-lg bg-white text-[#191C1E] shadow-2xl border border-gray-300 overflow-hidden"
    >
      <!-- Barra superior fija de acciones (siempre visible en cualquier pantalla) -->
      <div class="shrink-0 px-4 sm:px-5 py-3 bg-[#F2F4F7] border-b border-gray-300 flex flex-wrap items-center justify-between gap-2">
        <div class="text-sm font-semibold text-[#191C1E]">
          Recibo de Condominio — Vista Previa
          <span class="hidden sm:inline text-xs font-normal text-gray-500 ml-1">(Esc para cerrar)</span>
        </div>
        <div class="flex flex-wrap items-center gap-2">
          <UiAppButton v-if="isAdmin" size="sm" :loading="sendingEmail" @click="sendByEmail">
            <span class="inline-flex items-center gap-1.5"><Icon name="lucide:mail" class="w-4 h-4" /><span>Enviar por correo</span></span>
          </UiAppButton>
          <UiAppButton size="sm" variant="secondary" :loading="downloadingPdf" :disabled="!receipt" @click="downloadPdf">
            <span class="inline-flex items-center gap-1.5"><Icon name="lucide:file-down" class="w-4 h-4" /><span>Descargar PDF</span></span>
          </UiAppButton>
          <UiAppButton size="sm" variant="secondary" :disabled="!receipt" @click="exportCsv">Exportar CSV</UiAppButton>
          <button
            type="button"
            class="p-1.5 rounded text-gray-600 hover:text-black hover:bg-gray-200 inline-flex items-center"
            aria-label="Cerrar (Esc)"
            title="Cerrar (Esc)"
            @click="emit('close')"
          >
            <Icon name="lucide:x" class="w-5 h-5" />
          </button>
        </div>
      </div>

      <!-- Cuerpo con scroll vertical interno -->
      <div class="flex-1 overflow-y-auto relative">
        <div v-if="loading" class="p-12 text-center text-sm text-gray-500">Generando recibo…</div>

        <div v-else-if="receipt" class="relative p-6 sm:p-8 space-y-5 text-xs">
          <!-- Marca de agua sutil con el logotipo del condominio -->
          <div
            v-if="receipt.condominium.logoUrl"
            class="pointer-events-none select-none absolute inset-0 flex items-center justify-center overflow-hidden"
            aria-hidden="true"
          >
            <img
              :src="receipt.condominium.logoUrl"
              alt=""
              class="w-72 max-w-[60%] object-contain opacity-[0.09] grayscale"
            />
          </div>

          <div class="relative z-10 space-y-5">
            <!-- Encabezado con Logo -->
            <div class="flex flex-col sm:flex-row justify-between items-start gap-4 border-b-2 border-[#1B3253] pb-4">
              <div class="flex items-start gap-3">
                <img
                  v-if="receipt.condominium.logoUrl"
                  :src="receipt.condominium.logoUrl"
                  :alt="receipt.condominium.name"
                  class="h-16 w-16 object-contain shrink-0"
                />
                <div>
                  <div class="font-bold text-sm uppercase text-[#1B3253]">
                    {{ receipt.condominium.name }}
                  </div>
                  <div class="font-mono text-[11px] font-semibold">R.I.F.: {{ receipt.condominium.taxId }}</div>
                  <div class="text-[11px] text-gray-700">{{ receipt.condominium.address }} · {{ receipt.condominium.city }}</div>
                  <div class="font-bold mt-2 uppercase tracking-wide text-[#1B3253]">
                    RELACIÓN DE GASTOS DE CONDOMINIO
                  </div>
                </div>
              </div>
              <div class="w-full sm:w-56 space-y-1.5 shrink-0">
                <div class="grid grid-cols-2 border border-gray-700">
                  <div class="font-bold px-2 py-1 bg-gray-100 border-r border-gray-700">PERÍODO</div>
                  <div class="px-2 py-1 text-right font-mono">{{ formattedIssueDate }}</div>
                </div>
                <div class="grid grid-cols-2 border border-gray-700">
                  <div class="font-bold px-2 py-1 bg-gray-100 border-r border-gray-700">ALÍCUOTA</div>
                  <div class="px-2 py-1 text-right font-mono font-semibold">
                    {{ receipt.unit.aliquotDecimal }}
                  </div>
                </div>
              </div>
            </div>

            <!-- Propietario / Apartamento / C.I. -->
            <div class="grid grid-cols-12 gap-2">
              <div class="col-span-12 sm:col-span-6 border border-gray-700">
                <div class="text-center font-bold bg-gray-100 border-b border-gray-700 py-0.5">PROPIETARIO</div>
                <div class="text-center font-semibold py-1 px-2">{{ receipt.unit.ownerName }}</div>
              </div>
              <div class="col-span-6 sm:col-span-3 border border-gray-700">
                <div class="text-center font-bold bg-gray-100 border-b border-gray-700 py-0.5">
                  {{ receipt.condominium.unitLabel }}
                </div>
                <div class="text-center font-mono font-semibold py-1">{{ receipt.unit.code }}</div>
              </div>
              <div class="col-span-6 sm:col-span-3 border border-gray-700">
                <div class="text-center font-bold bg-gray-100 border-b border-gray-700 py-0.5">C.I. / R.I.F.</div>
                <div class="text-center font-mono py-1">{{ receipt.unit.ownerDoc }}</div>
              </div>
            </div>

            <!-- Tabla de Gastos Comunes (Formato Aracay 4 columnas) -->
            <div>
              <div class="font-bold uppercase mb-1 text-[#1B3253]">
                DESCRIPCIÓN DE GASTOS COMUNES — {{ receipt.periodLabel }}
              </div>
              <div class="overflow-x-auto">
                <table class="w-full border-collapse">
                  <thead>
                    <tr class="border border-gray-700 bg-[#1B3253] text-white">
                      <th class="text-center px-2 py-1.5 w-10">N°</th>
                      <th class="text-left px-2 py-1.5">DESCRIPCIÓN</th>
                      <th class="text-right px-2 py-1.5 w-28">MONTO (US$)</th>
                      <th class="text-right px-2 py-1.5 w-36">MONTO ALÍCUOTA (US$)</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr
                      v-for="item in receipt.commonExpenses"
                      :key="item.number"
                      class="border-b border-gray-200"
                      :class="item.isCredit && 'text-red-700 font-medium'"
                    >
                      <td class="px-2 py-1 text-center font-mono">{{ item.number }}</td>
                      <td class="px-2 py-1">{{ item.description }}</td>
                      <td class="px-2 py-1 text-right font-mono">{{ formatAmount(item.amount, item.isCredit) }}</td>
                      <td class="px-2 py-1 text-right font-mono">{{ formatAmount(item.aliquotAmount, item.isCredit) }}</td>
                    </tr>
                    <tr class="border-t border-gray-700 font-bold bg-gray-50">
                      <td colspan="2" class="px-2 py-1.5">TOTAL GASTOS COMUNES</td>
                      <td class="px-2 py-1.5 text-right font-mono">{{ receipt.subtotalCommonExpenses }}</td>
                      <td class="px-2 py-1.5 text-right font-mono">{{ receipt.subtotalCommonQuota }}</td>
                    </tr>
                    <tr class="border-b border-gray-300 font-medium">
                      <td colspan="2" class="px-2 py-1.5">FONDO DE RESERVA ({{ receipt.condominium.reservePct }}%)</td>
                      <td class="px-2 py-1.5 text-right font-mono">{{ receipt.reserveAmount }}</td>
                      <td class="px-2 py-1.5 text-right font-mono">{{ receipt.reserveQuota }}</td>
                    </tr>
                    <tr class="border-t-2 border-b-2 border-[#1B3253] font-bold bg-[#EEF2F7]">
                      <td colspan="2" class="px-2 py-1.5">TOTAL FONDO Y GASTOS COMUNES</td>
                      <td class="px-2 py-1.5 text-right font-mono">{{ receipt.totalCommonExpenses }}</td>
                      <td class="px-2 py-1.5 text-right font-mono">{{ receipt.commonQuota }}</td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </div>

            <!-- Resumen Dual US$ / Bs. (Tasa Oficial BCV) -->
            <div class="rounded border-2 border-[#1B3253] bg-[#F8FAFC]/90 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <div class="text-[11px] font-bold uppercase text-[#1B3253]">A USTED LE CORRESPONDE PAGAR</div>
                <div class="text-[11px] text-gray-600 mt-0.5">
                  Cuota Parte por Alícuota ({{ receipt.unit.aliquot }}%)
                  <span v-if="Number(receipt.nonCommon.total) > 0"> + Cargos Individuales (US$ {{ receipt.nonCommon.total }})</span>
                </div>
              </div>
              <div class="text-right">
                <div class="text-lg font-mono font-bold text-[#1B3253]">US$ {{ receipt.totalToPayUsd }}</div>
                <div class="text-xs font-mono font-semibold text-[#BA8F55]">
                  Equiv. Bs. {{ receipt.totalToPayVes }} (Tasa BCV: {{ receipt.bcvRate }})
                </div>
              </div>
            </div>

            <!-- Condiciones y Datos para el Pago -->
            <div class="rounded border border-gray-300 bg-gray-50/90 p-3 space-y-1 text-[11px] text-gray-700">
              <div class="font-bold text-[#1B3253] uppercase">CONDICIONES Y DATOS PARA EL PAGO</div>
              <div>• {{ receipt.condominium.bcvNote }}</div>
              <div>
                • Depósito o transferencia en <strong>{{ receipt.condominium.bank }}</strong>
                N°: <span class="font-mono font-semibold">{{ receipt.condominium.accountNumber }}</span>
              </div>
              <div>
                • A nombre de: <strong>{{ receipt.condominium.beneficiary }}</strong> / RIF:
                <span class="font-mono">{{ receipt.condominium.taxId }}</span>
              </div>
              <div>
                • Enviar comprobante de pago al correo: <strong>{{ receipt.condominium.paymentEmail }}</strong>
              </div>
              <div class="pt-2">
                <UiPaymentQrCard
                  compact
                  :bank="receipt.condominium.bank"
                  :account-number="receipt.condominium.accountNumber"
                  :beneficiary="receipt.condominium.beneficiary"
                  :tax-id="receipt.condominium.taxId"
                  :payment-email="receipt.condominium.paymentEmail"
                  :pago-movil-enabled="receipt.condominium.pagoMovilEnabled"
                  :pago-movil-bank="receipt.condominium.pagoMovilBank"
                  :pago-movil-phone="receipt.condominium.pagoMovilPhone"
                  :pago-movil-doc-id="receipt.condominium.pagoMovilDocId"
                  :cash-usd-enabled="receipt.condominium.cashUsdEnabled"
                  :cash-usd-notes="receipt.condominium.cashUsdNotes"
                  :amount-usd="receipt.totalToPayUsd"
                  :amount-ves="receipt.totalToPayVes"
                />
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>
