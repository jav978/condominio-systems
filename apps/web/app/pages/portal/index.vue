<script setup lang="ts">
import { VENEZUELA_BANKS } from '~/utils/venezuela-banks';
definePageMeta({ middleware: 'auth' });

const auth = useAuthStore();
const api = useApi();
const toast = useToastStore();
const { colorMode, toggleTheme } = useThemeToggle();

const announcements = ref<any[]>([]);
const charges = ref<any[]>([]);
const myPayments = ref<any[]>([]);
const bankConfig = ref<any | null>(null);
const bcvRate = ref<number>(0);
const loading = ref(true);

// Campana de notificaciones y seguimiento de vistos por usuario
const bellOpen = ref(false);
const seenIds = ref<Set<string>>(new Set());
const receiptUnitId = ref<string | null>(null);
const receiptChargeId = ref<string | null>(null);
const selectedCharge = ref<any | null>(null);
const selectedAnnouncement = ref<any | null>(null);

// Modal para reportar pago del propietario
const payModalOpen = ref(false);
const submittingPay = ref(false);
const payForm = reactive({
  unit_id: '',
  method: 'MOBILE_PAYMENT',
  currency: 'VES',
  amount: '',
  issuer_bank: '0102 - Banco de Venezuela',
  bank_reference: '',
  proof_filename: '',
  proof_mime: '',
  proof_base64: '',
  cash_notes: '',
  paid_at: new Date().toISOString().slice(0, 10),
});

watch(
  () => payForm.method,
  (m) => {
    const usdTarget = Number(selectedCharge.value?.balance ?? totalPendingUsd.value ?? 0);
    if (m === 'CASH') {
      payForm.currency = 'USD';
      if (usdTarget > 0) payForm.amount = usdTarget.toFixed(2);
    } else if (m === 'MOBILE_PAYMENT') {
      payForm.currency = 'VES';
      if (usdTarget > 0 && bcvRate.value) payForm.amount = (usdTarget * bcvRate.value).toFixed(2);
    }
  },
);

watch(
  () => payForm.currency,
  (curr) => {
    const usdTarget = Number(selectedCharge.value?.balance ?? totalPendingUsd.value ?? 0);
    if (usdTarget <= 0) return;
    payForm.amount = curr === 'VES' && bcvRate.value ? (usdTarget * bcvRate.value).toFixed(2) : usdTarget.toFixed(2);
  },
);

function onProofFileChange(ev: Event) {
  const f = (ev.target as HTMLInputElement).files?.[0];
  if (!f) {
    payForm.proof_filename = '';
    payForm.proof_mime = '';
    payForm.proof_base64 = '';
    return;
  }
  payForm.proof_filename = f.name;
  payForm.proof_mime = f.type || 'image/jpeg';
  const reader = new FileReader();
  reader.onload = () => {
    payForm.proof_base64 = typeof reader.result === 'string' ? reader.result : '';
  };
  reader.readAsDataURL(f);
}

const seenStorageKey = computed(() => `condo_portal_seen_${auth.user?.id || 'guest'}`);

function loadSeen() {
  if (!import.meta.client) return;
  try {
    const raw = localStorage.getItem(seenStorageKey.value);
    if (raw) seenIds.value = new Set(JSON.parse(raw));
  } catch {
    seenIds.value = new Set();
  }
}

function markSeen(id: string) {
  if (seenIds.value.has(id)) return;
  const next = new Set(seenIds.value);
  next.add(id);
  seenIds.value = next;
  if (import.meta.client) {
    localStorage.setItem(seenStorageKey.value, JSON.stringify(Array.from(next)));
  }
}

function isSeen(id: string) {
  return seenIds.value.has(id);
}

const notifications = computed(() => {
  const chargeNotifs = charges.value.map((c) => ({
    id: `charge:${c.id}`,
    kind: 'CHARGE' as const,
    title: `${c.number} · ${c.description}`,
    subtitle: `Vence ${String(c.due_date).slice(0, 10)} · US$ ${c.balance ?? c.amount}`,
    status: c.status,
    raw: c,
  }));
  const annNotifs = announcements.value.map((a) => ({
    id: `ann:${a.id}`,
    kind: 'ANNOUNCEMENT' as const,
    title: a.title,
    subtitle: String(a.body || '').slice(0, 70),
    status: 'AVISO',
    raw: a,
  }));
  return [...chargeNotifs, ...annNotifs];
});

const unreadCount = computed(
  () => notifications.value.filter((n) => !seenIds.value.has(n.id)).length,
);

const totalPendingUsd = computed(() =>
  charges.value
    .filter((c) => ['PENDING', 'PARTIAL', 'OVERDUE'].includes(c.status))
    .reduce((acc, c) => acc + Number(c.balance ?? 0), 0),
);

const totalPendingVes = computed(() =>
  bcvRate.value ? (totalPendingUsd.value * bcvRate.value).toFixed(2) : '0.00',
);

function openChargeDetail(c: any) {
  markSeen(`charge:${c.id}`);
  bellOpen.value = false;
  selectedCharge.value = c;
}

function openFullReceipt(unitId?: string, chargeId?: string) {
  if (!unitId) return;
  selectedCharge.value = null;
  receiptChargeId.value = chargeId ?? null;
  receiptUnitId.value = unitId;
}

function openAnnouncementDetail(a: any) {
  markSeen(`ann:${a.id}`);
  bellOpen.value = false;
  selectedAnnouncement.value = a;
}

function openPayModal(c?: any) {
  payForm.unit_id = c?.unit_id || charges.value[0]?.unit_id || '';
  const usdAmt = Number(c?.balance ?? totalPendingUsd.value ?? 0);
  payForm.amount =
    payForm.currency === 'VES' && bcvRate.value
      ? (usdAmt * bcvRate.value).toFixed(2)
      : usdAmt.toFixed(2);
  payForm.bank_reference = '';
  payForm.proof_filename = '';
  payForm.proof_mime = '';
  payForm.proof_base64 = '';
  payForm.cash_notes = '';
  payModalOpen.value = true;
}

async function submitPaymentReport() {
  if (!payForm.unit_id) {
    toast.warning('Sin unidad asociada', 'No se encontró una unidad vinculada a tus recibos.');
    return;
  }
  submittingPay.value = true;
  try {
    const rate = payForm.currency === 'VES' ? (bcvRate.value || 45.25) : 1;
    const amountNum = Number(payForm.amount || 0);
    const amountBase = payForm.currency === 'VES' ? Number((amountNum / rate).toFixed(2)) : amountNum;

    let uploadedFileId: string | null = null;
    if (payForm.proof_base64 && payForm.proof_filename) {
      try {
        const savedFile = await api.request<any>('/files', {
          method: 'POST',
          body: {
            original_name: payForm.proof_filename,
            mime_type: payForm.proof_mime || 'image/jpeg',
            content_base64: payForm.proof_base64,
            category: 'comprobantes',
          },
        });
        uploadedFileId = savedFile?.id ?? null;
      } catch {
        // Si MinIO no está activo en local, continuar registrando metadatos en Bandeja y Pagos
      }
    }

    const refSummary =
      payForm.method === 'CASH'
        ? `EFECTIVO-USD${payForm.bank_reference.trim() ? ' · ' + payForm.bank_reference.trim() : ''}${payForm.cash_notes.trim() ? ' · ' + payForm.cash_notes.trim() : ''}`
        : [payForm.issuer_bank.slice(0, 4), payForm.bank_reference.trim(), payForm.proof_filename ? `(${payForm.proof_filename})` : '']
            .filter(Boolean)
            .join(' · ');

    const createdPay = await api.request<any>('/payments', {
      method: 'POST',
      body: {
        unit_id: payForm.unit_id,
        method: payForm.method,
        bank_reference: refSummary || null,
        paid_at: payForm.paid_at,
        currency: payForm.currency,
        exchange_rate: rate,
        amount: amountNum,
        amount_base: amountBase,
      },
    });

    if (payForm.proof_filename || payForm.method !== 'CASH') {
      await api
        .request('/inbound-documents', {
          method: 'POST',
          body: {
            ...(uploadedFileId ? { file_id: uploadedFileId } : {}),
            unit_id: payForm.unit_id,
            doc_kind: 'PAYMENT_PROOF',
            status: 'PENDING_REVIEW',
            confidence: 1,
            parsed_data: {
              source: 'OWNER_PORTAL',
              paymentNumber: createdPay?.number,
              method: payForm.method,
              bank: payForm.method === 'CASH' ? 'Efectivo en Oficina' : payForm.issuer_bank,
              reference: payForm.bank_reference.trim() || refSummary,
              amount: amountNum.toFixed(2),
              currency: payForm.currency,
              amountUsdEquiv: amountBase.toFixed(2),
              paidAt: payForm.paid_at,
              filename: payForm.proof_filename || 'reporte-portal.pdf',
              payer: auth.fullName,
            },
          },
        })
        .catch(() => {});
    }

    toast.success(
      payForm.method === 'CASH' ? 'Pago en efectivo registrado' : 'Comprobante enviado a Administración',
      `Recibo ${createdPay?.number || ''} por ${payForm.currency} ${amountNum.toFixed(2)} pendiente de verificación FIFO.`,
    );
    payModalOpen.value = false;
    await load();
  } catch (err: any) {
    toast.error('No se pudo reportar el pago', err?.data?.message || 'Verifica los datos ingresados.');
  } finally {
    submittingPay.value = false;
  }
}

async function load() {
  if (!auth.isAuthenticated) return;
  loading.value = true;
  try {
    const [annRes, chRes, setRes, rateRes, payRes] = await Promise.allSettled([
      api.request<{ data: any[] }>('/announcements', { query: { '$sort[created_at]': -1 } }),
      api.request<{ data: any[] }>('/charges', { query: { '$sort[due_date]': -1 } }),
      api.request<{ data: any[] }>('/settings'),
      api.request<{ usdVes: number | null }>('/exchange-rates'),
      api.request<{ data: any[] }>('/payments', { query: { '$sort[created_at]': -1, $limit: 20 } }),
    ]);
    if (payRes.status === 'fulfilled') myPayments.value = payRes.value.data ?? [];
    if (annRes.status === 'fulfilled') announcements.value = annRes.value.data ?? [];
    if (chRes.status === 'fulfilled') charges.value = chRes.value.data ?? [];
    if (setRes.status === 'fulfilled') {
      const bankRow = (setRes.value.data ?? []).find((s: any) => s.key === 'bank_account');
      if (bankRow) {
        bankConfig.value = typeof bankRow.value === 'string' ? JSON.parse(bankRow.value) : bankRow.value;
      }
    }
    if (rateRes.status === 'fulfilled' && rateRes.value?.usdVes) {
      bcvRate.value = Number(rateRes.value.usdVes);
    }
  } finally {
    loading.value = false;
  }
}

async function handleLogout() {
  await auth.logout();
  await navigateTo('/login');
}

onMounted(() => {
  loadSeen();
  load();
});
</script>

<template>
  <div class="min-h-screen flex flex-col bg-surface text-on-surface">
    <!-- Header limpio con Campana de Notificaciones al lado del modo oscuro -->
    <header class="h-16 sticky top-0 z-20 bg-surface-lowest/95 backdrop-blur border-b border-outline-variant px-4 lg:px-6 flex items-center justify-between gap-3">
      <div class="flex items-center gap-3 min-w-0">
        <img
          v-if="auth.activeCondominium?.condominium_slug === 'residencias-aracay'"
          src="/logos/residencias-aracay.jpg"
          alt="Logo"
          class="h-10 w-10 rounded-lg object-contain bg-white p-0.5 border border-outline-variant shrink-0"
        />
        <div class="min-w-0">
          <div class="flex items-center gap-2">
            <span class="font-display font-bold text-sm sm:text-base text-primary truncate">
              Portal del Propietario
            </span>
            <UiAppVersionBadge class="hidden sm:inline-flex" />
          </div>
          <div class="text-xs text-on-surface-variant truncate">
            {{ auth.activeCondominium?.condominium_name || 'Condominio' }} · {{ auth.fullName }}
          </div>
        </div>
      </div>

      <div class="flex items-center gap-2">
        <UiBcvRateTicker />

        <!-- Campana interactiva con contador de recibos y avisos no vistos -->
        <div class="relative">
          <button
            type="button"
            class="relative p-2 rounded-lg border border-outline-variant bg-surface-low text-on-surface-variant hover:text-primary hover:border-primary/50 transition-colors"
            title="Recibos y notificaciones recibidas"
            @click="bellOpen = !bellOpen"
          >
            <Icon name="lucide:bell" class="w-4 h-4" />
            <span
              v-if="unreadCount > 0"
              class="absolute -top-1.5 -right-1.5 min-w-[18px] h-[18px] px-1 rounded-full bg-danger text-white text-[10px] font-bold flex items-center justify-center shadow-sm"
            >
              {{ unreadCount }}
            </span>
          </button>

          <!-- Panel desplegable de notificaciones -->
          <div
            v-if="bellOpen"
            class="absolute right-0 mt-2 w-80 sm:w-96 rounded-xl bg-surface-lowest border border-outline-variant shadow-xl overflow-hidden z-40"
          >
            <div class="px-4 py-3 border-b border-outline-variant flex items-center justify-between bg-surface-low">
              <div>
                <div class="text-xs font-bold text-on-surface">Notificaciones y Recibos</div>
                <div class="text-[11px] text-on-surface-variant">
                  {{ unreadCount > 0 ? `${unreadCount} sin visualizar` : 'Todo al día — ya visualizaste tus notificaciones' }}
                </div>
              </div>
              <button type="button" class="text-on-surface-variant hover:text-on-surface" @click="bellOpen = false">
                <Icon name="lucide:x" class="w-4 h-4" />
              </button>
            </div>

            <div class="max-h-80 overflow-y-auto divide-y divide-outline-variant">
              <div v-if="!notifications.length" class="p-6 text-center text-xs text-on-surface-variant">
                No tienes notificaciones recientes.
              </div>
              <button
                v-for="n in notifications"
                :key="n.id"
                type="button"
                class="w-full text-left px-4 py-3 hover:bg-surface-low transition-colors flex items-start justify-between gap-2.5"
                :class="!isSeen(n.id) && 'bg-primary/5'"
                @click="n.kind === 'CHARGE' ? openChargeDetail(n.raw) : openAnnouncementDetail(n.raw)"
              >
                <div class="flex items-start gap-2.5 min-w-0">
                  <div
                    class="mt-0.5 h-7 w-7 rounded-full flex items-center justify-center shrink-0"
                    :class="n.kind === 'CHARGE' ? 'bg-primary/10 text-primary' : 'bg-info-container text-info-on-container'"
                  >
                    <Icon :name="n.kind === 'CHARGE' ? 'lucide:receipt' : 'lucide:megaphone'" class="w-3.5 h-3.5" />
                  </div>
                  <div class="min-w-0">
                    <div class="text-xs font-semibold text-on-surface truncate">{{ n.title }}</div>
                    <div class="text-[11px] text-on-surface-variant truncate">{{ n.subtitle }}</div>
                  </div>
                </div>
                <span
                  v-if="!isSeen(n.id)"
                  class="shrink-0 mt-1 h-2 w-2 rounded-full bg-primary"
                  title="Sin visualizar"
                />
                <span v-else class="shrink-0 text-[10px] text-on-surface-variant">Visto</span>
              </button>
            </div>
          </div>
        </div>

        <a
          href="/ayuda/actores/propietario/"
          target="_blank"
          rel="noopener"
          class="inline-flex items-center gap-1.5 rounded-md border border-outline-variant bg-surface-low px-2.5 py-1.5 text-xs font-medium text-on-surface hover:bg-surface-container transition-colors"
          title="Abrir Manual de Usuario del Propietario"
        >
          <Icon name="lucide:life-buoy" class="w-4 h-4" />
          <span class="hidden sm:inline">Ayuda</span>
        </a>

        <UiAppButton variant="secondary" size="sm" data-tooltip="Alternar entre modo claro y modo oscuro" @click="toggleTheme">
          <span class="inline-flex items-center gap-1.5">
            <Icon :name="colorMode.value === 'dark' ? 'lucide:sun' : 'lucide:moon'" class="w-4 h-4" />
            <span class="hidden sm:inline">{{ colorMode.value === 'dark' ? 'Claro' : 'Oscuro' }}</span>
          </span>
        </UiAppButton>

        <UiAppButton variant="ghost" size="sm" data-tooltip="Cerrar sesión de forma segura" @click="handleLogout">
          <span class="inline-flex items-center gap-1.5">
            <Icon name="lucide:log-out" class="w-4 h-4" />
            <span class="hidden sm:inline">Salir</span>
          </span>
        </UiAppButton>
      </div>
    </header>

    <main class="flex-1 max-w-[1440px] w-full mx-auto px-4 lg:px-8 py-6 space-y-6">
      <!-- Resumen superior dual US$ / Bs. + Botón Reportar Pago -->
      <div class="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div class="rounded-xl bg-surface-lowest border border-outline-variant p-5 flex items-center justify-between">
          <div>
            <div class="text-[11px] font-semibold uppercase tracking-wider text-on-surface-variant">Saldo Pendiente</div>
            <div class="mt-1 text-2xl font-bold tabular-money" :class="totalPendingUsd > 0 ? 'text-danger' : 'text-success'">
              US$ {{ totalPendingUsd.toFixed(2) }}
            </div>
            <div class="text-xs font-mono text-on-surface-variant">Bs. {{ totalPendingVes }} (BCV)</div>
          </div>
          <div class="h-10 w-10 rounded-full bg-primary/10 text-primary flex items-center justify-center">
            <Icon name="lucide:wallet" class="w-5 h-5" />
          </div>
        </div>

        <div class="rounded-xl bg-surface-lowest border border-outline-variant p-5 flex items-center justify-between">
          <div>
            <div class="text-[11px] font-semibold uppercase tracking-wider text-on-surface-variant">Sin Visualizar</div>
            <div class="mt-1 text-2xl font-bold font-display text-on-surface">{{ unreadCount }}</div>
            <div class="text-xs text-on-surface-variant">Recibos y avisos nuevos</div>
          </div>
          <div class="h-10 w-10 rounded-full bg-warning-container text-warning flex items-center justify-center">
            <Icon name="lucide:bell-ring" class="w-5 h-5" />
          </div>
        </div>

        <div class="rounded-xl bg-surface-lowest border border-outline-variant p-5 flex flex-col justify-between gap-2">
          <div class="text-xs text-on-surface-variant">¿Ya realizaste tu Transferencia o Pago Móvil?</div>
          <UiAppButton size="sm" data-tooltip="Registrar los datos de tu transferencia, Pago Móvil o comprobante bancario" @click="openPayModal()">
            <span class="inline-flex items-center gap-1.5">
              <Icon name="lucide:send" class="w-4 h-4" />
              <span>Reportar pago</span>
            </span>
          </UiAppButton>
        </div>
      </div>

      <!-- Tabla interactiva de Mis Cuotas y Recibos -->
      <section class="rounded-xl bg-surface-lowest border border-outline-variant overflow-hidden">
        <div class="px-5 py-4 border-b border-outline-variant flex flex-wrap items-center justify-between gap-2">
          <div>
            <h1 class="font-display text-lg font-bold">Mis Cuotas y Recibos</h1>
            <p class="text-xs text-on-surface-variant">
              Haz clic en cualquier recibo para ver su detalle completo (se descontará automáticamente de tu campana).
            </p>
          </div>
        </div>

        <div class="overflow-x-auto">
          <table class="w-full text-sm">
            <thead class="bg-surface-low text-on-surface-variant text-xs uppercase">
              <tr>
                <th class="text-left px-4 py-3">Recibo</th>
                <th class="text-left px-4 py-3">Concepto</th>
                <th class="text-left px-4 py-3">Vencimiento</th>
                <th class="text-left px-4 py-3">Estado</th>
                <th class="text-right px-4 py-3">Saldo</th>
                <th class="text-right px-4 py-3">Detalle</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-outline-variant">
              <tr v-if="loading">
                <td colspan="6" class="px-4 py-6 text-center text-xs text-on-surface-variant">Cargando recibos…</td>
              </tr>
              <tr v-else-if="!charges.length">
                <td colspan="6" class="px-4 py-6 text-center text-xs text-on-surface-variant">
                  No tienes recibos registrados por ahora.
                </td>
              </tr>
              <tr
                v-for="c in charges"
                :key="c.id"
                class="hover:bg-surface-low/70 cursor-pointer transition-colors"
                :class="!isSeen(`charge:${c.id}`) && 'bg-primary/5'"
                @click="openChargeDetail(c)"
              >
                <td class="px-4 py-3 font-mono text-xs flex items-center gap-2">
                  <span
                    v-if="!isSeen(`charge:${c.id}`)"
                    class="h-2 w-2 rounded-full bg-primary shrink-0"
                    title="Nuevo"
                  />
                  <span>{{ c.number }}</span>
                </td>
                <td class="px-4 py-3 font-medium">{{ c.description }}</td>
                <td class="px-4 py-3 text-xs font-mono">{{ String(c.due_date).slice(0, 10) }}</td>
                <td class="px-4 py-3"><UiAppStatusPill :status="c.status" /></td>
                <td class="px-4 py-3 text-right tabular-money font-semibold">US$ {{ c.balance }}</td>
                <td class="px-4 py-3 text-right">
                  <button
                    type="button"
                    :data-tooltip="
                      isSeen(`charge:${c.id}`)
                        ? 'Recibo ya consultado · Haz clic para ver el recibo PDF o reportar pago'
                        : 'Recibo nuevo · Haz clic para abrir el desglose y descargar el PDF'
                    "
                    class="inline-flex items-center gap-1 px-2 py-1 rounded-md text-xs font-medium text-primary hover:bg-primary/10 transition-colors"
                    @click.stop="openChargeDetail(c)"
                  >
                    <Icon :name="isSeen(`charge:${c.id}`) ? 'lucide:check-check' : 'lucide:eye'" class="w-3.5 h-3.5" />
                    <span>{{ isSeen(`charge:${c.id}`) ? 'Visto' : 'Ver' }}</span>
                  </button>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>

      <!-- Historial de Pagos Reportados por el Propietario -->
      <section v-if="myPayments.length" class="rounded-xl bg-surface-lowest border border-outline-variant overflow-hidden">
        <div class="px-5 py-3.5 border-b border-outline-variant flex items-center justify-between">
          <div>
            <h2 class="font-display text-base font-bold">Mis Pagos Reportados</h2>
            <p class="text-xs text-on-surface-variant">Seguimiento en tiempo real de tus pagos en efectivo, transferencias y Pago Móvil.</p>
          </div>
          <span class="text-xs font-mono text-on-surface-variant">{{ myPayments.length }} registro(s)</span>
        </div>
        <div class="overflow-x-auto">
          <table class="w-full text-sm">
            <thead class="bg-surface-low text-on-surface-variant text-xs uppercase">
              <tr>
                <th class="text-left px-4 py-2.5">N° Correlativo</th>
                <th class="text-left px-4 py-2.5">Método</th>
                <th class="text-left px-4 py-2.5">Referencia / Soporte</th>
                <th class="text-left px-4 py-2.5">Fecha</th>
                <th class="text-right px-4 py-2.5">Monto</th>
                <th class="text-left px-4 py-2.5">Estado</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-outline-variant">
              <tr v-for="p in myPayments" :key="p.id" class="hover:bg-surface-low/50">
                <td class="px-4 py-2.5 font-mono text-xs font-semibold">{{ p.number }}</td>
                <td class="px-4 py-2.5 text-xs">
                  {{ p.method === 'CASH' ? 'Efectivo US$' : p.method === 'MOBILE_PAYMENT' ? 'Pago Móvil' : p.method === 'TRANSFER' ? 'Transferencia' : p.method }}
                </td>
                <td class="px-4 py-2.5 font-mono text-xs text-on-surface-variant">{{ p.bank_reference || '—' }}</td>
                <td class="px-4 py-2.5 font-mono text-xs">{{ String(p.paid_at || '').slice(0, 10) }}</td>
                <td class="px-4 py-2.5 text-right font-mono font-semibold">{{ p.currency }} {{ p.amount }}</td>
                <td class="px-4 py-2.5"><UiAppStatusPill :status="p.status" /></td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>

      <!-- Avisos del Condominio (ancho completo, 2 columnas en fila) -->
      <section class="rounded-xl bg-surface-lowest border border-outline-variant p-6 space-y-4">
        <div class="flex items-center justify-between gap-2">
          <div>
            <h2 class="font-display text-lg font-bold text-on-surface">Avisos del Condominio</h2>
            <p class="text-xs text-on-surface-variant">Comunicados oficiales publicados por la administración.</p>
          </div>
          <span class="text-xs font-mono text-on-surface-variant">{{ announcements.length }} aviso(s)</span>
        </div>

        <div v-if="!announcements.length" class="text-xs text-on-surface-variant py-4">
          No hay avisos publicados recientemente.
        </div>

        <div v-else class="grid grid-cols-1 md:grid-cols-2 gap-4">
          <article
            v-for="a in announcements"
            :key="a.id"
            class="p-5 rounded-xl bg-surface-low border border-outline-variant hover:border-primary/50 cursor-pointer transition-all flex flex-col justify-between gap-2"
            @click="openAnnouncementDetail(a)"
          >
            <div class="flex items-start justify-between gap-3">
              <h3 class="font-semibold text-sm text-on-surface">{{ a.title }}</h3>
              <span
                class="shrink-0 text-[10px] px-2.5 py-0.5 rounded-full font-semibold"
                :class="isSeen(`ann:${a.id}`) ? 'bg-surface-container text-on-surface-variant' : 'bg-primary/15 text-primary'"
              >
                {{ isSeen(`ann:${a.id}`) ? 'Leído' : 'Nuevo' }}
              </span>
            </div>
            <p class="text-xs text-on-surface-variant leading-relaxed line-clamp-3 whitespace-pre-line">{{ a.body }}</p>
          </article>
        </div>
      </section>

      <!-- Código QR y Canales de Pago (cuando estén configurados) -->
      <div v-if="bankConfig" class="max-w-md">
        <UiPaymentQrCard
          :bank="bankConfig.bank || '100% Banco'"
          :account-number="bankConfig.accountNumber || ''"
          :beneficiary="bankConfig.beneficiary || auth.activeCondominium?.condominium_name || ''"
          :tax-id="bankConfig.taxId || ''"
          :payment-email="bankConfig.paymentEmail"
          :pago-movil-enabled="bankConfig.pagoMovilEnabled"
          :pago-movil-bank="bankConfig.pagoMovilBank"
          :pago-movil-phone="bankConfig.pagoMovilPhone"
          :pago-movil-doc-id="bankConfig.pagoMovilDocId"
          :cash-usd-enabled="bankConfig.cashUsdEnabled"
          :cash-usd-notes="bankConfig.cashUsdNotes"
          :amount-usd="totalPendingUsd.toFixed(2)"
          :amount-ves="totalPendingVes"
        />
      </div>
    </main>

    <footer class="border-t border-outline-variant px-4 lg:px-8 py-3 text-[11px] text-on-surface-variant flex flex-wrap items-center justify-between gap-2">
      <div>
        © {{ new Date().getFullYear() }} <strong class="text-on-surface">CondominioSystems</strong> · Portal del Propietario.
      </div>
      <div class="flex items-center gap-3">
        <UiAppVersionBadge show-commit />
      </div>
    </footer>

    <!-- Modal de Detalle de Cuota / Recibo -->
    <div
      v-if="selectedCharge"
      class="fixed inset-0 !mt-0 z-50 bg-black/50 flex items-center justify-center p-4"
      @click.self="selectedCharge = null"
    >
      <div class="w-full max-w-md rounded-xl bg-surface-lowest border border-outline-variant p-6 space-y-4 shadow-xl">
        <div class="flex items-start justify-between gap-3 border-b border-outline-variant pb-3">
          <div>
            <div class="text-xs font-mono text-on-surface-variant">{{ selectedCharge.number }}</div>
            <h3 class="font-display text-base font-bold text-on-surface">{{ selectedCharge.description }}</h3>
          </div>
          <button type="button" class="text-on-surface-variant hover:text-on-surface" @click="selectedCharge = null">
            <Icon name="lucide:x" class="w-4 h-4" />
          </button>
        </div>

        <div class="space-y-2 text-xs">
          <div class="flex justify-between py-1 border-b border-outline-variant">
            <span class="text-on-surface-variant">Estado contable</span>
            <UiAppStatusPill :status="selectedCharge.status" />
          </div>
          <div class="flex justify-between py-1 border-b border-outline-variant">
            <span class="text-on-surface-variant">Fecha de vencimiento</span>
            <span class="font-mono">{{ String(selectedCharge.due_date).slice(0, 10) }}</span>
          </div>
          <div class="flex justify-between py-1 border-b border-outline-variant">
            <span class="text-on-surface-variant">Monto emitido</span>
            <span class="font-mono font-semibold">US$ {{ selectedCharge.amount }}</span>
          </div>
          <div class="flex justify-between py-1 border-b border-outline-variant">
            <span class="text-on-surface-variant">Abonado</span>
            <span class="font-mono text-success">US$ {{ selectedCharge.amount_paid }}</span>
          </div>
          <div class="flex justify-between py-1.5 text-sm font-bold">
            <span>Saldo pendiente</span>
            <span class="font-mono text-danger">US$ {{ selectedCharge.balance }}</span>
          </div>
          <div v-if="bcvRate" class="p-2.5 rounded-lg bg-primary/10 text-primary text-right font-mono font-semibold">
            Equiv. Bs. {{ (Number(selectedCharge.balance || 0) * bcvRate).toFixed(2) }} (BCV {{ bcvRate.toFixed(2) }})
          </div>
        </div>

        <div class="flex flex-wrap justify-end gap-2 pt-2">
          <UiAppButton variant="secondary" size="sm" data-tooltip="Abrir recibo oficial completo con relación de gastos, QR y descarga PDF" @click="openFullReceipt(selectedCharge.unit_id, selectedCharge.id)">
            <span class="inline-flex items-center gap-1.5">
              <Icon name="lucide:file-text" class="w-3.5 h-3.5" />
              <span>Ver Recibo PDF</span>
            </span>
          </UiAppButton>
          <UiAppButton
            v-if="Number(selectedCharge.balance) > 0"
            size="sm"
            data-tooltip="Enviar referencia bancaria y capture del pago de esta cuota"
            @click="const c = selectedCharge; selectedCharge = null; openPayModal(c)"
          >
            Reportar pago
          </UiAppButton>
        </div>
      </div>
    </div>

    <!-- Modal de Detalle de Aviso -->
    <div
      v-if="selectedAnnouncement"
      class="fixed inset-0 !mt-0 z-50 bg-black/50 flex items-center justify-center p-4"
      @click.self="selectedAnnouncement = null"
    >
      <div class="w-full max-w-lg rounded-xl bg-surface-lowest border border-outline-variant p-6 space-y-4 shadow-xl">
        <div class="flex items-start justify-between gap-3 border-b border-outline-variant pb-3">
          <h3 class="font-display text-base font-bold text-on-surface">{{ selectedAnnouncement.title }}</h3>
          <button type="button" class="text-on-surface-variant hover:text-on-surface" @click="selectedAnnouncement = null">
            <Icon name="lucide:x" class="w-4 h-4" />
          </button>
        </div>
        <p class="text-sm text-on-surface-variant whitespace-pre-line leading-relaxed">
          {{ selectedAnnouncement.body }}
        </p>
        <div class="flex justify-end">
          <UiAppButton size="sm" variant="secondary" @click="selectedAnnouncement = null">Cerrar</UiAppButton>
        </div>
      </div>
    </div>

    <!-- Modal Reportar Pago -->
    <div
      v-if="payModalOpen"
      class="fixed inset-0 !mt-0 z-50 bg-black/50 flex items-center justify-center p-4"
      @click.self="payModalOpen = false"
    >
      <form
        class="w-full max-w-md rounded-xl bg-surface-lowest border border-outline-variant p-6 space-y-4 shadow-xl"
        @submit.prevent="submitPaymentReport"
      >
        <div class="flex items-center justify-between border-b border-outline-variant pb-3">
          <h3 class="font-display text-base font-bold">Reportar Pago de Condominio</h3>
          <button type="button" class="text-on-surface-variant hover:text-on-surface" @click="payModalOpen = false">
            <Icon name="lucide:x" class="w-4 h-4" />
          </button>
        </div>

        <div class="grid grid-cols-2 gap-3">
          <div>
            <label class="block text-xs font-medium text-on-surface-variant mb-1">Método</label>
            <select v-model="payForm.method" class="w-full rounded-lg border border-outline-variant bg-surface-low px-3 py-2 text-sm">
              <option value="MOBILE_PAYMENT">Pago Móvil</option>
              <option value="TRANSFER">Transferencia</option>
              <option value="DEPOSIT">Depósito</option>
              <option value="CASH">Efectivo US$</option>
            </select>
          </div>
          <div>
            <label class="block text-xs font-medium text-on-surface-variant mb-1">Moneda</label>
            <select v-model="payForm.currency" class="w-full rounded-lg border border-outline-variant bg-surface-low px-3 py-2 text-sm">
              <option value="VES">Bolívares (Bs.)</option>
              <option value="USD">Dólares (US$)</option>
            </select>
          </div>
          <div>
            <label class="block text-xs font-medium text-on-surface-variant mb-1">Monto pagado</label>
            <input v-model="payForm.amount" type="number" step="0.01" min="0.01" required class="w-full rounded-lg border border-outline-variant bg-surface-low px-3 py-2 text-sm font-mono" />
          </div>
          <div>
            <label class="block text-xs font-medium text-on-surface-variant mb-1">Fecha de pago</label>
            <input v-model="payForm.paid_at" type="date" required class="w-full rounded-lg border border-outline-variant bg-surface-low px-3 py-2 text-sm" />
          </div>
          <template v-if="payForm.method === 'CASH'">
            <div class="col-span-2 p-3 rounded-lg bg-primary/10 border border-primary/20 text-xs text-on-surface space-y-1">
              <div class="font-semibold text-primary">Pago presencial en Efectivo (US$)</div>
              <div class="text-on-surface-variant">
                {{ bankConfig?.cashUsdNotes || 'Entrega en oficina de administración con emisión de recibo de caja.' }}
              </div>
            </div>
            <div class="col-span-2">
              <label class="block text-xs font-medium text-on-surface-variant mb-1">N° Recibo de Caja / Receptor (opcional)</label>
              <input v-model="payForm.bank_reference" placeholder="ej. CAJA-0042 · Entregado en conserjería/oficina" class="w-full rounded-lg border border-outline-variant bg-surface-low px-3 py-2 text-sm font-mono" />
            </div>
            <div class="col-span-2">
              <label class="block text-xs font-medium text-on-surface-variant mb-1">Detalle de billetes / observación (opcional)</label>
              <input v-model="payForm.cash_notes" placeholder="ej. 1 billete de US$ 10 + 1 billete de US$ 5 + sencillo" class="w-full rounded-lg border border-outline-variant bg-surface-low px-3 py-2 text-sm" />
            </div>
          </template>
          <template v-else>
            <div class="col-span-2">
              <label class="block text-xs font-medium text-on-surface-variant mb-1">Banco emisor (SUDEBAN)</label>
              <select v-model="payForm.issuer_bank" class="w-full rounded-lg border border-outline-variant bg-surface-low px-3 py-2 text-sm">
                <option v-for="b in VENEZUELA_BANKS" :key="b.code" :value="b.label">{{ b.label }}</option>
              </select>
            </div>
            <div class="col-span-2">
              <label class="block text-xs font-medium text-on-surface-variant mb-1">Número de referencia bancaria *</label>
              <input v-model="payForm.bank_reference" required placeholder="Últimos 6–8 dígitos de la operación" class="w-full rounded-lg border border-outline-variant bg-surface-low px-3 py-2 text-sm font-mono" />
            </div>
          </template>
          <div class="col-span-2">
            <label class="block text-xs font-medium text-on-surface-variant mb-1">
              {{ payForm.method === 'CASH' ? 'Foto del recibo de caja (opcional · JPG, PNG, PDF)' : 'Capture o comprobante bancario (PDF, JPG, PNG)' }}
            </label>
            <input type="file" accept=".pdf,.jpg,.jpeg,.png" class="w-full text-xs" @change="onProofFileChange" />
          </div>
        </div>

        <div class="flex justify-end gap-2 pt-2">
          <UiAppButton type="button" variant="secondary" @click="payModalOpen = false">Cancelar</UiAppButton>
          <UiAppButton type="submit" :loading="submittingPay">Enviar reporte</UiAppButton>
        </div>
      </form>
    </div>

    <UiUnitReceiptModal :unit-id="receiptUnitId" :charge-id="receiptChargeId" @close="receiptUnitId = null; receiptChargeId = null" />
    <UiAppToastContainer />
  </div>
</template>
