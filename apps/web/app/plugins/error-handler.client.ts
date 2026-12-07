export default defineNuxtPlugin((nuxtApp) => {
  let lastToastAt = 0;

  function notifySafe(err: unknown, context: string) {
    console.error(`[CondominioSystems][${context}]`, err);
    const now = Date.now();
    if (now - lastToastAt < 3000) return;
    lastToastAt = now;

    try {
      const toast = useToastStore();
      const message =
        (err as { data?: { message?: string }; message?: string })?.data?.message ||
        (err as { message?: string })?.message ||
        'Se detectó un error inesperado. Tu sesión sigue activa.';
      toast.error('Error capturado', message);
    } catch {
      // Evita recursión si Pinia aún no está listo
    }
  }

  nuxtApp.hook('vue:error', (err) => {
    notifySafe(err, 'vue:error');
  });

  nuxtApp.hook('app:error', (err) => {
    notifySafe(err, 'app:error');
  });

  window.addEventListener('error', (event) => {
    notifySafe(event.error ?? event.message, 'window:error');
  });

  window.addEventListener('unhandledrejection', (event) => {
    event.preventDefault();
    notifySafe(event.reason, 'window:unhandledrejection');
  });
});
