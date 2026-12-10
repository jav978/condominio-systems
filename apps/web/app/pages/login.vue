<script setup lang="ts">
import { getDefaultRouteForRole } from '~/utils/rbac';

const auth = useAuthStore();
const config = useRuntimeConfig();
const { colorMode, toggleTheme } = useThemeToggle();

const email = ref('');
const password = ref('');
const loading = ref(false);
const errorMsg = ref('');

const showForgot = ref(false);
const forgotEmail = ref('');
const forgotLoading = ref(false);
const forgotMsg = ref('');

const showDemoAccounts = computed(() => Boolean(config.public.showDemoAccounts));

const demoAccounts = [
  { label: 'Superadmin Global', role: 'SUPER_ADMIN', email: 'superadmin@condominio.local', pass: 'ChangeMe123!' },
  { label: 'Admin Aracay', role: 'ADMIN', email: 'admin.aracay@gmail.com', pass: 'Condo2026!' },
  { label: 'Admin Torre Negrín', role: 'ADMIN', email: 'admin.torrenegrin@gmail.com', pass: 'Condo2026!' },
  { label: 'Junta / Tesorero', role: 'BOARD', email: 'junta.aracay@gmail.com', pass: 'Condo2026!' },
  { label: 'Operador (Staff)', role: 'STAFF', email: 'operador.aracay@gmail.com', pass: 'Condo2026!' },
  { label: 'Propietario Efectivo (2-D)', role: 'OWNER', email: 'propietario.aracay@gmail.com', pass: 'Condo2026!' },
  { label: 'Propietario Capture (8-D)', role: 'OWNER', email: 'vecino.aracay@gmail.com', pass: 'Condo2026!' },
];

function fillDemo(demoEmail: string, demoPass = 'Condo2026!') {
  email.value = demoEmail;
  password.value = demoPass;
  errorMsg.value = '';
}

function stripSpaces(field: 'email' | 'password' | 'forgot') {
  if (field === 'email') email.value = email.value.replace(/\s+/g, '');
  else if (field === 'password') password.value = password.value.replace(/\s+/g, '');
  else forgotEmail.value = forgotEmail.value.replace(/\s+/g, '');
}

async function submit() {
  stripSpaces('email');
  stripSpaces('password');
  errorMsg.value = '';
  loading.value = true;
  try {
    await auth.login(email.value, password.value);
    await navigateTo(getDefaultRouteForRole(auth.activeRole));
  } catch (err: any) {
    const apiMsg = err?.data?.message || err?.response?._data?.message;
    errorMsg.value = apiMsg
      ? apiMsg
      : !err?.statusCode
        ? 'No se puede conectar con la API (verifica que apps/api esté corriendo en el puerto 3040).'
        : `Error de autenticación (${err.statusCode}).`;
  } finally {
    loading.value = false;
  }
}

async function submitForgot() {
  forgotMsg.value = '';
  forgotLoading.value = true;
  try {
    const res = await $fetch<{ message?: string }>(`${config.public.apiUrl}/auth-management`, {
      method: 'POST',
      body: { action: 'forgot', email: forgotEmail.value },
    });
    forgotMsg.value =
      res.message ||
      'Si el correo está registrado, recibirás instrucciones para restablecer tu contraseña.';
  } catch {
    forgotMsg.value = 'No se pudo procesar la solicitud en este momento. Intenta de nuevo.';
  } finally {
    forgotLoading.value = false;
  }
}
</script>

<template>
  <main class="min-h-screen flex items-center justify-center p-6 bg-surface">
    <div
      class="w-full max-w-md rounded-lg bg-surface-lowest dark:bg-surface-container border border-outline-variant p-8 space-y-6 shadow-sm"
    >
      <div class="flex items-start justify-between gap-3">
        <div class="flex items-center gap-3">
          <img
            src="/logos/residencias-aracay.jpg"
            alt="Edificio Residencias Aracay"
            class="h-14 w-14 rounded-md object-contain bg-white p-1 border border-outline-variant shrink-0"
          />
          <div>
            <div class="flex items-center gap-1.5 flex-wrap">
              <span class="inline-block px-2 py-0.5 rounded-full text-[11px] font-semibold bg-primary/10 text-primary">
                CondominioSystems
              </span>
              <UiAppVersionBadge />
            </div>
            <h1 class="mt-1 font-display text-xl font-bold text-on-surface leading-tight">
              Edificio Residencias Aracay
            </h1>
            <p class="text-xs text-on-surface-variant">
              RIF: J-00319467-0 · Portal Administrativo y Propietarios
            </p>
          </div>
        </div>
        <button
          type="button"
          data-tooltip="Alternar entre modo claro y modo oscuro"
          class="px-2.5 py-1.5 rounded border border-outline-variant text-xs text-on-surface-variant hover:bg-surface-low shrink-0"
          @click="toggleTheme"
        >
          <Icon :name="colorMode.value === 'dark' ? 'lucide:sun' : 'lucide:moon'" class="w-4 h-4" />
        </button>
      </div>

      <div
        v-if="errorMsg"
        class="p-3 rounded bg-danger-container text-danger-on-container border border-danger/30 text-sm font-medium"
      >
        {{ errorMsg }}
      </div>

      <!-- Formulario de Login -->
      <form v-if="!showForgot" class="space-y-4" @submit.prevent="submit">
        <div>
          <label class="block text-xs font-medium text-on-surface-variant mb-1" for="email">
            Correo electrónico
          </label>
          <input
            id="email"
            v-model="email"
            type="email"
            required
            placeholder="correo@ejemplo.com"
            autocomplete="email"
            @keydown.space.prevent
            @input="stripSpaces('email')"
            class="w-full rounded border border-outline-variant bg-surface-low px-3 py-2 text-sm text-on-surface focus:outline-none focus:ring-2 focus:ring-primary"
          />
        </div>

        <div>
          <div class="flex items-center justify-between mb-1">
            <label class="block text-xs font-medium text-on-surface-variant" for="password">
              Contraseña
            </label>
            <button
              type="button"
              class="text-xs text-primary hover:underline"
              @click="showForgot = true; forgotEmail = email; forgotMsg = ''"
            >
              ¿Olvidaste tu contraseña?
            </button>
          </div>
          <input
            id="password"
            v-model="password"
            type="password"
            required
            autocomplete="current-password"
            @keydown.space.prevent
            @input="stripSpaces('password')"
            class="w-full rounded border border-outline-variant bg-surface-low px-3 py-2 text-sm text-on-surface focus:outline-none focus:ring-2 focus:ring-primary"
          />
        </div>

        <UiAppButton type="submit" :loading="loading" class="w-full">
          Entrar al sistema
        </UiAppButton>
      </form>

      <!-- Formulario de Recuperación -->
      <form v-else class="space-y-4" @submit.prevent="submitForgot">
        <div>
          <h2 class="text-sm font-semibold text-on-surface">Recuperar contraseña</h2>
          <p class="text-xs text-on-surface-variant mt-0.5">
            Ingresa tu correo registrado y te enviaremos un enlace seguro para restablecerla.
          </p>
        </div>

        <div
          v-if="forgotMsg"
          class="p-3 rounded bg-primary/10 text-primary border border-primary/20 text-xs font-medium"
        >
          {{ forgotMsg }}
        </div>

        <div>
          <label class="block text-xs font-medium text-on-surface-variant mb-1" for="forgot-email">
            Correo electrónico
          </label>
          <input
            id="forgot-email"
            v-model="forgotEmail"
            type="email"
            required
            autocomplete="email"
            @keydown.space.prevent
            @input="stripSpaces('email')"
            class="w-full rounded border border-outline-variant bg-surface-low px-3 py-2 text-sm text-on-surface focus:outline-none focus:ring-2 focus:ring-primary"
          />
        </div>

        <div class="flex gap-2">
          <UiAppButton type="submit" :loading="forgotLoading" class="flex-1">
            Enviar enlace
          </UiAppButton>
          <UiAppButton type="button" variant="secondary" @click="showForgot = false">
            Volver
          </UiAppButton>
        </div>
      </form>

      <div v-if="showDemoAccounts && !showForgot" class="pt-4 border-t border-outline-variant space-y-2">
        <p class="text-xs font-medium text-on-surface-variant">
          Accesos rápidos de prueba (solo desarrollo · clave <span class="font-mono">Condo2026!</span>):
        </p>
        <div class="grid grid-cols-2 gap-2">
          <button
            v-for="acc in demoAccounts"
            :key="acc.email"
            type="button"
            class="text-left p-2 rounded border border-outline-variant bg-surface-low hover:border-primary transition-colors"
            @click="fillDemo(acc.email, acc.pass)"
          >
            <div class="text-xs font-semibold text-on-surface">{{ acc.label }}</div>
            <div class="text-[11px] font-mono text-on-surface-variant truncate">{{ acc.email }}</div>
          </button>
        </div>
      </div>
    </div>
  </main>
</template>
