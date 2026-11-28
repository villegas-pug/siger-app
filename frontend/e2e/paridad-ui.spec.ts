// Paridad de interfaz con la v1: ordenamiento de tablas (SHELL-12), detalle de vuelo (VUE-05), ficha rápida (PAX-04),
// filtros rápidos del periodo (SHELL-06) y teclado en la búsqueda global (SHELL-03).
import { expect, test } from '@playwright/test';
import { expectNoHorizontalScroll, login } from './helpers';

test.describe('Ordenamiento de tablas', () => {
  test('clic alterna ascendente, descendente y orden original; Mayús+clic suma columnas', async ({ page }) => {
    await login(page, 'analista.scm');
    await page.goto('/vuelos/pasajeros');
    const rows = page.locator('table.data tbody tr');
    await expect(rows.first()).toBeVisible({ timeout: 20_000 });
    const scores = async () => (await rows.locator('td:nth-child(9)').allInnerTexts()).map(Number);
    const original = await scores();

    const header = page.getByRole('columnheader', { name: 'Score' });
    await header.click();
    await expect(header).toHaveAttribute('aria-sort', 'ascending');
    const asc = await scores();
    expect(asc).toEqual([...asc].sort((a, b) => a - b));

    await header.click();
    await expect(header).toHaveAttribute('aria-sort', 'descending');
    const desc = await scores();
    expect(desc).toEqual([...desc].sort((a, b) => b - a));

    await header.click();
    await expect(header).toHaveAttribute('aria-sort', 'none');
    expect(await scores()).toEqual(original);

    await page.getByRole('columnheader', { name: 'Riesgo ATSG' }).click();
    await header.click({ modifiers: ['Shift'] });
    await expect(page.getByRole('columnheader', { name: 'Riesgo ATSG' })).toHaveAttribute('aria-sort', 'ascending');
    await expect(header).toHaveAttribute('aria-sort', 'ascending');
  });
});

test.describe('Detalle de vuelo y ficha rápida', () => {
  test('al abrir un vuelo se listan los pasajeros manifestados y se filtran por riesgo', async ({ page }) => {
    await login(page, 'analista.scm');
    await page.goto('/vuelos');
    const first = page.locator('table.data tbody tr').first();
    await expect(first).toBeVisible({ timeout: 20_000 });
    await first.click();
    const dialog = page.getByRole('dialog', { name: 'Detalle operativo del vuelo' });
    await expect(dialog).toBeVisible();
    await expect(dialog.getByText(/Pasajeros manifestados \(\d+\)/)).toBeVisible({ timeout: 20_000 });
    await expect(dialog.locator('table.data tbody tr').first()).toBeVisible();
    await dialog.getByLabel('Nombre o documento').fill('zzzz-sin-coincidencia');
    await expect(dialog.getByText('Sin pasajeros')).toBeVisible();
    await expectNoHorizontalScroll(page);
    await dialog.getByRole('button', { name: 'Cerrar' }).click();
    await expect(dialog).toBeHidden();
  });

  test('la ficha rápida muestra la ficha integral con la consolidación ATSG / SIM', async ({ page }) => {
    await login(page, 'inspector.api');
    await page.goto('/vuelos/pasajeros');
    await expect(page.locator('table.data tbody tr').first()).toBeVisible({ timeout: 20_000 });
    await page.locator('table.data tbody tr').first().getByRole('button', { name: 'Ficha rápida' }).click();
    const dialog = page.getByRole('dialog', { name: 'Ficha integral del pasajero' });
    await expect(dialog.getByText('Consolidación ATSG, SIM-CALIDAD y SIM-ALERTA.')).toBeVisible();
    await expect(dialog.getByText('Riesgo final')).toBeVisible({ timeout: 20_000 });
    await expect(dialog.getByText(/Score Total/)).toBeVisible();
    await expect(dialog.getByRole('link', { name: 'Generar Acta Digital del Perfilamiento Secundario' })).toBeVisible();
    await expectNoHorizontalScroll(page);
  });
});

test.describe('Barra superior', () => {
  test('el panel Filtros ofrece solo los accesos del perfil y "Aplicar periodo" confirma', async ({ page }, info) => {
    test.skip(info.project.name === 'movil', 'el selector de periodo se valida en escritorio y tablet');
    await login(page, 'atenas');
    await page.getByRole('button', { name: 'Filtros rápidos' }).click();
    const quick = page.getByRole('group', { name: 'Accesos rápidos' });
    await expect(quick.getByRole('link')).toHaveCount(0); // Grupo Atenas no tiene Pasajeros, Riesgo ni Vuelos
    await page.getByRole('button', { name: 'Aplicar periodo' }).click();
    await expect(page.locator('.mat-mdc-snack-bar-container').filter({ hasText: 'Periodo aplicado' }).first()).toBeVisible();
  });

  test('un analista ve los tres accesos y "Pasajeros riesgo alto" abre el padrón filtrado', async ({ page }, info) => {
    test.skip(info.project.name === 'movil', 'el selector de periodo se valida en escritorio y tablet');
    await login(page, 'analista.scm');
    await page.getByRole('button', { name: 'Filtros rápidos' }).click();
    const quick = page.getByRole('group', { name: 'Accesos rápidos' });
    await expect(quick.getByRole('link')).toHaveCount(3);
    await quick.getByRole('link', { name: 'Pasajeros riesgo alto' }).click();
    await expect(page).toHaveURL(/vuelos\/pasajeros\?risk=ALTO/);
  });

  test('en la búsqueda global ↑/↓ recorren los resultados y Enter abre el seleccionado', async ({ page }, info) => {
    test.skip(info.project.name === 'movil', 'en móvil la búsqueda abre en capa; se valida en su propia prueba');
    await login(page, 'admin');
    const input = page.getByRole('combobox', { name: 'Búsqueda global' });
    await input.fill('LA');
    await expect(page.getByRole('listbox', { name: 'Resultados de búsqueda' })).toBeVisible({ timeout: 20_000 });
    await expect(page.locator('.hit').first()).toBeVisible({ timeout: 20_000 });
    await input.press('ArrowDown');
    await expect(page.locator('.hit.active')).toHaveCount(1);
    await input.press('Enter');
    await expect(page).toHaveURL(/vuelos/);
  });
});
