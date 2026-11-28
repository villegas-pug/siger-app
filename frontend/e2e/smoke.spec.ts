// Humo: arranque, acceso por rol, error de credenciales y tablero en cada viewport.
import { test, expect } from '@playwright/test';
import { expectNoHorizontalScroll, login, openNavigation } from './helpers';

test('muestra el acceso institucional y rechaza credenciales inválidas', async ({ page }) => {
  await page.goto('/login');
  await expect(page.getByRole('heading', { name: /Sistema Inteligente/ })).toBeVisible();
  await page.getByLabel('Usuario').fill('admin');
  await page.getByLabel('Contraseña', { exact: true }).fill('incorrecta1');
  await page.getByRole('button', { name: 'Ingresar a la sala' }).click();
  await expect(page.getByRole('alert')).toContainText('Usuario o contraseña incorrectos');
});

test('el administrador entra al tablero y ve el menú de administración', async ({ page }) => {
  await login(page, 'admin');
  await expect(page.getByRole('heading', { name: 'Pasajeros con mayor score del día' })).toBeVisible({ timeout: 20_000 });
  await openNavigation(page);
  await expect(page.getByRole('link', { name: /Bitácora/ })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Calcular scores' })).toBeVisible();
  await expectNoHorizontalScroll(page);
  await page.screenshot({ path: `e2e-report/dashboard-${test.info().project.name}.png`, fullPage: true });
});

test('un usuario sin permiso de Vuelos no ve el enlace y la URL directa se rechaza', async ({ page }) => {
  await login(page, 'atenas');
  await expect(page.getByRole('heading', { name: 'Pasajeros con mayor score del día' })).toBeVisible({ timeout: 20_000 });
  await openNavigation(page);
  const menu = page.getByRole('navigation', { name: 'Menú principal' });
  await expect(menu).toBeVisible();
  await expect(menu.getByRole('link', { name: /^Vuelos/ })).toHaveCount(0);
  await page.goto('/vuelos');
  await expect(page).toHaveURL(/\/$/);
  await expect(page.locator('.mat-mdc-snack-bar-container')).toContainText('Acceso denegado: su perfil no tiene permiso para este módulo.');
});
