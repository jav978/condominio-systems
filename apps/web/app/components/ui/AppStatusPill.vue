<script setup lang="ts">
const props = defineProps<{ status: string }>();

const MAP: Record<string, { label: string; cls: string }> = {
  PAID: { label: 'Pagado', cls: 'bg-success-container text-success-on-container' },
  APPROVED: { label: 'Aprobado', cls: 'bg-success-container text-success-on-container' },
  VERIFIED: { label: 'Verificado', cls: 'bg-success-container text-success-on-container' },
  READY: { label: 'Listo', cls: 'bg-success-container text-success-on-container' },
  ISSUED: { label: 'Emitido', cls: 'bg-success-container text-success-on-container' },
  BILLED: { label: 'Facturado', cls: 'bg-success-container text-success-on-container' },

  PENDING: { label: 'Pendiente', cls: 'bg-warning-container text-warning-on-container' },
  PENDING_REVIEW: { label: 'Por revisar', cls: 'bg-warning-container text-warning-on-container' },
  PENDING_APPROVAL: { label: 'Por aprobar', cls: 'bg-warning-container text-warning-on-container' },
  REPORTED: { label: 'Reportado', cls: 'bg-warning-container text-warning-on-container' },
  OPEN: { label: 'Abierto', cls: 'bg-warning-container text-warning-on-container' },
  QUEUED: { label: 'En cola', cls: 'bg-warning-container text-warning-on-container' },

  PARTIAL: { label: 'Parcial', cls: 'bg-info-container text-info-on-container' },
  PARSED: { label: 'Parseado', cls: 'bg-info-container text-info-on-container' },
  RUNNING: { label: 'Generando', cls: 'bg-info-container text-info-on-container' },
  DRAFT: { label: 'Borrador', cls: 'bg-surface-high text-on-surface-variant' },
  CLOSED: { label: 'Cerrado', cls: 'bg-surface-high text-on-surface-variant' },

  OVERDUE: { label: 'Vencido', cls: 'bg-danger-container text-danger-on-container' },
  REJECTED: { label: 'Rechazado', cls: 'bg-danger-container text-danger-on-container' },
  QUARANTINED: { label: 'Cuarentena', cls: 'bg-danger-container text-danger-on-container' },
  FAILED: { label: 'Error', cls: 'bg-danger-container text-danger-on-container' },
  VOID: { label: 'Anulado', cls: 'bg-danger-container text-danger-on-container' },
};

const meta = computed(() => MAP[props.status] ?? {
  label: props.status,
  cls: 'bg-surface-high text-on-surface-variant',
});
</script>

<template>
  <span class="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold" :class="meta.cls">
    {{ meta.label }}
  </span>
</template>
