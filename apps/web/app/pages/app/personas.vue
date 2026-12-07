<script setup lang="ts">
definePageMeta({ layout: 'admin', middleware: 'auth' });

const api = useApi();
const toast = useToastStore();
const people = ref<any[]>([]);
const saving = ref(false);
const filterSupplier = ref<'ALL' | 'OWNERS' | 'SUPPLIERS'>('ALL');
const form = reactive({
  first_name: '',
  last_name: '',
  document_type: 'V',
  document_number: '',
  primaryEmail: '',
  mobile: '',
  is_supplier: false,
});

const validation = useFormValidation(form, {
  first_name: validators.required('El nombre o razón social'),
  primaryEmail: validators.email(true),
});

async function load() {
  try {
    const query: Record<string, any> = { '$limit': 100 };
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
    await api.request('/people', {
      method: 'POST',
      body: {
        kind: form.is_supplier ? 'LEGAL' : 'NATURAL',
        first_name: form.is_supplier ? null : form.first_name,
        last_name: form.is_supplier ? null : form.last_name,
        company_name: form.is_supplier ? `${form.first_name} ${form.last_name}`.trim() : null,
        document_type: form.document_type,
        document_number: form.document_number,
        mobile: form.mobile,
        is_supplier: form.is_supplier,
        primaryEmail: form.primaryEmail,
      },
    });
    toast.success('Registro guardado', `${form.first_name} fue agregado al directorio.`);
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

watch(filterSupplier, load);
onMounted(load);
</script>

<template>
  <div class="space-y-4">
    <div class="flex flex-wrap items-center justify-between gap-3">
      <div>
        <h1 class="font-display text-2xl font-bold">Personas (CRM)</h1>
        <p class="text-sm text-on-surface-variant">Directorio de propietarios, inquilinos y proveedores con correos verificados para ingesta.</p>
      </div>
      <div class="flex gap-1 bg-surface-low p-1 rounded border border-outline-variant">
        <button
          v-for="tab in [
            { id: 'ALL', label: 'Todos' },
            { id: 'OWNERS', label: 'Propietarios / Residentes' },
            { id: 'SUPPLIERS', label: 'Proveedores' },
          ]"
          :key="tab.id"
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
      class="rounded-md bg-surface-lowest dark:bg-surface-container border border-outline-variant p-4 grid grid-cols-1 md:grid-cols-6 gap-3 items-start"
      @submit.prevent="createPerson"
    >
      <div>
        <input
          v-model="form.first_name"
          placeholder="Nombre / Razón social *"
          :class="validation.borderClass('first_name')"
          class="w-full rounded border bg-surface-low px-3 py-2 text-sm"
          @blur="validation.touch('first_name')"
          @input="validation.onInput('first_name')"
        />
        <p v-if="validation.errors.first_name" class="mt-1 text-[11px] text-danger">{{ validation.errors.first_name }}</p>
      </div>
      <input v-model="form.last_name" placeholder="Apellido" class="rounded border border-outline-variant bg-surface-low px-3 py-2 text-sm" />
      <input v-model="form.document_number" placeholder="Cédula / RIF" class="rounded border border-outline-variant bg-surface-low px-3 py-2 text-sm" />
      <div>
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
      <label class="flex items-center gap-2 text-xs text-on-surface-variant px-2 py-2.5">
        <input v-model="form.is_supplier" type="checkbox" /> Es proveedor
      </label>
      <UiAppButton type="submit" :loading="saving">+ Registrar</UiAppButton>
    </form>

    <div class="rounded-md bg-surface-lowest dark:bg-surface-container border border-outline-variant overflow-x-auto">
      <table class="w-full text-sm">
        <thead class="bg-surface-low text-on-surface-variant text-xs uppercase">
          <tr>
            <th class="text-left px-4 py-3">Nombre / Empresa</th>
            <th class="text-left px-4 py-3">Documento</th>
            <th class="text-left px-4 py-3">Teléfono</th>
            <th class="text-left px-4 py-3">Tipo</th>
          </tr>
        </thead>
        <tbody class="divide-y divide-outline-variant">
          <tr v-for="p in people" :key="p.id">
            <td class="px-4 py-3 font-medium">
              {{ p.company_name || `${p.first_name || ''} ${p.last_name || ''}`.trim() }}
            </td>
            <td class="px-4 py-3 font-mono text-xs">{{ p.document_number || '—' }}</td>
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
