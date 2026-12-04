<script setup lang="ts">
defineProps<{
  variant?: 'primary' | 'secondary' | 'ghost' | 'danger';
  size?: 'sm' | 'md';
  loading?: boolean;
  type?: 'button' | 'submit';
}>();
</script>

<template>
  <button
    :type="type ?? 'button'"
    :disabled="loading"
    class="inline-flex items-center justify-center gap-2 rounded font-medium transition-colors duration-150 disabled:opacity-50"
    :class="[
      size === 'sm' ? 'px-3 py-1.5 text-xs' : 'px-4 py-2 text-sm',
      (!variant || variant === 'primary') &&
        'bg-primary text-primary-on hover:bg-primary-container hover:text-primary-on-container',
      variant === 'secondary' &&
        'bg-surface-low text-on-surface border border-outline-variant hover:bg-surface-container',
      variant === 'ghost' && 'text-on-surface-variant hover:bg-surface-low hover:text-on-surface',
      variant === 'danger' && 'bg-danger text-danger-on hover:opacity-90',
    ]"
  >
    <span v-if="loading" class="w-3.5 h-3.5 border-2 border-current border-t-transparent rounded-full animate-spin" />
    <slot />
  </button>
</template>
