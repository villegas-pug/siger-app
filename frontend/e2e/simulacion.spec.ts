// Estados de error y herramientas de simulación (inyección de fallos, restablecer datos) y búsqueda global en móvil.
import { expect, test } from '@playwright/test';
import { expectNoHorizontalScroll, login } from './helpers';

test.describe('Simulación y estados de error', () => {
  test('un fallo inyectado en Vuelos muestra el error con "Reintentar" y se recupera al quitarlo', async ({ page }) => {
    await login(page, 'admin');
    await page.evaluate(() => localStorage.setItem('siger-mock-faults', JSON.stringify(['/api/vuelos'])));
    await page.goto('/vuelos');
    const alert = page.getByRole('alert').filter({ hasText: 'No se pudo cargar el listado de vuelos' });
    await expect(alert).toBeVisible({ timeout: 20_000 });
    await expectNoHorizontalScroll(page);

    await page.evaluate(() => localStorage.removeItem('siger-mock-faults'));
    await alert.getByRole('button', { name: 'Reintentar' }).click();
    await expect(page.getByRole('heading', { name: /Centro de Control de Vuelos/ })).toBeVisible();
    await expect(alert).toHaveCount(0, { timeout: 20_000 });
  });

  test('el panel de simulación activa y quita fallos desde el menú de usuario', async ({ page }) => {
    await login(page, 'admin');
    await page.locator('.user-btn').click();
    await page.getByRole('menuitem', { name: 'Simulación y datos demo' }).click();
    const dialog = page.getByRole('dialog');
    await expect(dialog.getByRole('heading', { name: /Simulación del servicio/ })).toBeVisible();
    await dialog.getByRole('checkbox', { name: 'Vuelos' }).check();
    expect(await page.evaluate(() => localStorage.getItem('siger-mock-faults'))).toContain('/api/vuelos');
    await dialog.getByRole('button', { name: 'Quitar fallos' }).click();
    expect(await page.evaluate(() => localStorage.getItem('siger-mock-faults'))).toBeNull();
    await dialog.getByRole('button', { name: 'Cerrar' }).click();
  });

  test('restablecer datos demo cierra la sesión y deja el prototipo en estado inicial', async ({ page }) => {
    await login(page, 'admin');
    await page.locator('.user-btn').click();
    await page.getByRole('menuitem', { name: 'Simulación y datos demo' }).click();
    page.once('dialog', (d) => void d.accept());
    await page.getByRole('button', { name: 'Restablecer datos demo' }).click();
    await page.waitForURL(/\/login/, { timeout: 60_000 });
    await login(page, 'admin');
    await expect(page.getByRole('heading', { name: /Pasajeros con mayor score del día/ })).toBeVisible({ timeout: 20_000 });
  });
});

test('la búsqueda global está disponible en móvil como capa a pantalla completa', async ({ page }, info) => {
  test.skip(info.project.name !== 'movil', 'solo aplica por debajo de 600 px');
  await login(page, 'admin');
  await page.getByRole('button', { name: 'Abrir búsqueda global' }).click();
  const input = page.getByRole('combobox', { name: 'Búsqueda global' });
  await expect(input).toBeFocused();
  await input.fill('LA');
  await expect(page.getByRole('listbox', { name: 'Resultados de búsqueda' })).toBeVisible({ timeout: 20_000 });
  await expectNoHorizontalScroll(page);
  await page.getByRole('button', { name: 'Cerrar búsqueda' }).click();
  await expect(input).toBeHidden();
});
