<script setup lang="ts">
import { getDefaultRouteForRole } from '~/utils/rbac';

const auth = useAuthStore();

onMounted(() => {
  auth.hydrateFromStorage();
  if (!auth.isAuthenticated) {
    navigateTo('/login', { replace: true });
  } else {
    navigateTo(getDefaultRouteForRole(auth.activeRole), { replace: true });
  }
});
</script>

<template>
  <div class="min-h-screen flex items-center justify-center bg-surface text-on-surface-variant text-sm">
    Redirigiendo…
  </div>
</template>
