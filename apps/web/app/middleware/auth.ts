import { canAccessRoute, getDefaultRouteForRole } from '~/utils/rbac';

export default defineNuxtRouteMiddleware((to) => {
  const auth = useAuthStore();
  if (!auth.isAuthenticated) {
    auth.hydrateFromStorage();
  }
  if (!auth.isAuthenticated) {
    return navigateTo('/login');
  }

  const role = auth.activeRole;
  if (!canAccessRoute(role, to.path)) {
    return navigateTo(getDefaultRouteForRole(role), { replace: true });
  }
});
