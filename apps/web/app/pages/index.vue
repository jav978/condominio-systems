<script setup lang="ts">
import { getDefaultRouteForRole } from '~/utils/rbac';
const auth = useAuthStore();
onMounted(() => {
  auth.hydrateFromStorage();
  navigateTo(auth.isAuthenticated ? getDefaultRouteForRole(auth.activeRole) : '/login', { replace: true });
});
</script>

<template>
  <div class="min-h-screen flex items-center justify-center bg-surface text-on-surface-variant text-sm">
    Cargando CondominioSystems…
  </div>
</template>
