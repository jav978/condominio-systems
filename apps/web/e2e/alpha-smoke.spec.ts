import { expect, test } from '@playwright/test';

test.describe('CondominioSystems v0.1 Alfa — Smoke E2E', () => {
  test('redirige a /login y permite alternar modo claro/oscuro', async ({ page }) => {
    await page.goto('/');
    await expect(page).toHaveURL(/\/login/);
    await expect(page.getByRole('heading', { name: /iniciar sesión/i })).toBeVisible();

    const html = page.locator('html');
    const toggle = page.getByRole('button', { name: /☀️|🌙/ });
    await toggle.click();
    await expect(html).toHaveAttribute('class', /dark|light/);
  });

  test('flujo autenticado básico del administrador (requiere API + seeds activos)', async ({ page }) => {
    test.skip(!process.env.E2E_ADMIN_PASSWORD, 'Define E2E_ADMIN_PASSWORD para ejecutar el flujo completo');

    await page.goto('/login');
    await page.getByLabel(/correo electrónico/i).fill(process.env.E2E_ADMIN_EMAIL || 'admin@torrenegrin.local');
    await page.getByLabel(/contraseña/i).fill(process.env.E2E_ADMIN_PASSWORD!);
    await page.getByRole('button', { name: /entrar al panel/i }).click();

    await expect(page).toHaveURL(/\/app$/);
    await expect(page.getByText(/panel principal/i)).toBeVisible();

    // Navegación por módulos Alfa
    for (const link of ['Bandeja', 'Finanzas', 'Unidades', 'Personas (CRM)', 'Avisos', 'Reportes']) {
      await page.getByRole('link', { name: new RegExp(link, 'i') }).click();
      await expect(page.locator('h1')).toBeVisible();
    }
  });
});
