<script setup lang="ts">
import { VENEZUELA_BANKS, findBankByLabelOrName } from '~/utils/venezuela-banks';

definePageMeta({ layout: 'admin', middleware: 'auth' });

const api = useApi();
const auth = useAuthStore();
const toast = useToastStore();

const loading = ref(true);
const savingBank = ref(false);
const savingBranding = ref(false);
const savingLegal = ref(false);

const bankSettingId = ref<string | null>(null);
const brandingSettingId = ref<string | null>(null);
const legalSettingId = ref<string | null>(null);

const isAdmin = computed(() => ['SUPER_ADMIN', 'ADMIN'].includes(auth.activeRole));

const bankForm = reactive({
  bank: '0156 - 100% Banco',
  accountNumber: '',
  beneficiary: '',
  taxId: '',
  paymentEmail: '',
  reservePct: 25,
  ivaPct: 16,
  dueDays: 10,
  bcvNote:
    'Monto en divisas (US$) pagadero a la tasa oficial del Banco Central de Venezuela en Bs. a la fecha de pago.',
  // Pago Móvil
  pagoMovilEnabled: true,
  pagoMovilBank: '0156 - 100% Banco',
  pagoMovilPhone: '0414-0000000',
  pagoMovilDocId: '',
  // Efectivo en Divisas (US$)
  cashUsdEnabled: true,
  cashUsdNotes: 'Recepción de divisas en efectivo en oficina de administración (con emisión de recibo de caja).',
});

const legalForm = reactive({
  entityType: 'JUNTA_CONDOMINIO',
  legalName: '',
  taxId: '',
  representativeName: '',
  representativeDoc: '',
  registryOffice: '',
  registryTomo: '',
  registryFolio: '',
  registryDate: '',
});

const brandingForm = reactive({
  logoUrl: '/logos/residencias-aracay.jpg',
  unitLabel: 'APARTAMENTO',
  primaryColor: '#1B3253',
  accentColor: '#BA8F55',
});

async function load() {
  loading.value = true;
  try {
    const res = await api.request<{ data: any[] }>('/settings');
    const list = res.data ?? [];

    const bankRow = list.find((s) => s.key === 'bank_account');
    if (bankRow) {
      bankSettingId.value = bankRow.id;
      const v = typeof bankRow.value === 'string' ? JSON.parse(bankRow.value) : (bankRow.value ?? {});
      Object.assign(bankForm, v);
      if (!bankForm.pagoMovilDocId && bankForm.taxId) bankForm.pagoMovilDocId = bankForm.taxId;
      const matchedTransfer = findBankByLabelOrName(bankForm.bank);
      if (matchedTransfer) bankForm.bank = matchedTransfer.label;
      const matchedPm = findBankByLabelOrName(bankForm.pagoMovilBank);
      if (matchedPm) bankForm.pagoMovilBank = matchedPm.label;
    }

    const brandRow = list.find((s) => s.key === 'branding');
    if (brandRow) {
      brandingSettingId.value = brandRow.id;
      const v = typeof brandRow.value === 'string' ? JSON.parse(brandRow.value) : (brandRow.value ?? {});
      Object.assign(brandingForm, v);
    }

    const legalRow = list.find((s) => s.key === 'legal_entity');
    if (legalRow) {
      legalSettingId.value = legalRow.id;
      const v = typeof legalRow.value === 'string' ? JSON.parse(legalRow.value) : (legalRow.value ?? {});
      Object.assign(legalForm, v);
    } else {
      legalForm.legalName = bankForm.beneficiary || auth.activeCondominium?.condominium_name || '';
      legalForm.taxId = bankForm.taxId || '';
    }
  } finally {
    loading.value = false;
  }
}

async function saveSetting(
  key: 'bank_account' | 'branding' | 'legal_entity',
  idRef: Ref<string | null>,
  valueObj: Record<string, any>,
  savingRef: Ref<boolean>,
  successTitle: string,
) {
  savingRef.value = true;
  try {
    if (idRef.value) {
      await api.request(`/settings/${idRef.value}`, {
        method: 'PATCH',
        body: { value: valueObj },
      });
    } else {
      const created = await api.request<any>('/settings', {
        method: 'POST',
        body: { key, value: valueObj, is_public: true },
      });
      idRef.value = created?.id ?? null;
    }
    toast.success(successTitle, 'Los recibos, correos y el código QR ya usan esta configuración.');
  } catch (err: any) {
    toast.error('No se pudo guardar', err?.data?.message || 'Verifica tus permisos de administrador.');
  } finally {
    savingRef.value = false;
  }
}

function saveBankAccount() {
  return saveSetting('bank_account', bankSettingId, { ...bankForm }, savingBank, 'Datos de cobro guardados');
}

function saveBranding() {
  return saveSetting('branding', brandingSettingId, { ...brandingForm }, savingBranding, 'Membrete guardado');
}

function saveLegalEntity() {
  return saveSetting('legal_entity', legalSettingId, { ...legalForm }, savingLegal, 'Figura jurídica guardada');
}

onMounted(load);
</script>

<template>
  <div class="space-y-6">
    <div>
      <h1 class="font-display text-2xl font-bold text-on-surface">Configuración del Condominio</h1>
      <p class="text-sm text-on-surface-variant">
        Administra los canales de cobro (Transferencia, Pago Móvil y Efectivo US$), código QR automático, reglas financieras y membrete.
      </p>
    </div>

    <div v-if="loading" class="p-8 text-center text-xs text-on-surface-variant">
      Cargando parámetros del condominio…
    </div>

    <div v-else class="grid grid-cols-1 lg:grid-cols-12 gap-6">
      <!-- Tarjeta superior completa: Figura Jurídica y Protocolización del Condominio / Edificio / Torre de Oficinas -->
      <form
        class="lg:col-span-12 rounded-xl bg-surface-lowest border border-outline-variant p-6 space-y-4"
        @submit.prevent="saveLegalEntity"
      >
        <div class="flex flex-wrap items-center justify-between gap-3 border-b border-outline-variant pb-3">
          <div class="flex items-center gap-2.5">
            <div class="h-9 w-9 rounded-full bg-primary/10 text-primary flex items-center justify-center">
              <Icon name="lucide:scale" class="w-4 h-4" />
            </div>
            <div>
              <h2 class="text-base font-semibold text-on-surface">Figura Jurídica y Protocolización del Edificio / Oficina</h2>
              <p class="text-xs text-on-surface-variant">
                Datos legales para recibos correlativos auditables, asambleas y solvencias (Ley de Propiedad Horizontal).
              </p>
            </div>
          </div>
          <span class="px-2.5 py-1 rounded-full text-[11px] font-mono bg-primary/10 text-primary border border-primary/20">
            Correlativo anual protegido: FAC / REC / GST / PAG-{{ new Date().getFullYear() }}-XXXXXX
          </span>
        </div>

        <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div>
            <label class="block text-xs font-medium text-on-surface-variant mb-1">Tipo de Figura Jurídica</label>
            <select v-model="legalForm.entityType" :disabled="!isAdmin" class="w-full rounded-lg border border-outline-variant bg-surface-low px-3 py-2 text-sm text-on-surface">
              <option value="JUNTA_CONDOMINIO">Junta de Condominio (L.P.H.)</option>
              <option value="ASOCIACION_CIVIL">Asociación Civil sin Fines de Lucro</option>
              <option value="SOCIEDAD_MERCANTIL">Administradora / Sociedad Mercantil (C.A.)</option>
              <option value="COMUNIDAD_COPROPIETARIOS">Comunidad de Copropietarios</option>
            </select>
          </div>
          <div class="sm:col-span-2">
            <label class="block text-xs font-medium text-on-surface-variant mb-1">Razón Social / Denominación Legal</label>
            <input v-model="legalForm.legalName" :disabled="!isAdmin" placeholder="ej. JUNTA DE CONDOMINIO EDIFICIO RESIDENCIAS ARACAY" class="w-full rounded-lg border border-outline-variant bg-surface-low px-3 py-2 text-sm text-on-surface" />
          </div>
          <div>
            <label class="block text-xs font-medium text-on-surface-variant mb-1">R.I.F. Jurídico (SENIAT)</label>
            <input v-model="legalForm.taxId" :disabled="!isAdmin" placeholder="J-00319467-0" class="w-full rounded-lg border border-outline-variant bg-surface-low px-3 py-2 text-sm font-mono text-on-surface" />
          </div>

          <div>
            <label class="block text-xs font-medium text-on-surface-variant mb-1">Representante Legal / Pdte. Junta</label>
            <input v-model="legalForm.representativeName" :disabled="!isAdmin" placeholder="Nombre y Apellido" class="w-full rounded-lg border border-outline-variant bg-surface-low px-3 py-2 text-sm text-on-surface" />
          </div>
          <div>
            <label class="block text-xs font-medium text-on-surface-variant mb-1">C.I. / R.I.F. Representante</label>
            <input v-model="legalForm.representativeDoc" :disabled="!isAdmin" placeholder="V-12.345.678" class="w-full rounded-lg border border-outline-variant bg-surface-low px-3 py-2 text-sm font-mono text-on-surface" />
          </div>
          <div>
            <label class="block text-xs font-medium text-on-surface-variant mb-1">Oficina de Registro Inmobiliario</label>
            <input v-model="legalForm.registryOffice" :disabled="!isAdmin" placeholder="ej. Registro Público Municipio Chacao" class="w-full rounded-lg border border-outline-variant bg-surface-low px-3 py-2 text-sm text-on-surface" />
          </div>
          <div class="grid grid-cols-3 gap-2">
            <div>
              <label class="block text-xs font-medium text-on-surface-variant mb-1">Tomo</label>
              <input v-model="legalForm.registryTomo" :disabled="!isAdmin" placeholder="14" class="w-full rounded-lg border border-outline-variant bg-surface-low px-2.5 py-2 text-sm font-mono text-on-surface" />
            </div>
            <div>
              <label class="block text-xs font-medium text-on-surface-variant mb-1">Folio</label>
              <input v-model="legalForm.registryFolio" :disabled="!isAdmin" placeholder="82" class="w-full rounded-lg border border-outline-variant bg-surface-low px-2.5 py-2 text-sm font-mono text-on-surface" />
            </div>
            <div>
              <label class="block text-xs font-medium text-on-surface-variant mb-1">Fecha</label>
              <input v-model="legalForm.registryDate" type="date" :disabled="!isAdmin" class="w-full rounded-lg border border-outline-variant bg-surface-low px-2 py-2 text-xs font-mono text-on-surface" />
            </div>
          </div>
        </div>

        <div v-if="isAdmin" class="flex justify-end pt-1">
          <UiAppButton type="submit" size="sm" :loading="savingLegal">
            <span class="inline-flex items-center gap-1.5">
              <Icon name="lucide:save" class="w-4 h-4" />
              <span>Guardar figura jurídica</span>
            </span>
          </UiAppButton>
        </div>
      </form>

      <!-- Columna izquierda (8 cols): Datos Bancarios, Pago Móvil, Efectivo US$ y Reglas -->
      <form
        class="lg:col-span-8 rounded-xl bg-surface-lowest border border-outline-variant p-6 space-y-6"
        @submit.prevent="saveBankAccount"
      >
        <!-- Bloque 1: Transferencia / Depósito -->
        <div class="space-y-4">
          <div class="flex items-center gap-2.5 border-b border-outline-variant pb-3">
            <div class="h-9 w-9 rounded-full bg-primary/10 text-primary flex items-center justify-center">
              <Icon name="lucide:landmark" class="w-4 h-4" />
            </div>
            <div>
              <h2 class="text-base font-semibold text-on-surface">Transferencia / Depósito Bancario</h2>
              <p class="text-xs text-on-surface-variant">Cuenta principal para cotejo con estado de cuenta bancario.</p>
            </div>
          </div>

          <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label class="block text-xs font-medium text-on-surface-variant mb-1">Banco</label>
              <select v-model="bankForm.bank" :disabled="!isAdmin" class="w-full rounded-lg border border-outline-variant bg-surface-low px-3 py-2 text-sm text-on-surface">
                <option v-for="b in VENEZUELA_BANKS" :key="b.code" :value="b.label">{{ b.label }}</option>
              </select>
            </div>
            <div>
              <label class="block text-xs font-medium text-on-surface-variant mb-1">Número de Cuenta (20 dígitos)</label>
              <input v-model="bankForm.accountNumber" :disabled="!isAdmin" class="w-full rounded-lg border border-outline-variant bg-surface-low px-3 py-2 text-sm font-mono text-on-surface" />
            </div>
            <div>
              <label class="block text-xs font-medium text-on-surface-variant mb-1">Titular / Beneficiario</label>
              <input v-model="bankForm.beneficiary" :disabled="!isAdmin" class="w-full rounded-lg border border-outline-variant bg-surface-low px-3 py-2 text-sm text-on-surface" />
            </div>
            <div>
              <label class="block text-xs font-medium text-on-surface-variant mb-1">R.I.F. del Condominio</label>
              <input v-model="bankForm.taxId" :disabled="!isAdmin" class="w-full rounded-lg border border-outline-variant bg-surface-low px-3 py-2 text-sm font-mono text-on-surface" />
            </div>
            <div class="sm:col-span-2">
              <label class="block text-xs font-medium text-on-surface-variant mb-1">Correo oficial para comprobantes de pago</label>
              <input v-model="bankForm.paymentEmail" type="email" :disabled="!isAdmin" class="w-full rounded-lg border border-outline-variant bg-surface-low px-3 py-2 text-sm text-on-surface" />
            </div>
          </div>
        </div>

        <!-- Bloque 2: Pago Móvil -->
        <div class="space-y-4 pt-2 border-t border-outline-variant">
          <div class="flex items-center justify-between gap-2">
            <div class="flex items-center gap-2">
              <Icon name="lucide:smartphone" class="w-4 h-4 text-primary" />
              <h3 class="text-sm font-semibold text-on-surface">Pago Móvil (Bs. a Tasa BCV)</h3>
            </div>
            <label class="inline-flex items-center gap-2 text-xs font-medium text-on-surface cursor-pointer">
              <input v-model="bankForm.pagoMovilEnabled" type="checkbox" :disabled="!isAdmin" />
              <span>Habilitado</span>
            </label>
          </div>

          <div v-if="bankForm.pagoMovilEnabled" class="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label class="block text-xs font-medium text-on-surface-variant mb-1">Banco Pago Móvil</label>
              <select v-model="bankForm.pagoMovilBank" :disabled="!isAdmin" class="w-full rounded-lg border border-outline-variant bg-surface-low px-3 py-2 text-sm text-on-surface">
                <option v-for="b in VENEZUELA_BANKS" :key="b.code" :value="b.label">{{ b.label }}</option>
              </select>
            </div>
            <div>
              <label class="block text-xs font-medium text-on-surface-variant mb-1">Teléfono</label>
              <input v-model="bankForm.pagoMovilPhone" :disabled="!isAdmin" placeholder="0414-0000000" class="w-full rounded-lg border border-outline-variant bg-surface-low px-3 py-2 text-sm font-mono text-on-surface" />
            </div>
            <div>
              <label class="block text-xs font-medium text-on-surface-variant mb-1">RIF / Cédula</label>
              <input v-model="bankForm.pagoMovilDocId" :disabled="!isAdmin" placeholder="J-00319467-0" class="w-full rounded-lg border border-outline-variant bg-surface-low px-3 py-2 text-sm font-mono text-on-surface" />
            </div>
          </div>
        </div>

        <!-- Bloque 3: Divisas en Efectivo (US$) -->
        <div class="space-y-3 pt-2 border-t border-outline-variant">
          <div class="flex items-center justify-between gap-2">
            <div class="flex items-center gap-2">
              <Icon name="lucide:banknote" class="w-4 h-4 text-primary" />
              <h3 class="text-sm font-semibold text-on-surface">Pago en Divisas en Efectivo (US$)</h3>
            </div>
            <label class="inline-flex items-center gap-2 text-xs font-medium text-on-surface cursor-pointer">
              <input v-model="bankForm.cashUsdEnabled" type="checkbox" :disabled="!isAdmin" />
              <span>Aceptar efectivo</span>
            </label>
          </div>
          <div v-if="bankForm.cashUsdEnabled">
            <label class="block text-xs font-medium text-on-surface-variant mb-1">Instrucciones / horario de recepción</label>
            <input v-model="bankForm.cashUsdNotes" :disabled="!isAdmin" class="w-full rounded-lg border border-outline-variant bg-surface-low px-3 py-2 text-sm text-on-surface" />
          </div>
        </div>

        <!-- Bloque 4: Parámetros Financieros -->
        <div class="space-y-4 pt-2 border-t border-outline-variant">
          <h3 class="text-sm font-semibold text-on-surface">Parámetros de Facturación y Tasa BCV</h3>
          <div class="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label class="block text-xs font-medium text-on-surface-variant mb-1">Fondo de Reserva (%)</label>
              <input v-model.number="bankForm.reservePct" type="number" step="0.5" min="0" max="100" :disabled="!isAdmin" class="w-full rounded-lg border border-outline-variant bg-surface-low px-3 py-2 text-sm font-mono text-on-surface" />
            </div>
            <div>
              <label class="block text-xs font-medium text-on-surface-variant mb-1">IVA (%)</label>
              <input v-model.number="bankForm.ivaPct" type="number" step="0.5" min="0" max="100" :disabled="!isAdmin" class="w-full rounded-lg border border-outline-variant bg-surface-low px-3 py-2 text-sm font-mono text-on-surface" />
            </div>
            <div>
              <label class="block text-xs font-medium text-on-surface-variant mb-1">Días de vencimiento</label>
              <input v-model.number="bankForm.dueDays" type="number" min="1" max="60" :disabled="!isAdmin" class="w-full rounded-lg border border-outline-variant bg-surface-low px-3 py-2 text-sm font-mono text-on-surface" />
            </div>
            <div class="sm:col-span-3">
              <label class="block text-xs font-medium text-on-surface-variant mb-1">Nota legal de tasa BCV (pie del recibo)</label>
              <textarea v-model="bankForm.bcvNote" rows="2" :disabled="!isAdmin" class="w-full rounded-lg border border-outline-variant bg-surface-low px-3 py-2 text-sm text-on-surface" />
            </div>
          </div>
        </div>

        <div v-if="isAdmin" class="flex justify-end pt-2">
          <UiAppButton type="submit" :loading="savingBank">
            <span class="inline-flex items-center gap-1.5">
              <Icon name="lucide:save" class="w-4 h-4" />
              <span>Guardar canales de cobro</span>
            </span>
          </UiAppButton>
        </div>
      </form>

      <!-- Columna derecha (4 cols): Código QR en vivo + Identidad Visual -->
      <div class="lg:col-span-4 space-y-6">
        <UiPaymentQrCard
          :bank="bankForm.bank"
          :account-number="bankForm.accountNumber"
          :beneficiary="bankForm.beneficiary"
          :tax-id="bankForm.taxId"
          :payment-email="bankForm.paymentEmail"
          :pago-movil-enabled="bankForm.pagoMovilEnabled"
          :pago-movil-bank="bankForm.pagoMovilBank"
          :pago-movil-phone="bankForm.pagoMovilPhone"
          :pago-movil-doc-id="bankForm.pagoMovilDocId"
          :cash-usd-enabled="bankForm.cashUsdEnabled"
          :cash-usd-notes="bankForm.cashUsdNotes"
        />

        <form
          class="rounded-xl bg-surface-lowest border border-outline-variant p-5 space-y-4"
          @submit.prevent="saveBranding"
        >
          <div class="flex items-center gap-2 border-b border-outline-variant pb-3">
            <div class="h-8 w-8 rounded-full bg-primary/10 text-primary flex items-center justify-center">
              <Icon name="lucide:palette" class="w-4 h-4" />
            </div>
            <div>
              <h3 class="text-sm font-semibold text-on-surface">Identidad y Membrete</h3>
              <p class="text-[11px] text-on-surface-variant">Logo y etiqueta en recibos PDF.</p>
            </div>
          </div>

          <div class="p-3 rounded-lg bg-surface-low border border-outline-variant flex items-center gap-3">
            <img
              v-if="brandingForm.logoUrl"
              :src="brandingForm.logoUrl"
              alt="Logo del condominio"
              class="h-14 w-14 rounded-lg object-contain bg-white p-1 border border-outline-variant shrink-0"
            />
            <div class="min-w-0">
              <div class="text-xs font-semibold text-on-surface">Logo institucional</div>
              <div class="text-[11px] text-on-surface-variant truncate">{{ brandingForm.logoUrl || 'Sin logo' }}</div>
            </div>
          </div>

          <div>
            <label class="block text-xs font-medium text-on-surface-variant mb-1">Etiqueta de Unidad</label>
            <select v-model="brandingForm.unitLabel" :disabled="!isAdmin" class="w-full rounded-lg border border-outline-variant bg-surface-low px-3 py-2 text-sm text-on-surface">
              <option value="APARTAMENTO">APARTAMENTO</option>
              <option value="OFICINA">OFICINA</option>
              <option value="LOCAL">LOCAL COMERCIAL</option>
              <option value="CASA">CASA / QUINTA</option>
            </select>
          </div>

          <div class="grid grid-cols-2 gap-3">
            <div>
              <label class="block text-xs font-medium text-on-surface-variant mb-1">Primario</label>
              <div class="flex items-center gap-2">
                <input v-model="brandingForm.primaryColor" type="color" :disabled="!isAdmin" class="h-8 w-9 rounded border border-outline-variant cursor-pointer" />
                <span class="text-xs font-mono text-on-surface-variant">{{ brandingForm.primaryColor }}</span>
              </div>
            </div>
            <div>
              <label class="block text-xs font-medium text-on-surface-variant mb-1">Acento</label>
              <div class="flex items-center gap-2">
                <input v-model="brandingForm.accentColor" type="color" :disabled="!isAdmin" class="h-8 w-9 rounded border border-outline-variant cursor-pointer" />
                <span class="text-xs font-mono text-on-surface-variant">{{ brandingForm.accentColor }}</span>
              </div>
            </div>
          </div>

          <UiAppButton v-if="isAdmin" type="submit" variant="secondary" :loading="savingBranding" class="w-full">
            <span class="inline-flex items-center gap-1.5">
              <Icon name="lucide:save" class="w-4 h-4" />
              <span>Guardar identidad</span>
            </span>
          </UiAppButton>
        </form>
      </div>
    </div>
  </div>
</template>
