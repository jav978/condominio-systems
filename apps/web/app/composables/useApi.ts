export function useApi() {
  const config = useRuntimeConfig();
  const auth = useAuthStore();
  const toast = useToastStore();

  async function request<T>(
    path: string,
    options: { method?: 'GET' | 'POST' | 'PATCH' | 'DELETE'; body?: any; query?: Record<string, any> } = {},
  ): Promise<T> {
    const buildHeaders = () => {
      const headers: Record<string, string> = {};
      if (auth.accessToken) headers.Authorization = `Bearer ${auth.accessToken}`;
      if (auth.activeCondominiumId) headers['x-condominium-id'] = auth.activeCondominiumId;
      return headers;
    };

    try {
      return await $fetch<T>(`${config.public.apiUrl}${path}`, {
        method: options.method ?? 'GET',
        body: options.body,
        query: options.query,
        credentials: 'include',
        headers: buildHeaders(),
      });
    } catch (err: any) {
      const status = err?.status ?? err?.statusCode ?? err?.response?.status;
      if (status === 401) {
        const refreshed = await auth.refreshSession();
        if (refreshed) {
          return await $fetch<T>(`${config.public.apiUrl}${path}`, {
            method: options.method ?? 'GET',
            body: options.body,
            query: options.query,
            credentials: 'include',
            headers: buildHeaders(),
          });
        }
        const apiMsg = err?.data?.message || err?.response?._data?.message;
        auth.clearSession();
        if (import.meta.client && window.location.pathname !== '/login') {
          toast.warning('Sesión finalizada', apiMsg || 'Por seguridad, inicia sesión nuevamente.');
          await navigateTo('/login', { replace: true });
        }
      }
      throw err;
    }
  }

  return { request };
}
