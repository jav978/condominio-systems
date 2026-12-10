import { defineConfig } from 'astro/config';
import starlight from '@astrojs/starlight';

export default defineConfig({
  base: '/ayuda',
  outDir: process.env.VERCEL ? './dist' : '../web/public/ayuda',
  server: { port: 4322 },
  integrations: [
    starlight({
      title: 'Manual de Usuario · CondominioSystems',
      defaultLocale: 'root',
      locales: {
        root: {
          label: 'Español',
          lang: 'es',
        },
      },
      sidebar: [
        { label: 'Inicio', link: '/' },
        {
          label: 'Ciclo de Vida (Resumen General)',
          items: [
            { label: '1. Autenticación y Sesión Única', slug: 'ciclo-de-vida/01-autenticacion' },
            { label: '2. Panorama General de Módulos', slug: 'ciclo-de-vida/02-operacion-diaria' },
            { label: '3. Cierre de Sesión y Seguridad', slug: 'ciclo-de-vida/03-cierre-sesion' },
          ],
        },
        {
          label: 'Guía Detallada por Módulo',
          items: [
            { label: 'Dashboard Principal', slug: 'modulos/dashboard' },
            { label: 'Unidades, Alícuotas y Recibos', slug: 'modulos/unidades' },
            { label: 'Personas (CRM)', slug: 'modulos/personas' },
            { label: 'Finanzas (Gastos, Períodos y Pagos)', slug: 'modulos/finanzas' },
            { label: 'Morosidad y Cobranza', slug: 'modulos/morosidad' },
            { label: 'Bandeja de Ingesta', slug: 'modulos/bandeja' },
            { label: 'Avisos y Comunicados', slug: 'modulos/avisos' },
            { label: 'Auditoría Inmutable', slug: 'modulos/auditoria' },
            { label: 'Configuración y Branding', slug: 'modulos/configuracion' },
            { label: 'Portal del Propietario', slug: 'modulos/portal' },
          ],
        },
        {
          label: 'Guías por Tipo de Usuario (Actores)',
          items: [
            { label: 'Administrador (ADMIN / SUPER_ADMIN)', slug: 'actores/administrador' },
            { label: 'Junta de Condominio (BOARD)', slug: 'actores/junta' },
            { label: 'Operador Administrativo (STAFF)', slug: 'actores/operador' },
            { label: 'Propietario / Residente (OWNER)', slug: 'actores/propietario' },
          ],
        },
      ],
    }),
  ],
});
