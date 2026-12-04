<script setup lang="ts">
const props = defineProps<{ unitId: string | null }>();
const emit = defineEmits<{ close: [] }>();

const api = useApi();
const auth = useAuthStore();
const toast = useToastStore();
const loading = ref(false);
const sendingEmail = ref(false);
const receipt = ref<any | null>(null);

const isAdmin = computed(() => ['SUPER_ADMIN', 'ADMIN'].includes(auth.activeRole));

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

function printPdf() {
  if (import.meta.client) {
    window.print();
    toast.info('Vista de impresión / PDF lista', 'Selecciona "Guardar como PDF" para descargar.');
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
  const lines = [
    `"${r.condominium.name} / RIF: ${r.condominium.taxId}"`,
    `"DIRECCIÓN: ${r.condominium.address}. ${r.condominium.city}"`,
    `"RELACIÓN DE GASTOS DE CONDOMINIO","${r.periodLabel}"`,
    `"${r.condominium.unitLabel}","${r.unit.code}","PERÍODO","${r.issueDate}"`,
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
  a.download = `recibo-${r.unit.code}-${r.issueDate}.csv`;
  a.click();
  URL.revokeObjectURL(url);
  toast.success('Excel / CSV descargado', `Recibo de ${r.unit.code} exportado.`);
}

watch(() => props.unitId, load, { immediate: true });
</script>

<template>
  <div v-if="unitId" class="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4 overflow-y-auto">
    <div class="w-full max-w-3xl rounded-lg bg-white text-[#191C1E] shadow-2xl border border-gray-300 overflow-hidden my-6">
      <!-- Barra superior de acciones (no se imprime) -->
      <div class="print:hidden px-5 py-3 bg-[#F2F4F7] border-b border-gray-300 flex flex-wrap items-center justify-between gap-2">
        <div class="text-sm font-semibold text-[#191C1E]">Recibo de Condominio — Vista Previa</div>
        <div class="flex items-center gap-2">
          <UiAppButton v-if="isAdmin" size="sm" :loading="sendingEmail" @click="sendByEmail">
            <span class="inline-flex items-center gap-1.5"><Icon name="lucide:mail" class="w-4 h-4" /><span>Enviar por correo</span></span>
          </UiAppButton>
          <UiAppButton size="sm" variant="secondary" @click="printPdf">Imprimir / PDF</UiAppButton>
          <UiAppButton size="sm" variant="secondary" @click="exportCsv">Exportar CSV</UiAppButton>
          <button type="button" class="p-1 text-gray-600 hover:text-black inline-flex items-center" aria-label="Cerrar" @click="emit('close')"><Icon name="lucide:x" class="w-5 h-5" /></button>
        </div>
      </div>

      <div v-if="loading" class="p-12 text-center text-sm text-gray-500">Generando recibo…</div>

      <div v-else-if="receipt" class="p-8 space-y-5 text-xs">
        <!-- Encabezado con Logo -->
        <div class="flex justify-between items-start gap-4 border-b-2 border-[#1B3253] pb-4">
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
          <div class="w-56 space-y-1.5 shrink-0">
            <div class="grid grid-cols-2 border border-gray-700">
              <div class="font-bold px-2 py-1 bg-gray-100 border-r border-gray-700">PERÍODO</div>
              <div class="px-2 py-1 text-right font-mono">{{ receipt.issueDate }}</div>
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
          <div class="col-span-6 border border-gray-700">
            <div class="text-center font-bold bg-gray-100 border-b border-gray-700 py-0.5">PROPIETARIO</div>
            <div class="text-center font-semibold py-1 px-2">{{ receipt.unit.ownerName }}</div>
          </div>
          <div class="col-span-3 border border-gray-700">
            <div class="text-center font-bold bg-gray-100 border-b border-gray-700 py-0.5">
              {{ receipt.condominium.unitLabel }}
            </div>
            <div class="text-center font-mono font-semibold py-1">{{ receipt.unit.code }}</div>
          </div>
          <div class="col-span-3 border border-gray-700">
            <div class="text-center font-bold bg-gray-100 border-b border-gray-700 py-0.5">C.I. / R.I.F.</div>
            <div class="text-center font-mono py-1">{{ receipt.unit.ownerDoc }}</div>
          </div>
        </div>

        <!-- Tabla de Gastos Comunes (Formato Aracay 4 columnas) -->
        <div>
          <div class="font-bold uppercase mb-1 text-[#1B3253]">
            DESCRIPCIÓN DE GASTOS COMUNES — {{ receipt.periodLabel }}
          </div>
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

        <!-- Resumen Dual US$ / Bs. (Tasa Oficial BCV) -->
        <div class="rounded border-2 border-[#1B3253] bg-[#F8FAFC] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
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
        <div class="rounded border border-gray-300 bg-gray-50 p-3 space-y-1 text-[11px] text-gray-700">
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
</template>
