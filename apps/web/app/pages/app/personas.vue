<script setup lang="ts">
definePageMeta({ layout: 'admin', middleware: 'auth' });

const api = useApi();
const toast = useToastStore();
const people = ref<any[]>([]);
const saving = ref(false);
const filterSupplier = ref<'ALL' | 'OWNERS' | 'SUPPLIERS'>('ALL');
const form = reactive({
  kind: 'NATURAL' as 'NATURAL' | 'LEGAL',
  first_name: '',
  last_name: '',
  document_type: 'V',
  document_number: '',
  primaryEmail: '',
  mobile: '',
  is_supplier: false,
});

watch(
  () => form.kind,
  (k) => {
    if (k === 'LEGAL' && ['V', 'E', 'P'].includes(form.document_type)) {
      form.document_type = 'J';
    } else if (k === 'NATURAL' && ['J', 'G', 'C'].includes(form.document_type)) {
      form.document_type = 'V';
    }
  },
);

const validation = useFormValidation(form, {
  first_name: validators.required('El nombre o razón social'),
  primaryEmail: validators.email(true),
});

async function load() {
  try {
    const query: Record<string, any> = { $limit: 100 };
    if (filterSupplier.value === 'OWNERS') query.is_supplier = false;
    if (filterSupplier.value === 'SUPPLIERS') query.is_supplier = true;
    const res = await api.request<{ data: any[] }>('/people', { query });
    people.value = res.data ?? [];
  } catch (err: any) {
    toast.error('Error cargando personas', err?.data?.message || 'No se pudo consultar el directorio.');
  }
}

async function createPerson() {
  if (!validation.validateAll()) return;
  saving.value = true;
  try {
    const isLegal = form.kind === 'LEGAL';
    await api.request('/people', {
      method: 'POST',
      body: {
        kind: form.kind,
        first_name: isLegal ? null : form.first_name,
        last_name: isLegal ? null : form.last_name,
        company_name: isLegal ? `${form.first_name} ${form.last_name}`.trim() : null,
        document_type: form.document_type,
        document_number: form.document_number,
        mobile: form.mobile,
        is_supplier: form.is_supplier,
        primaryEmail: form.primaryEmail,
      },
    });
    toast.success('Registro guardado', `${form.first_name} fue agregado al directorio CRM.`);
    form.first_name = '';
    form.last_name = '';
    form.document_number = '';
    form.primaryEmail = '';
    form.mobile = '';
    validation.reset();
    await load();
  } catch (err: any) {
    toast.error('No se pudo registrar', err?.data?.message || 'Verifica los datos ingresados.');
  } finally {
    saving.value = false;
  }
}

function formatPersonDoc(p: any) {
  if (!p.document_number) return '—';
  if (/^[VEJGCP]-/i.test(p.document_number)) return p.document_number;
  return `${p.document_type || (p.kind === 'LEGAL' ? 'J' : 'V')}-${p.document_number}`;
}

watch(filterSupplier, load);
onMounted(load);
</script>

<template>
  <div class="space-y-4">
    <div class="flex flex-wrap items-center justify-between gap-3">
      <div>
        <h1 class="font-display text-2xl font-bold">Personas Naturales y Jurídicas (CRM)</h1>
        <p class="text-sm text-on-surface-variant">
          Directorio de propietarios (naturales o empresas), oficinas, inquilinos y proveedores con correos verificados.
        </p>
      </div>
      <div class="flex gap-1 bg-surface-low p-1 rounded border border-outline-variant">
        <button
          v-for="tab in [
            { id: 'ALL', label: 'Todos' },
            { id: 'OWNERS', label: 'Propietarios / Oficinas' },
            { id: 'SUPPLIERS', label: 'Proveedores' },
          ]"
          :key="tab.id"
          type="button"
          class="px-3 py-1.5 rounded text-xs font-medium"
          :class="filterSupplier === tab.id ? 'bg-primary text-primary-on' : 'text-on-surface-variant'"
          @click="filterSupplier = tab.id as any"
        >
          {{ tab.label }}
        </button>
      </div>
    </div>

    <form
      novalidate
      class="rounded-md bg-surface-lowest dark:bg-surface-container border border-outline-variant p-4 space-y-3"
      @submit.prevent="createPerson"
    >
      <div class="grid grid-cols-1 md:grid-cols-12 gap-3 items-start">
        <div class="md:col-span-2">
          <select
            v-model="form.kind"
            class="w-full rounded border border-outline-variant bg-surface-low px-2.5 py-2 text-sm"
          >
            <option value="NATURAL">Persona Natural</option>
            <option value="LEGAL">Figura Jurídica (C.A. / A.C.)</option>
          </select>
        </div>

        <div :class="form.kind === 'LEGAL' ? 'md:col-span-4' : 'md:col-span-2'">
          <input
            v-model="form.first_name"
            :placeholder="form.kind === 'LEGAL' ? 'Razón Social / Empresa *' : 'Nombre *'"
            :class="validation.borderClass('first_name')"
            class="w-full rounded border bg-surface-low px-3 py-2 text-sm"
            @blur="validation.touch('first_name')"
            @input="validation.onInput('first_name')"
          />
          <p v-if="validation.errors.first_name" class="mt-1 text-[11px] text-danger">{{ validation.errors.first_name }}</p>
        </div>

        <div v-if="form.kind === 'NATURAL'" class="md:col-span-2">
          <input
            v-model="form.last_name"
            placeholder="Apellido"
            class="w-full rounded border border-outline-variant bg-surface-low px-3 py-2 text-sm"
          />
        </div>

        <div class="md:col-span-2 flex gap-1.5">
          <select
            v-model="form.document_type"
            class="w-16 rounded border border-outline-variant bg-surface-low px-2 py-2 text-sm font-mono"
          >
            <option value="V">V-</option>
            <option value="E">E-</option>
            <option value="J">J-</option>
            <option value="G">G-</option>
            <option value="C">C-</option>
            <option value="P">P-</option>
          </select>
          <input
            v-model="form.document_number"
            :placeholder="form.kind === 'LEGAL' ? 'RIF' : 'Cédula'"
            class="w-full min-w-0 rounded border border-outline-variant bg-surface-low px-2.5 py-2 text-sm font-mono"
          />
        </div>

        <div class="md:col-span-2">
          <input
            v-model="form.primaryEmail"
            type="email"
            placeholder="Correo (ingesta) *"
            :class="validation.borderClass('primaryEmail')"
            class="w-full rounded border bg-surface-low px-3 py-2 text-sm"
            @blur="validation.touch('primaryEmail')"
            @input="validation.onInput('primaryEmail')"
          />
          <p v-if="validation.errors.primaryEmail" class="mt-1 text-[11px] text-danger">{{ validation.errors.primaryEmail }}</p>
        </div>

        <div class="md:col-span-2 flex items-center justify-between gap-2">
          <label class="flex items-center gap-1.5 text-xs text-on-surface-variant whitespace-nowrap">
            <input v-model="form.is_supplier" type="checkbox" /> Proveedor
          </label>
          <UiAppButton type="submit" size="sm" :loading="saving">+ Registrar</UiAppButton>
        </div>
      </div>
    </form>

    <div class="rounded-md bg-surface-lowest dark:bg-surface-container border border-outline-variant overflow-x-auto">
      <table class="w-full text-sm">
        <thead class="bg-surface-low text-on-surface-variant text-xs uppercase">
          <tr>
            <th class="text-left px-4 py-3">Nombre / Razón Social</th>
            <th class="text-left px-4 py-3">Personalidad</th>
            <th class="text-left px-4 py-3">C.I. / R.I.F.</th>
            <th class="text-left px-4 py-3">Teléfono</th>
            <th class="text-left px-4 py-3">Rol</th>
          </tr>
        </thead>
        <tbody class="divide-y divide-outline-variant">
          <tr v-for="p in people" :key="p.id">
            <td class="px-4 py-3 font-medium">
              {{ p.company_name || `${p.first_name || ''} ${p.last_name || ''}`.trim() }}
            </td>
            <td class="px-4 py-3 text-xs">
              <span
                class="px-2 py-0.5 rounded-full text-[11px] font-medium"
                :class="
                  p.kind === 'LEGAL'
                    ? 'bg-primary/10 text-primary border border-primary/20'
                    : 'bg-surface-container text-on-surface-variant'
                "
              >
                {{ p.kind === 'LEGAL' ? 'Figura Jurídica' : 'Persona Natural' }}
              </span>
            </td>
            <td class="px-4 py-3 font-mono text-xs">{{ formatPersonDoc(p) }}</td>
            <td class="px-4 py-3 text-xs">{{ p.mobile || p.phone || '—' }}</td>
            <td class="px-4 py-3">
              <span class="px-2 py-0.5 rounded-full text-xs font-medium bg-surface-container">
                {{ p.is_supplier ? 'Proveedor' : 'Propietario / Residente' }}
              </span>
            </td>
          </tr>
        </tbody>
      </table>
    </div>
  </div>
</template>
