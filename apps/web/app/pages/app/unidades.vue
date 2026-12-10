<script setup lang="ts">
definePageMeta({ layout: 'admin', middleware: 'auth' });

const api = useApi();
const auth = useAuthStore();
const toast = useToastStore();

const units = ref<any[]>([]);
const modalOpen = ref(false);
useEscapeKey(() => { modalOpen.value = false; }, modalOpen);
const editingId = ref<string | null>(null);
const receiptUnitId = ref<string | null>(null);
const saving = ref(false);

const form = reactive({
  code: '',
  floor: '',
  type: 'OFFICE',
  aliquot: '0',
  nonCommonOverdue: 0,
  nonCommonWater: 0,
});

const validation = useFormValidation(form, {
  code: validators.required('El código de unidad'),
  aliquot: validators.numberRange(0, 100, 'La alícuota'),
  nonCommonOverdue: validators.minNumber(0, 'La factura vencida', false),
  nonCommonWater: validators.minNumber(0, 'El consumo de agua', false),
});

const isAdmin = computed(() => ['SUPER_ADMIN', 'ADMIN'].includes(auth.activeRole));
const aliquotSum = computed(() =>
  units.value.reduce((acc, u) => acc + Number(u.aliquot || 0), 0),
);
const aliquotValid = computed(() => Math.abs(100 - aliquotSum.value) <= 0.1);

function parseNonCommon(notes?: string) {
  try {
    if (notes) return JSON.parse(notes);
  } catch {}
  return { nonCommonOverdue: 0, nonCommonWater: 0, nonCommonOther: 0 };
}

async function load() {
  const res = await api.request<{ data: any[] }>('/units', {
    query: { is_active: true, '$limit': 100, '$sort[code]': 1 },
  });
  units.value = res.data ?? [];
}

function openCreate() {
  editingId.value = null;
  Object.assign(form, { code: '', floor: '', type: 'OFFICE', aliquot: '0', nonCommonOverdue: 0, nonCommonWater: 0 });
  validation.reset();
  modalOpen.value = true;
}

function openEdit(u: any) {
  const nc = parseNonCommon(u.notes);
  editingId.value = u.id;
  Object.assign(form, {
    code: u.code,
    floor: u.floor || '',
    type: u.type,
    aliquot: String(u.aliquot),
    nonCommonOverdue: Number(nc.nonCommonOverdue || 0),
    nonCommonWater: Number(nc.nonCommonWater || 0),
  });
  validation.reset();
  modalOpen.value = true;
}

async function saveUnit() {
  if (!validation.validateAll()) return;
  saving.value = true;
  try {
    const payload = {
      code: form.code,
      floor: form.floor,
      type: form.type,
      aliquot: form.aliquot,
      notes: JSON.stringify({
        nonCommonOverdue: Number(form.nonCommonOverdue || 0),
        nonCommonWater: Number(form.nonCommonWater || 0),
        nonCommonOther: 0,
      }),
    };
    if (editingId.value) {
      await api.request(`/units/${editingId.value}`, { method: 'PATCH', body: payload });
      toast.success('Unidad actualizada', `Se actualizaron los datos de ${form.code}.`);
    } else {
      await api.request('/units', { method: 'POST', body: payload });
      toast.success('Unidad creada', `La unidad ${form.code} fue registrada.`);
    }
    modalOpen.value = false;
    await load();
  } catch (err: any) {
    toast.error('No se pudo guardar', err?.data?.message || 'Verifica los datos ingresados.');
  } finally {
    saving.value = false;
  }
}

async function deleteUnit(u: any) {
  if (!confirm(`¿Desactivar la unidad ${u.code}?`)) return;
  try {
    await api.request(`/units/${u.id}`, { method: 'PATCH', body: { is_active: false } });
    toast.warning('Unidad desactivada', `${u.code} ya no participa en la facturación.`);
    await load();
  } catch (err: any) {
    toast.error('Error', err?.data?.message || 'No se pudo desactivar.');
  }
}

onMounted(load);
</script>

<template>
  <div class="space-y-4">
    <div class="flex flex-wrap items-center justify-between gap-3">
      <div>
        <h1 class="font-display text-2xl font-bold">Unidades, Oficinas y Alícuotas</h1>
        <p class="text-sm text-on-surface-variant">Registro maestro, cargos no comunes y recibo individual en PDF/Excel.</p>
      </div>
      <div class="flex items-center gap-3">
        <div
          class="px-3.5 py-1.5 rounded-md border text-xs font-mono font-semibold"
          :class="aliquotValid ? 'bg-success-container border-success/40 text-success-on-container' : 'bg-warning-container border-warning/40 text-warning-on-container'"
        >
          Alícuotas: {{ aliquotSum.toFixed(3) }} %
        </div>
        <UiAppButton v-if="isAdmin" size="sm" @click="openCreate">+ Nueva unidad</UiAppButton>
      </div>
    </div>

    <div class="rounded-md bg-surface-lowest dark:bg-surface-container border border-outline-variant overflow-x-auto">
      <table class="w-full text-sm">
        <thead class="bg-surface-low text-on-surface-variant text-xs uppercase">
          <tr>
            <th class="text-left px-4 py-3">Unidad / Oficina</th>
            <th class="text-left px-4 py-3">Piso</th>
            <th class="text-left px-4 py-3">Tipo</th>
            <th class="text-right px-4 py-3">Alícuota</th>
            <th class="text-right px-4 py-3">No Comunes (US$)</th>
            <th class="text-right px-4 py-3">Acciones</th>
          </tr>
        </thead>
        <tbody class="divide-y divide-outline-variant">
          <tr v-for="u in units" :key="u.id" class="hover:bg-surface-low/60">
            <td class="px-4 py-3 font-mono font-semibold">{{ u.code }}</td>
            <td class="px-4 py-3">{{ u.floor || '—' }}</td>
            <td class="px-4 py-3 text-xs">{{ u.type }}</td>
            <td class="px-4 py-3 text-right tabular-money">{{ Number(u.aliquot).toFixed(3) }} %</td>
            <td class="px-4 py-3 text-right tabular-money">
              US$ {{ (Number(parseNonCommon(u.notes).nonCommonOverdue || 0) + Number(parseNonCommon(u.notes).nonCommonWater || 0)).toFixed(2) }}
            </td>
            <td class="px-4 py-2 text-right">
              <div class="inline-flex items-center gap-1">
                <UiAppIconButton icon="receipt" tone="primary" tooltip="Ver / Exportar Recibo PDF y Excel" @click="receiptUnitId = u.id" />
                <UiAppIconButton v-if="isAdmin" icon="edit" tooltip="Editar unidad y cargos no comunes" @click="openEdit(u)" />
                <UiAppIconButton v-if="isAdmin" icon="delete" tone="danger" tooltip="Desactivar unidad" @click="deleteUnit(u)" />
              </div>
            </td>
          </tr>
        </tbody>
      </table>
    </div>

    <!-- Modal CRUD de Unidad -->
    <div v-if="modalOpen" class="fixed inset-0 !mt-0 z-50 bg-black/50 flex items-center justify-center p-4">
      <form
        novalidate
        class="w-full max-w-md rounded-lg bg-surface-lowest dark:bg-surface-container border border-outline-variant p-6 space-y-4"
        @submit.prevent="saveUnit"
      >
        <div class="flex items-center justify-between">
          <h2 class="font-display text-lg font-bold">{{ editingId ? 'Editar Unidad' : 'Nueva Unidad' }}</h2>
          <button type="button" class="text-on-surface-variant inline-flex items-center p-1" aria-label="Cerrar" @click="modalOpen = false"><Icon name="lucide:x" class="w-5 h-5" /></button>
        </div>

        <div class="grid grid-cols-2 gap-3">
          <div>
            <label class="block text-xs text-on-surface-variant mb-1">Código (ej. 1-A) *</label>
            <input
              v-model="form.code"
              :class="validation.borderClass('code')"
              class="w-full rounded border bg-surface-low px-3 py-2 text-sm font-mono"
              @blur="validation.touch('code')"
              @input="validation.onInput('code')"
            />
            <p v-if="validation.errors.code" class="mt-1 text-[11px] text-danger">{{ validation.errors.code }}</p>
          </div>
          <div>
            <label class="block text-xs text-on-surface-variant mb-1">Piso</label>
            <input v-model="form.floor" class="w-full rounded border border-outline-variant bg-surface-low px-3 py-2 text-sm" />
          </div>
        </div>

        <div class="grid grid-cols-2 gap-3">
          <div>
            <label class="block text-xs text-on-surface-variant mb-1">Tipo</label>
            <select v-model="form.type" class="w-full rounded border border-outline-variant bg-surface-low px-3 py-2 text-sm">
              <option value="OFFICE">Oficina</option>
              <option value="APARTMENT">Apartamento</option>
              <option value="COMMERCIAL_UNIT">Local Comercial</option>
              <option value="PARKING">Estacionamiento</option>
            </select>
          </div>
          <div>
            <label class="block text-xs text-on-surface-variant mb-1">Alícuota (%) *</label>
            <input
              v-model="form.aliquot"
              type="number"
              step="0.001"
              min="0"
              max="100"
              :class="validation.borderClass('aliquot')"
              class="w-full rounded border bg-surface-low px-3 py-2 text-sm tabular-money"
              @blur="validation.touch('aliquot')"
              @input="validation.onInput('aliquot')"
            />
            <p v-if="validation.errors.aliquot" class="mt-1 text-[11px] text-danger">{{ validation.errors.aliquot }}</p>
          </div>
        </div>

        <div class="pt-2 border-t border-outline-variant grid grid-cols-2 gap-3">
          <div>
            <label class="block text-xs text-on-surface-variant mb-1">Factura Vencida (US$)</label>
            <input
              v-model.number="form.nonCommonOverdue"
              type="number"
              step="0.01"
              min="0"
              :class="validation.borderClass('nonCommonOverdue')"
              class="w-full rounded border bg-surface-low px-3 py-2 text-sm tabular-money"
              @blur="validation.touch('nonCommonOverdue')"
              @input="validation.onInput('nonCommonOverdue')"
            />
            <p v-if="validation.errors.nonCommonOverdue" class="mt-1 text-[11px] text-danger">{{ validation.errors.nonCommonOverdue }}</p>
          </div>
          <div>
            <label class="block text-xs text-on-surface-variant mb-1">Consumo de Agua (US$)</label>
            <input
              v-model.number="form.nonCommonWater"
              type="number"
              step="0.01"
              min="0"
              :class="validation.borderClass('nonCommonWater')"
              class="w-full rounded border bg-surface-low px-3 py-2 text-sm tabular-money"
              @blur="validation.touch('nonCommonWater')"
              @input="validation.onInput('nonCommonWater')"
            />
            <p v-if="validation.errors.nonCommonWater" class="mt-1 text-[11px] text-danger">{{ validation.errors.nonCommonWater }}</p>
          </div>
        </div>

        <div class="flex justify-end gap-2 pt-2">
          <UiAppButton variant="secondary" @click="modalOpen = false">Cancelar</UiAppButton>
          <UiAppButton type="submit" :loading="saving">Guardar</UiAppButton>
        </div>
      </form>
    </div>

    <!-- Modal de Recibo Individual (PDF / Excel) -->
    <UiUnitReceiptModal :unit-id="receiptUnitId" @close="receiptUnitId = null" />
  </div>
</template>
