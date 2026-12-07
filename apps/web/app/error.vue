<script setup lang="ts">
import type { NuxtError } from '#app';

const props = defineProps<{
  error: NuxtError;
}>();

const isNotFound = computed(() => props.error?.statusCode === 404);

const title = computed(() =>
  isNotFound.value ? 'Página no encontrada' : 'Ocurrió un error inesperado',
);

const description = computed(() =>
  isNotFound.value
    ? 'La ruta que intentas abrir no existe o fue movida.'
    : 'Capturamos una excepción inesperada para proteger tu sesión. Puedes volver al panel o reintentar.',
);

function goHome() {
  clearError({ redirect: '/app' });
}

function reload() {
  clearError();
  if (import.meta.client) {
    window.location.reload();
  }
}
</script>

<template>
  <div class="min-h-screen flex items-center justify-center bg-surface px-4 py-12">
    <div class="w-full max-w-md rounded-xl border border-outline-variant bg-surface-container p-6 shadow-sm space-y-4 text-center">
      <div class="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-danger/10 text-danger font-bold text-lg">
        {{ error?.statusCode || '!' }}
      </div>
      <div class="space-y-1">
        <h1 class="text-lg font-semibold text-on-surface">{{ title }}</h1>
        <p class="text-sm text-on-surface-variant">{{ description }}</p>
      </div>
      <p
        v-if="error?.statusMessage || error?.message"
        class="rounded-lg bg-surface-low px-3 py-2 text-xs font-mono text-on-surface-variant break-words"
      >
        {{ error?.statusMessage || error?.message }}
      </p>
      <div class="flex items-center justify-center gap-3 pt-2">
        <button
          type="button"
          class="rounded-lg bg-primary px-4 py-2 text-sm font-medium text-on-primary hover:opacity-90 transition"
          @click="goHome"
        >
          Volver al inicio
        </button>
        <button
          type="button"
          class="rounded-lg border border-outline-variant bg-surface-low px-4 py-2 text-sm font-medium text-on-surface hover:bg-surface-high transition"
          @click="reload"
        >
          Reintentar
        </button>
      </div>
    </div>
  </div>
</template>
