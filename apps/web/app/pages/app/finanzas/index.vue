<script setup lang="ts">
definePageMeta({ layout: 'admin', middleware: 'auth' });

const api = useApi();
const auth = useAuthStore();
const toast = useToastStore();

const activeTab = ref<'expenses' | 'periods' | 'payments' | 'statements'>('expenses');
const expenses = ref<any[]>([]);
const periods = ref<any[]>([]);
const payments = ref<any[]>([]);
const statements = ref<any[]>([]);
const receiptUnitId = ref<string | null>(null);
const loading = ref(false);
const bankFileInput = ref<HTMLInputElement | null>(null);
const bankRowsCount = ref(0);
const matchedPaymentIds = ref<string[]>([]);
const reconciling = ref(false);

const isAdmin = computed(() => ['SUPER_ADMIN', 'ADMIN'].includes(auth.activeRole));

const newExpense = reactive({
  description: '',
  issue_date: new Date().toISOString().slice(0, 10),
  total: '',
  is_credit: false,
  currency: 'USD',
});

const newPeriod = reactive({
  year: new Date().getFullYear(),
  month: new Date().getMonth() + 1,
  label: `SEPTIEMBRE ${new Date().getFullYear()}`,
  issue_date: new Date().toISOString().slice(0, 10),
  due_date: new Date(Date.now() + 5 * 86400_000).toISOString().slice(0, 10),
  reserve_pct: 10,
});

async function loadTab() {
  loading.value = true;
  try {
    if (activeTab.value === 'expenses') {
      const res = await api.request<{ data: any[] }>('/expenses', { query: { '$sort[number]': 1, '$limit': 100 } });
      expenses.value = res.data ?? [];
    } else if (activeTab.value === 'periods') {
      const res = await api.request<{ data: any[] }>('/billing-periods', { query: { '$sort[year]': -1, '$sort[month]': -1 } });
      periods.value = res.data ?? [];
    } else if (activeTab.value === 'payments') {
      const res = await api.request<{ data: any[] }>('/payments', { query: { '$sort[created_at]': -1 } });
      payments.value = res.data ?? [];
    } else {
      const res = await api.request<{ data: any[] }>('/account-statements');
      statements.value = res.data ?? [];
    }
  } finally {
    loading.value = false;
  }
}

const expenseValidation = useFormValidation(newExpense, {
  description: validators.required('El concepto'),
  issue_date: validators.required('La fecha'),
  total: validators.minNumber(0.01, 'El monto'),
});

const periodValidation = useFormValidation(newPeriod, {
  label: validators.required('La etiqueta del período'),
  year: validators.numberRange(2000, 2100, 'El año'),
  month: validators.numberRange(1, 12, 'El mes'),
  due_date: validators.required('La fecha de vencimiento'),
  reserve_pct: validators.numberRange(0, 50, 'El % de reserva', false),
});

async function createExpense() {
  if (!expenseValidation.validateAll()) return;
  try {
    const rawNum = Math.abs(Number(newExpense.total));
    const signedTotal = newExpense.is_credit ? -rawNum : rawNum;
    await api.request('/expenses', {
      method: 'POST',
      body: {
        description: newExpense.description,
        issue_date: newExpense.issue_date,
        subtotal: signedTotal,
        tax_amount: 0,
        total: signedTotal,
        is_credit: newExpense.is_credit,
        currency: newExpense.currency,
      },
    });
    toast.success(
      newExpense.is_credit ? 'Crédito / Descuento registrado' : 'Gasto registrado',
      `${newExpense.description} (US$ ${signedTotal.toFixed(2)})`,
    );
    newExpense.description = '';
    newExpense.total = '';
    newExpense.is_credit = false;
    expenseValidation.reset();
    await loadTab();
  } catch (err: any) {
    toast.error('Error al registrar gasto', err?.data?.message || 'Revisa los datos ingresados.');
  }
}

async function voidExpense(e: any) {
  if (!confirm(`¿Anular el concepto "${e.description}"?`)) return;
  try {
    await api.request(`/expenses/${e.id}`, { method: 'PATCH', body: { status: 'VOID' } });
    toast.warning('Gasto anulado', `${e.number} fue marcado como anulado.`);
    await loadTab();
  } catch (err: any) {
    toast.error('No se pudo anular', err?.data?.message || 'El gasto ya está facturado.');
  }
}

async function createPeriod() {
  if (!periodValidation.validateAll()) return;
  try {
    await api.request('/billing-periods', { method: 'POST', body: { ...newPeriod } });
    toast.success('Período creado', newPeriod.label);
    periodValidation.reset();
    await loadTab();
  } catch (err: any) {
    toast.error('Error creando período', err?.data?.message || 'Verifica mes, año y fechas.');
  }
}

async function issuePeriod(id: string) {
  try {
    await api.request(`/billing-periods/${id}`, { method: 'PATCH', body: { action: 'issue' } });
    toast.success('Cuotas emitidas', 'Distribuidas por alícuota y asentadas en el libro auxiliar.');
    await loadTab();
  } catch (err: any) {
    toast.error('Error al emitir cuotas', err?.data?.message || 'Verifica las alícuotas.');
  }
}

function triggerBankCsv() {
  bankFileInput.value?.click();
}

async function handleBankCsv(ev: Event) {
  const file = (ev.target as HTMLInputElement).files?.[0];
  if (!file) return;
  const text = await file.text();
  const lines = text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  bankRowsCount.value = Math.max(0, lines.length - 1);

  const normalizedLines = lines.map((l) => l.toUpperCase());
  const matched: string[] = [];
  for (const pay of payments.value) {
    if (pay.status !== "REPORTED" || !pay.bank_reference) continue;
    const refNorm = String(pay.bank_reference).trim().toUpperCase();
    const refDigits = refNorm.replace(/\D/g, "");
    const found = normalizedLines.some(
      (line) => line.includes(refNorm) || (refDigits.length >= 4 && line.includes(refDigits)),
    );
    if (found) matched.push(pay.id);
  }
  matchedPaymentIds.value = matched;
  if (matched.length > 0) {
    toast.success(
      "Cotejo bancario completado",
      `${matched.length} pago(s) reportado(s) coinciden con el estado de cuenta (${file.name}).`,
    );
  } else {
    toast.warning(
      "Sin coincidencias automáticas",
      `Se leyeron ${bankRowsCount.value} movimientos de ${file.name}, ninguno coincidió con pagos REPORTED.`,
    );
  }
  (ev.target as HTMLInputElement).value = "";
}

async function verifyAllMatched() {
  if (!matchedPaymentIds.value.length) return;
  reconciling.value = true;
  let okCount = 0;
  try {
    for (const id of [...matchedPaymentIds.value]) {
      await api.request(`/payments/${id}`, { method: "PATCH", body: { action: "verify" } });
      okCount++;
    }
    matchedPaymentIds.value = [];
    toast.success("Conciliación aplicada (FIFO)", `${okCount} pago(s) verificado(s) y abonado(s) a cuotas.`);
    await loadTab();
  } catch (err: any) {
    toast.error("Error conciliando", err?.data?.message || "Revisa los pagos.");
  } finally {
    reconciling.value = false;
  }
}

async function verifyPayment(id: string) {
  try {
    await api.request(`/payments/${id}`, { method: 'PATCH', body: { action: 'verify' } });
    toast.success('Pago verificado (FIFO)', 'Aplicado automáticamente a las cuotas más antiguas.');
    await loadTab();
  } catch (err: any) {
    toast.error('Error al verificar pago', err?.data?.message || 'No se pudo conciliar.');
  }
}

watch(activeTab, loadTab);
onMounted(loadTab);
</script>

<template>
  <div class="space-y-5">
    <div class="flex flex-wrap items-center justify-between gap-3">
      <div>
        <h1 class="font-display text-2xl font-bold">Finanzas del Condominio</h1>
        <p class="text-sm text-on-surface-variant">Gastos comunes, créditos, fondo de reserva, cuotas por alícuota y cobranza FIFO.</p>
      </div>
      <div class="flex gap-1 bg-surface-low p-1 rounded border border-outline-variant">
        <button
          v-for="tab in [
            { id: 'expenses', label: 'Gastos Comunes' },
            { id: 'periods', label: 'Períodos y Cuotas' },
            { id: 'payments', label: 'Pagos' },
            { id: 'statements', label: 'Estados de Cuenta' },
          ]"
          :key="tab.id"
          class="px-3 py-1.5 rounded text-xs font-medium"
          :class="activeTab === tab.id ? 'bg-primary text-primary-on' : 'text-on-surface-variant hover:text-on-surface'"
          @click="activeTab = tab.id as any"
        >
          {{ tab.label }}
        </button>
      </div>
    </div>

    <!-- TAB: GASTOS COMUNES -->
    <div v-if="activeTab === 'expenses'" class="space-y-4">
      <form
        v-if="isAdmin"
        novalidate
        class="rounded-xl bg-surface-lowest border border-outline-variant p-4 grid grid-cols-1 md:grid-cols-6 gap-3 items-start"
        @submit.prevent="createExpense"
      >
        <div class="md:col-span-2">
          <input
            v-model="newExpense.description"
            placeholder="Concepto (ej. SERVICIO VIGILANCIA o ABONO ALQUILER) *"
            :class="expenseValidation.borderClass('description')"
            class="w-full rounded border bg-surface-low px-3 py-2 text-sm"
            @blur="expenseValidation.touch('description')"
            @input="expenseValidation.onInput('description')"
          />
          <p v-if="expenseValidation.errors.description" class="mt-1 text-[11px] text-danger">{{ expenseValidation.errors.description }}</p>
        </div>
        <div>
          <input
            v-model="newExpense.issue_date"
            type="date"
            :class="expenseValidation.borderClass('issue_date')"
            class="w-full rounded border bg-surface-low px-3 py-2 text-sm"
            @blur="expenseValidation.touch('issue_date')"
            @input="expenseValidation.onInput('issue_date')"
          />
          <p v-if="expenseValidation.errors.issue_date" class="mt-1 text-[11px] text-danger">{{ expenseValidation.errors.issue_date }}</p>
        </div>
        <div>
          <input
            v-model="newExpense.total"
            type="number"
            step="0.01"
            min="0.01"
            placeholder="Monto US$ *"
            :class="expenseValidation.borderClass('total')"
            class="w-full rounded border bg-surface-low px-3 py-2 text-sm tabular-money"
            @blur="expenseValidation.touch('total')"
            @input="expenseValidation.onInput('total')"
          />
          <p v-if="expenseValidation.errors.total" class="mt-1 text-[11px] text-danger">{{ expenseValidation.errors.total }}</p>
        </div>
        <label class="flex items-center gap-2 text-xs text-on-surface-variant px-1 py-2.5">
          <input v-model="newExpense.is_credit" type="checkbox" /> Crédito / Descuento (-)
        </label>
        <UiAppButton type="submit">+ Registrar</UiAppButton>
      </form>

      <div class="rounded-xl bg-surface-lowest border border-outline-variant overflow-x-auto">
        <table class="w-full text-sm">
          <thead class="bg-surface-low text-on-surface-variant text-xs uppercase">
            <tr>
              <th class="text-left px-4 py-3">Número</th>
              <th class="text-left px-4 py-3">Fecha</th>
              <th class="text-left px-4 py-3">Concepto</th>
              <th class="text-left px-4 py-3">Estado</th>
              <th class="text-right px-4 py-3">Monto (US$)</th>
              <th v-if="isAdmin" class="text-right px-4 py-3">Acciones</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-outline-variant">
            <tr v-if="!expenses.length">
              <td colspan="6" class="px-4 py-6 text-center text-on-surface-variant">Sin gastos registrados.</td>
            </tr>
            <tr v-for="e in expenses" :key="e.id" class="hover:bg-surface-low/60">
              <td class="px-4 py-3 font-mono text-xs">{{ e.number }}</td>
              <td class="px-4 py-3 text-xs">{{ String(e.issue_date).slice(0, 10) }}</td>
              <td class="px-4 py-3" :class="Number(e.total_base) < 0 && 'text-danger font-medium'">{{ e.description }}</td>
              <td class="px-4 py-3"><UiAppStatusPill :status="e.status" /></td>
              <td class="px-4 py-3 text-right tabular-money font-medium" :class="Number(e.total_base) < 0 && 'text-danger'">
                {{ Number(e.total_base) < 0 ? `(${Math.abs(Number(e.total_base)).toFixed(2)})` : `US$ ${e.total_base}` }}
              </td>
              <td v-if="isAdmin" class="px-4 py-2 text-right">
                <UiAppIconButton
                  v-if="e.status !== 'VOID' && e.status !== 'BILLED'"
                  icon="delete"
                  tone="danger"
                  tooltip="Anular concepto"
                  @click="voidExpense(e)"
                />
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>

    <!-- TAB: PERÍODOS Y CUOTAS -->
    <div v-else-if="activeTab === 'periods'" class="space-y-4">
      <form
        v-if="isAdmin"
        novalidate
        class="rounded-xl bg-surface-lowest border border-outline-variant p-4 grid grid-cols-2 md:grid-cols-6 gap-3 items-start"
        @submit.prevent="createPeriod"
      >
        <div>
          <input
            v-model="newPeriod.label"
            placeholder="Etiqueta *"
            :class="periodValidation.borderClass('label')"
            class="w-full rounded border bg-surface-low px-3 py-2 text-sm"
            @blur="periodValidation.touch('label')"
            @input="periodValidation.onInput('label')"
          />
          <p v-if="periodValidation.errors.label" class="mt-1 text-[11px] text-danger">{{ periodValidation.errors.label }}</p>
        </div>
        <div>
          <input
            v-model.number="newPeriod.year"
            type="number"
            :class="periodValidation.borderClass('year')"
            class="w-full rounded border bg-surface-low px-3 py-2 text-sm"
            @blur="periodValidation.touch('year')"
            @input="periodValidation.onInput('year')"
          />
          <p v-if="periodValidation.errors.year" class="mt-1 text-[11px] text-danger">{{ periodValidation.errors.year }}</p>
        </div>
        <div>
          <input
            v-model.number="newPeriod.month"
            type="number"
            min="1"
            max="12"
            :class="periodValidation.borderClass('month')"
            class="w-full rounded border bg-surface-low px-3 py-2 text-sm"
            @blur="periodValidation.touch('month')"
            @input="periodValidation.onInput('month')"
          />
          <p v-if="periodValidation.errors.month" class="mt-1 text-[11px] text-danger">{{ periodValidation.errors.month }}</p>
        </div>
        <div>
          <input
            v-model="newPeriod.due_date"
            type="date"
            :class="periodValidation.borderClass('due_date')"
            class="w-full rounded border bg-surface-low px-3 py-2 text-sm"
            @blur="periodValidation.touch('due_date')"
            @input="periodValidation.onInput('due_date')"
          />
          <p v-if="periodValidation.errors.due_date" class="mt-1 text-[11px] text-danger">{{ periodValidation.errors.due_date }}</p>
        </div>
        <div>
          <input
            v-model.number="newPeriod.reserve_pct"
            type="number"
            min="0"
            max="50"
            placeholder="% Reserva"
            :class="periodValidation.borderClass('reserve_pct')"
            class="w-full rounded border bg-surface-low px-3 py-2 text-sm"
            @blur="periodValidation.touch('reserve_pct')"
            @input="periodValidation.onInput('reserve_pct')"
          />
          <p v-if="periodValidation.errors.reserve_pct" class="mt-1 text-[11px] text-danger">{{ periodValidation.errors.reserve_pct }}</p>
        </div>
        <UiAppButton type="submit">+ Nuevo período</UiAppButton>
      </form>

      <div class="rounded-xl bg-surface-lowest border border-outline-variant overflow-x-auto">
        <table class="w-full text-sm">
          <thead class="bg-surface-low text-on-surface-variant text-xs uppercase">
            <tr>
              <th class="text-left px-4 py-3">Período</th>
              <th class="text-left px-4 py-3">Vencimiento</th>
              <th class="text-left px-4 py-3">Estado</th>
              <th class="text-right px-4 py-3">Total Emitido</th>
              <th v-if="isAdmin" class="text-right px-4 py-3">Acción</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-outline-variant">
            <tr v-for="p in periods" :key="p.id">
              <td class="px-4 py-3 font-medium">{{ p.label }}</td>
              <td class="px-4 py-3 text-xs">{{ String(p.due_date).slice(0, 10) }}</td>
              <td class="px-4 py-3"><UiAppStatusPill :status="p.status" /></td>
              <td class="px-4 py-3 text-right tabular-money">US$ {{ p.total_charged }}</td>
              <td v-if="isAdmin" class="px-4 py-2 text-right">
                <UiAppIconButton
                  v-if="p.status === 'OPEN'"
                  icon="check"
                  tone="success"
                  tooltip="Emitir cuotas por alícuota"
                  @click="issuePeriod(p.id)"
                />
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>

    <!-- TAB: PAGOS -->
    <div v-else-if="activeTab === 'payments'" class="space-y-4">
      <div v-if="isAdmin" class="rounded-xl bg-surface-lowest border border-outline-variant p-4 flex flex-wrap items-center justify-between gap-3">
        <div class="flex items-center gap-2.5">
          <div class="h-9 w-9 rounded-full bg-primary/10 text-primary flex items-center justify-center shrink-0">
            <Icon name="lucide:file-spreadsheet" class="w-4 h-4" />
          </div>
          <div>
            <div class="text-sm font-semibold text-on-surface">Cotejo con Estado de Cuenta Bancario</div>
            <div class="text-xs text-on-surface-variant">
              Sube el archivo <span class="font-mono">.csv</span> de tu banco para cruzar referencias contra los pagos reportados.
            </div>
          </div>
        </div>
        <div class="flex items-center gap-2">
          <input ref="bankFileInput" type="file" accept=".csv,.txt" class="hidden" @change="handleBankCsv" />
          <UiAppButton variant="secondary" size="sm" @click="triggerBankCsv">
            <span class="inline-flex items-center gap-1.5">
              <Icon name="lucide:upload" class="w-3.5 h-3.5" />
              <span>Importar CSV del banco</span>
            </span>
          </UiAppButton>
          <UiAppButton
            v-if="matchedPaymentIds.length > 0"
            size="sm"
            :loading="reconciling"
            @click="verifyAllMatched"
          >
            <span class="inline-flex items-center gap-1.5">
              <Icon name="lucide:check-circle-2" class="w-3.5 h-3.5" />
              <span>Verificar {{ matchedPaymentIds.length }} coincidente(s)</span>
            </span>
          </UiAppButton>
        </div>
      </div>

      <div class="rounded-xl bg-surface-lowest border border-outline-variant overflow-x-auto">
      <table class="w-full text-sm">
        <thead class="bg-surface-low text-on-surface-variant text-xs uppercase">
          <tr>
            <th class="text-left px-4 py-3">Número</th>
            <th class="text-left px-4 py-3">Método</th>
            <th class="text-left px-4 py-3">Referencia</th>
            <th class="text-left px-4 py-3">Estado</th>
            <th class="text-right px-4 py-3">Monto</th>
            <th v-if="isAdmin" class="text-right px-4 py-3">Acción</th>
          </tr>
        </thead>
        <tbody class="divide-y divide-outline-variant">
          <tr v-if="!payments.length">
            <td colspan="6" class="px-4 py-6 text-center text-on-surface-variant">Sin pagos registrados.</td>
          </tr>
          <tr v-for="pay in payments" :key="pay.id">
            <td class="px-4 py-3 font-mono text-xs">{{ pay.number }}</td>
            <td class="px-4 py-3 text-xs">{{ pay.method }}</td>
            <td class="px-4 py-3 font-mono text-xs">
              <span>{{ pay.bank_reference || '—' }}</span>
              <span
                v-if="matchedPaymentIds.includes(pay.id)"
                class="ml-2 inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-sans font-semibold bg-primary/15 text-primary"
              >
                ✓ En banco
              </span>
            </td>
            <td class="px-4 py-3"><UiAppStatusPill :status="pay.status" /></td>
            <td class="px-4 py-3 text-right tabular-money">US$ {{ pay.amount_base }}</td>
            <td v-if="isAdmin" class="px-4 py-2 text-right">
              <UiAppIconButton
                v-if="pay.status === 'REPORTED'"
                icon="check"
                tone="success"
                tooltip="Verificar pago y aplicar FIFO"
                @click="verifyPayment(pay.id)"
              />
            </td>
          </tr>
        </tbody>
      </table>
      </div>
    </div>

    <!-- TAB: ESTADOS DE CUENTA -->
    <div v-else class="rounded-xl bg-surface-lowest border border-outline-variant overflow-x-auto">
      <table class="w-full text-sm">
        <thead class="bg-surface-low text-on-surface-variant text-xs uppercase">
          <tr>
            <th class="text-left px-4 py-3">Unidad</th>
            <th class="text-right px-4 py-3">Alícuota</th>
            <th class="text-left px-4 py-3">Vencimiento</th>
            <th class="text-right px-4 py-3">Saldo</th>
            <th class="text-right px-4 py-3">Recibo</th>
          </tr>
        </thead>
        <tbody class="divide-y divide-outline-variant">
          <tr v-for="s in statements" :key="s.unit_id">
            <td class="px-4 py-3 font-mono font-medium">{{ s.unit_code }}</td>
            <td class="px-4 py-3 text-right tabular-money text-xs">{{ Number(s.aliquot).toFixed(3) }} %</td>
            <td class="px-4 py-3 text-xs">{{ s.oldest_unpaid_due_date ? String(s.oldest_unpaid_due_date).slice(0, 10) : 'Al día' }}</td>
            <td class="px-4 py-3 text-right tabular-money font-semibold" :class="Number(s.balance) > 0 ? 'text-danger' : 'text-success'">
              US$ {{ s.balance }}
            </td>
            <td class="px-4 py-2 text-right">
              <UiAppIconButton
                icon="receipt"
                tone="primary"
                tooltip="Ver / Exportar Recibo PDF y Excel"
                @click="receiptUnitId = s.unit_id"
              />
            </td>
          </tr>
        </tbody>
      </table>
    </div>

    <UiUnitReceiptModal :unit-id="receiptUnitId" @close="receiptUnitId = null" />
  </div>
</template>
