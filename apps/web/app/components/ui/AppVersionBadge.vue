<script setup lang="ts">
const props = withDefaults(
  defineProps<{
    showCommit?: boolean;
  }>(),
  {
    showCommit: false,
  },
);

const config = useRuntimeConfig();

const versionTag = computed(() => String(config.public.appVersion || 'v0.1.1-alpha'));
const commitSha = computed(() => String(config.public.appCommit || '').trim());
const tooltipText = computed(() =>
  commitSha.value
    ? `Versión CondominioSystems ${versionTag.value} · Build ${commitSha.value}`
    : `Versión CondominioSystems ${versionTag.value}`,
);
</script>

<template>
  <span
    :data-tooltip="tooltipText"
    class="inline-flex items-center gap-1 px-2 py-0.5 rounded-full border border-outline-variant bg-surface-low text-[10.5px] font-mono font-medium text-on-surface-variant select-none shrink-0"
  >
    <Icon name="lucide:tag" class="w-3 h-3 text-primary/80 shrink-0" />
    <span>{{ versionTag }}</span>
    <span v-if="props.showCommit && commitSha" class="text-on-surface-variant/75">· {{ commitSha }}</span>
  </span>
</template>
