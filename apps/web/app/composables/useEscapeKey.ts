export function useEscapeKey(onEscape: () => void, isActive?: Ref<boolean> | ComputedRef<boolean>) {
  function handler(e: KeyboardEvent) {
    if (e.key !== 'Escape') return;
    if (isActive && !isActive.value) return;
    e.preventDefault();
    onEscape();
  }

  onMounted(() => {
    if (import.meta.client) {
      window.addEventListener('keydown', handler);
    }
  });

  onBeforeUnmount(() => {
    if (import.meta.client) {
      window.removeEventListener('keydown', handler);
    }
  });
}
