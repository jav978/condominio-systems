export function useApi() {
  const config = useRuntimeConfig();
  const auth = useAuthStore();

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
        headers: buildHeaders(),
      });
    } catch (err: any) {
      if (err?.statusCode === 401 && (await auth.refreshSession())) {
        return await $fetch<T>(`${config.public.apiUrl}${path}`, {
          method: options.method ?? 'GET',
          body: options.body,
          query: options.query,
          headers: buildHeaders(),
        });
      }
      throw err;
    }
  }

  return { request };
}
