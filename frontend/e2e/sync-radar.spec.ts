// Panel de sincronización del administrador (SHELL-07/08, DEV-06/14) y pantalla completa del radar (DASH-04).
import { expect, test } from '@playwright/test';
import { expectNoHorizontalScroll, login } from './helpers';

test.describe('Sincronización ATSG', () => {
  test('el administrador carga vuelos desde la barra superior y ve el avance hasta completarse', async ({ page }) => {
    test.setTimeout(120_000);
    await login(page, 'admin');
    await page.getByRole('button', { name: 'Sincronización ATSG' }).click();
    const dialog = page.getByRole('dialog', { name: 'Sincronización ATSG' });
    await expect(dialog).toBeVisible();
    await expectNoHorizontalScroll(page);
    await dialog.getByRole('button', { name: 'Cargar vuelos' }).click();
    await expect(dialog.getByRole('status')).toContainText(/Vuelos y pasajeros ATSG|Encolando/, { timeout: 15_000 });
    await expect(dialog.getByRole('button', { name: 'Cargar vuelos' })).toBeDisabled();
    await expect(dialog.getByRole('status')).toContainText('Completado', { timeout: 90_000 });
    await expect(page.locator('.mat-mdc-snack-bar-container').filter({ hasText: 'completado' }).first()).toBeVisible();
  });

  test('un fallo del servicio deja el panel visible con el error (DEV-06)', async ({ page }) => {
    await login(page, 'admin');
    await page.evaluate(() => localStorage.setItem('siger-mock-faults', JSON.stringify(['/api/sync'])));
    await page.getByRole('button', { name: 'Sincronización ATSG' }).click();
    const dialog = page.getByRole('dialog', { name: 'Sincronización ATSG' });
    await dialog.getByRole('button', { name: 'Calcular scores' }).click();
    await expect(dialog.getByRole('status')).toContainText('No se pudo iniciar la carga', { timeout: 15_000 });
    await expect(page.locator('.mat-mdc-snack-bar-container').filter({ hasText: 'Falla simulada' }).first()).toBeVisible();
    await page.evaluate(() => localStorage.removeItem('siger-mock-faults'));
  });
});

test('pantalla completa del radar con Alt+F y salida con Esc', async ({ page }, info) => {
  test.skip(info.project.name === 'movil', 'el radar en móvil se valida con captura en el barrido de pantallas');
  await login(page, 'admin');
  const radar = page.locator('#radar');
  await expect(radar).toBeVisible({ timeout: 20_000 });
  await page.keyboard.press('Alt+f');
  await expect(radar.getByRole('button', { name: /Salir/ })).toBeVisible();
  await expect.poll(() => radar.evaluate((el) => el.getBoundingClientRect().height >= window.innerHeight - 2)).toBe(true);
  await page.keyboard.press('Escape');
  await expect(radar.getByRole('button', { name: /Pantalla completa/ })).toBeVisible({ timeout: 10_000 });
});
