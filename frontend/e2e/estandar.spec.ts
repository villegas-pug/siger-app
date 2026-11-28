// Perfilamiento Estándar: validaciones de búsqueda, precarga por vuelo desde una carga guardada y guardado parcial.
import { expect, test, Page } from '@playwright/test';
import { expectNoHorizontalScroll, login } from './helpers';

async function open(page: Page): Promise<void> {
  await login(page, 'inspector.api');
  await page.goto('/estandar');
  await expect(page.getByRole('heading', { name: 'Perfilamiento Estándar' })).toBeVisible({ timeout: 20_000 });
}

test.describe('Perfilamiento Estándar', () => {
  test('exige código y fecha, y avisa cuando no existe el vuelo', async ({ page }) => {
    await open(page);
    await page.getByRole('button', { name: 'Buscar pasajeros' }).click();
    await expect(page.getByText('Indique el código de vuelo y la fecha.')).toBeVisible();
    await page.getByLabel('Código de vuelo').fill('ZZ 999');
    await page.getByRole('button', { name: 'Buscar pasajeros' }).click();
    await expect(page.getByText('No hay un vuelo con ese código en la fecha indicada.')).toBeVisible();
    await expect(page.getByText('Busque un vuelo para ver sus pasajeros.').or(page.getByText('No hay pasajeros para mostrar.'))).toBeVisible();
  });

  test('carga la lista de pasajeros de un vuelo guardado y actualiza la carga', async ({ page }) => {
    await open(page);
    await expect(page.locator('table.data tbody tr').first()).toBeVisible({ timeout: 20_000 });
    await page.getByRole('button', { name: /^(Editar|Continuar edición)$/ }).first().click();
    await expect(page.getByText(/lista para editar/)).toBeVisible({ timeout: 20_000 });
    const pax = await page.locator('.kpi').filter({ hasText: 'Pasajeros' }).locator('.kpi-value').innerText();
    expect(+pax).toBeGreaterThan(0);
    await page.getByRole('button', { name: /^Guardar cambios$/ }).click();
    await expect(page.locator('.mat-mdc-snack-bar-container').filter({ hasText: 'Carga de perfilamiento estándar actualizada' })).toBeVisible();
    await expectNoHorizontalScroll(page);
  });

  test('un perfil sin permiso no accede al módulo', async ({ page }) => {
    await login(page, 'analista.scm');
    await page.goto('/estandar');
    await expect(page).toHaveURL(/\/$/);
    await expect(page.locator('.mat-mdc-snack-bar-container')).toContainText('Acceso denegado');
  });
});
