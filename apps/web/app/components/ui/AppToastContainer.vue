<script setup lang="ts">
const toast = useToastStore();

const toneClasses: Record<string, string> = {
  success: 'bg-success-container text-success-on-container border-success/40',
  error: 'bg-danger-container text-danger-on-container border-danger/40',
  warning: 'bg-warning-container text-warning-on-container border-warning/40',
  info: 'bg-info-container text-info-on-container border-info/40',
};
</script>

<template>
  <div
    class="fixed bottom-5 right-5 z-50 flex flex-col gap-2.5 max-w-sm w-full pointer-events-none"
    aria-live="polite"
  >
    <div
      v-for="item in toast.items"
      :key="item.id"
      class="pointer-events-auto rounded-md border px-4 py-3 shadow-lg flex items-start justify-between gap-3 transition-all"
      :class="toneClasses[item.type]"
    >
      <div class="min-w-0">
        <div class="text-sm font-semibold">{{ item.title }}</div>
        <div v-if="item.message" class="text-xs opacity-90 mt-0.5">{{ item.message }}</div>
      </div>
      <button
        type="button"
        class="text-xs opacity-70 hover:opacity-100 px-1"
        aria-label="Cerrar notificación"
        @click="toast.remove(item.id)"
      >
        <Icon name="lucide:x" class="w-4 h-4" />
      </button>
    </div>
  </div>
</template>
