<script setup lang="ts">
definePageMeta({ layout: 'admin', middleware: 'auth' });

const api = useApi();
const auth = useAuthStore();
const toast = useToastStore();

const loading = ref(true);
const savingBank = ref(false);
const savingBranding = ref(false);

const bankSettingId = ref<string | null>(null);
const brandingSettingId = ref<string | null>(null);

const isAdmin = computed(() => ['SUPER_ADMIN', 'ADMIN'].includes(auth.activeRole));

const bankForm = reactive({
  bank: '100% Banco',
  accountNumber: '',
  beneficiary: '',
  taxId: '',
  paymentEmail: '',
  reservePct: 25,
  ivaPct: 16,
  dueDays: 10,
  bcvNote:
    'Monto en divisas (US$) pagadero a la tasa oficial del Banco Central de Venezuela en Bs. a la fecha de pago.',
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
    }

    const brandRow = list.find((s) => s.key === 'branding');
    if (brandRow) {
      brandingSettingId.value = brandRow.id;
      const v = typeof brandRow.value === 'string' ? JSON.parse(brandRow.value) : (brandRow.value ?? {});
      Object.assign(brandingForm, v);
    }
  } finally {
    loading.value = false;
  }
}

async function saveSetting(
  key: 'bank_account' | 'branding',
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
    toast.success(successTitle, 'Los recibos y correos usarán esta configuración inmediatamente.');
  } catch (err: any) {
    toast.error('No se pudo guardar', err?.data?.message || 'Verifica tus permisos de administrador.');
  } finally {
    savingRef.value = false;
  }
}

onMounted(load);
</script>

<template>
  <div class="space-y-6">
    <div>
      <h1 class="font-display text-2xl font-bold text-on-surface">Configuración del Condominio</h1>
      <p class="text-sm text-on-surface-variant">
        Define los datos bancarios, reglas financieras (Fondo de Reserva e IVA) y el membrete que aparecen en los recibos PDF y correos.
      </p>
    </div>

    <div v-if="loading" class="p-8 text-center text-xs text-on-surface-variant">
      Cargando parámetros del condominio…
    </div>

    <div v-else class="grid grid-cols-1 lg:grid-cols-3 gap-6">
      <!-- Tarjeta 1: Datos Bancarios y Financieros (bank_account) -->
      <form
        class="lg:col-span-2 rounded-xl bg-surface-lowest border border-outline-variant p-6 space-y-5"
        @submit.prevent="
          saveSetting('bank_account', bankSettingId, { ...bankForm }, savingBank, 'Datos bancarios guardados')
        "
      >
        <div class="flex items-start justify-between gap-3 border-b border-outline-variant pb-4">
          <div class="flex items-center gap-2.5">
            <div class="h-9 w-9 rounded-full bg-primary/10 text-primary flex items-center justify-center">
              <Icon name="lucide:landmark" class="w-4 h-4" />
            </div>
            <div>
              <h2 class="text-base font-semibold text-on-surface">Datos Bancarios y Parámetros Financieros</h2>
              <p class="text-xs text-on-surface-variant">
                Se imprimen en el pie de cada recibo de condominio y en los avisos de cobro por correo.
              </p>
            </div>
          </div>
        </div>

        <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label class="block text-xs font-medium text-on-surface-variant mb-1">Banco</label>
            <input
              v-model="bankForm.bank"
              :disabled="!isAdmin"
              class="w-full rounded-lg border border-outline-variant bg-surface-low px-3 py-2 text-sm text-on-surface"
            />
          </div>

          <div>
            <label class="block text-xs font-medium text-on-surface-variant mb-1">Número de Cuenta</label>
            <input
              v-model="bankForm.accountNumber"
              :disabled="!isAdmin"
              class="w-full rounded-lg border border-outline-variant bg-surface-low px-3 py-2 text-sm font-mono text-on-surface"
            />
          </div>

          <div>
            <label class="block text-xs font-medium text-on-surface-variant mb-1">Titular / Beneficiario</label>
            <input
              v-model="bankForm.beneficiary"
              :disabled="!isAdmin"
              class="w-full rounded-lg border border-outline-variant bg-surface-low px-3 py-2 text-sm text-on-surface"
            />
          </div>

          <div>
            <label class="block text-xs font-medium text-on-surface-variant mb-1">R.I.F. del Condominio</label>
            <input
              v-model="bankForm.taxId"
              :disabled="!isAdmin"
              class="w-full rounded-lg border border-outline-variant bg-surface-low px-3 py-2 text-sm font-mono text-on-surface"
            />
          </div>

          <div class="sm:col-span-2">
            <label class="block text-xs font-medium text-on-surface-variant mb-1">
              Correo oficial para recibir comprobantes de pago
            </label>
            <input
              v-model="bankForm.paymentEmail"
              type="email"
              :disabled="!isAdmin"
              class="w-full rounded-lg border border-outline-variant bg-surface-low px-3 py-2 text-sm text-on-surface"
            />
          </div>

          <div>
            <label class="block text-xs font-medium text-on-surface-variant mb-1">Fondo de Reserva (%)</label>
            <input
              v-model.number="bankForm.reservePct"
              type="number"
              step="0.5"
              min="0"
              max="100"
              :disabled="!isAdmin"
              class="w-full rounded-lg border border-outline-variant bg-surface-low px-3 py-2 text-sm font-mono text-on-surface"
            />
          </div>

          <div class="grid grid-cols-2 gap-3">
            <div>
              <label class="block text-xs font-medium text-on-surface-variant mb-1">IVA (%)</label>
              <input
                v-model.number="bankForm.ivaPct"
                type="number"
                step="0.5"
                min="0"
                max="100"
                :disabled="!isAdmin"
                class="w-full rounded-lg border border-outline-variant bg-surface-low px-3 py-2 text-sm font-mono text-on-surface"
              />
            </div>
            <div>
              <label class="block text-xs font-medium text-on-surface-variant mb-1">Días de vencimiento</label>
              <input
                v-model.number="bankForm.dueDays"
                type="number"
                min="1"
                max="60"
                :disabled="!isAdmin"
                class="w-full rounded-lg border border-outline-variant bg-surface-low px-3 py-2 text-sm font-mono text-on-surface"
              />
            </div>
          </div>

          <div class="sm:col-span-2">
            <label class="block text-xs font-medium text-on-surface-variant mb-1">
              Nota legal de tasa BCV (pie del recibo)
            </label>
            <textarea
              v-model="bankForm.bcvNote"
              rows="2"
              :disabled="!isAdmin"
              class="w-full rounded-lg border border-outline-variant bg-surface-low px-3 py-2 text-sm text-on-surface"
            />
          </div>
        </div>

        <div v-if="isAdmin" class="flex justify-end pt-2">
          <UiAppButton type="submit" :loading="savingBank">
            <span class="inline-flex items-center gap-1.5">
              <Icon name="lucide:save" class="w-4 h-4" />
              <span>Guardar datos bancarios</span>
            </span>
          </UiAppButton>
        </div>
      </form>

      <!-- Tarjeta 2: Identidad y Membrete (branding) -->
      <form
        class="rounded-xl bg-surface-lowest border border-outline-variant p-6 space-y-5 flex flex-col justify-between"
        @submit.prevent="
          saveSetting('branding', brandingSettingId, { ...brandingForm }, savingBranding, 'Membrete guardado')
        "
      >
        <div class="space-y-4">
          <div class="flex items-center gap-2.5 border-b border-outline-variant pb-4">
            <div class="h-9 w-9 rounded-full bg-primary/10 text-primary flex items-center justify-center">
              <Icon name="lucide:palette" class="w-4 h-4" />
            </div>
            <div>
              <h2 class="text-base font-semibold text-on-surface">Identidad y Membrete</h2>
              <p class="text-xs text-on-surface-variant">Logo, etiqueta de unidad y colores del recibo.</p>
            </div>
          </div>

          <!-- Preview del logo -->
          <div class="p-4 rounded-lg bg-surface-low border border-outline-variant flex items-center gap-3">
            <img
              v-if="brandingForm.logoUrl"
              :src="brandingForm.logoUrl"
              alt="Logo del condominio"
              class="h-16 w-16 rounded-lg object-contain bg-white p-1 border border-outline-variant shrink-0"
            />
            <div class="min-w-0">
              <div class="text-xs font-semibold text-on-surface">Logo institucional</div>
              <div class="text-[11px] text-on-surface-variant truncate">{{ brandingForm.logoUrl || 'Sin logo' }}</div>
            </div>
          </div>

          <div>
            <label class="block text-xs font-medium text-on-surface-variant mb-1">Ruta del Logo</label>
            <input
              v-model="brandingForm.logoUrl"
              :disabled="!isAdmin"
              class="w-full rounded-lg border border-outline-variant bg-surface-low px-3 py-2 text-xs font-mono text-on-surface"
            />
          </div>

          <div>
            <label class="block text-xs font-medium text-on-surface-variant mb-1">Etiqueta de Unidad en Recibos</label>
            <select
              v-model="brandingForm.unitLabel"
              :disabled="!isAdmin"
              class="w-full rounded-lg border border-outline-variant bg-surface-low px-3 py-2 text-sm text-on-surface"
            >
              <option value="APARTAMENTO">APARTAMENTO</option>
              <option value="OFICINA">OFICINA</option>
              <option value="LOCAL">LOCAL COMERCIAL</option>
              <option value="CASA">CASA / QUINTA</option>
            </select>
          </div>

          <div class="grid grid-cols-2 gap-3">
            <div>
              <label class="block text-xs font-medium text-on-surface-variant mb-1">Color Primario</label>
              <div class="flex items-center gap-2">
                <input v-model="brandingForm.primaryColor" type="color" :disabled="!isAdmin" class="h-9 w-10 rounded border border-outline-variant cursor-pointer" />
                <span class="text-xs font-mono text-on-surface-variant">{{ brandingForm.primaryColor }}</span>
              </div>
            </div>
            <div>
              <label class="block text-xs font-medium text-on-surface-variant mb-1">Color Acento</label>
              <div class="flex items-center gap-2">
                <input v-model="brandingForm.accentColor" type="color" :disabled="!isAdmin" class="h-9 w-10 rounded border border-outline-variant cursor-pointer" />
                <span class="text-xs font-mono text-on-surface-variant">{{ brandingForm.accentColor }}</span>
              </div>
            </div>
          </div>
        </div>

        <div v-if="isAdmin" class="flex justify-end pt-2">
          <UiAppButton type="submit" variant="secondary" :loading="savingBranding" class="w-full">
            <span class="inline-flex items-center gap-1.5">
              <Icon name="lucide:save" class="w-4 h-4" />
              <span>Guardar identidad</span>
            </span>
          </UiAppButton>
        </div>
      </form>
    </div>
  </div>
</template>
