<script setup lang="ts">
defineProps<{
  label: string;
  value: string | number;
  hint?: string;
  icon?: string;
  badge?: string;
  mono?: boolean;
  tone?: 'default' | 'success' | 'warning' | 'danger';
}>();
</script>

<template>
  <div
    class="rounded-xl bg-surface-lowest dark:bg-surface-container border border-outline-variant p-5 flex flex-col justify-between gap-3"
  >
    <div v-if="icon" class="w-9 h-9 rounded-full flex items-center justify-center bg-primary/10 text-primary">
      <Icon :name="icon" class="w-4 h-4" />
    </div>
    <div>
      <div class="text-[11px] font-semibold uppercase tracking-wider text-on-surface-variant">
        {{ label }}
      </div>
      <div class="mt-1.5 flex items-baseline gap-2 flex-wrap">
        <div
          class="text-2xl font-bold tracking-tight"
          :class="[
            mono ? 'tabular-money' : 'font-display',
            tone === 'success' && 'text-success',
            tone === 'warning' && 'text-warning',
            tone === 'danger' && 'text-danger',
            (!tone || tone === 'default') && 'text-on-surface',
          ]"
        >
          {{ value }}
        </div>
        <span
          v-if="badge"
          class="inline-flex items-center px-1.5 py-0.5 rounded text-[11px] font-semibold"
          :class="
            tone === 'danger'
              ? 'bg-danger-container text-danger-on-container'
              : tone === 'warning'
                ? 'bg-warning-container text-warning-on-container'
                : 'bg-primary/10 text-primary'
          "
        >
          {{ badge }}
        </span>
      </div>
      <div v-if="hint" class="mt-1 text-xs text-on-surface-variant">{{ hint }}</div>
    </div>
  </div>
</template>
