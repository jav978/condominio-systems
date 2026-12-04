export type AppRole = 'SUPER_ADMIN' | 'ADMIN' | 'BOARD' | 'STAFF' | 'OWNER' | 'RESIDENT';

export interface NavItemDef {
  label: string;
  to: string;
  icon: string;
  roles: AppRole[];
  hasBadge?: boolean;
}

export const ADMIN_NAV_ITEMS: NavItemDef[] = [
  { label: 'Inicio', to: '/app', icon: 'lucide:home', roles: ['SUPER_ADMIN', 'ADMIN', 'BOARD'] },
  { label: 'Bandeja', to: '/app/bandeja', icon: 'lucide:inbox', roles: ['SUPER_ADMIN', 'ADMIN'], hasBadge: true },
  { label: 'Finanzas', to: '/app/finanzas', icon: 'lucide:credit-card', roles: ['SUPER_ADMIN', 'ADMIN', 'BOARD'] },
  { label: 'Morosidad / CxC', to: '/app/morosidad', icon: 'lucide:clock-alert', roles: ['SUPER_ADMIN', 'ADMIN', 'BOARD'] },
  { label: 'Unidades', to: '/app/unidades', icon: 'lucide:building-2', roles: ['SUPER_ADMIN', 'ADMIN', 'BOARD', 'STAFF'] },
  { label: 'Personas (CRM)', to: '/app/personas', icon: 'lucide:users', roles: ['SUPER_ADMIN', 'ADMIN', 'STAFF'] },
  { label: 'Avisos', to: '/app/avisos', icon: 'lucide:megaphone', roles: ['SUPER_ADMIN', 'ADMIN', 'BOARD', 'STAFF'] },
  { label: 'Reportes', to: '/app/reportes', icon: 'lucide:bar-chart-3', roles: ['SUPER_ADMIN', 'ADMIN', 'BOARD'] },
  { label: 'Auditoría', to: '/app/auditoria', icon: 'lucide:shield-check', roles: ['SUPER_ADMIN', 'ADMIN', 'BOARD'] },
  { label: 'Configuración', to: '/app/configuracion', icon: 'lucide:settings', roles: ['SUPER_ADMIN', 'ADMIN'] },
];

export function getDefaultRouteForRole(role: AppRole): string {
  switch (role) {
    case 'SUPER_ADMIN':
    case 'ADMIN':
    case 'BOARD':
      return '/app';
    case 'STAFF':
      return '/app/unidades';
    case 'OWNER':
    case 'RESIDENT':
      return '/portal';
  }
}

export function canAccessRoute(role: AppRole, path: string): boolean {
  if (role === 'SUPER_ADMIN' || role === 'ADMIN') return true;
  if (path.startsWith('/portal')) {
    return ['OWNER', 'RESIDENT'].includes(role);
  }
  const matched = ADMIN_NAV_ITEMS.find((item) =>
    item.to === '/app' ? path === '/app' : path === item.to || path.startsWith(`${item.to}/`),
  );
  if (!matched) return false;
  return matched.roles.includes(role);
}
