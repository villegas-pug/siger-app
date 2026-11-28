// Perfilamiento Escritorio: carga .xlsx con reglas de la v1, validación todo o nada, edición por lotes y acceso por rol.
import { expect, test, Page } from '@playwright/test';
import { expectNoHorizontalScroll, login } from './helpers';

const FIXTURES = 'e2e/fixtures';

async function open(page: Page): Promise<void> {
  await login(page, 'inspector.api');
  await page.goto('/escritorio');
  await expect(page.getByRole('heading', { name: 'Consolidado de Perfilamiento de Escritorio' })).toBeVisible({ timeout: 20_000 });
}

async function chooseTurno(page: Page, label: string): Promise<void> {
  await page.getByLabel('Turno').click();
  await page.getByRole('option', { name: label }).click();
}

test.describe('Perfilamiento Escritorio', () => {
  test('exige el turno antes de procesar', async ({ page }) => {
    await open(page);
    await page.setInputFiles('input[type=file]', `${FIXTURES}/consolidado-valido.xlsx`);
    await page.getByRole('button', { name: 'Procesar y guardar en BD' }).click();
    await expect(page.getByText('Seleccione el turno: Mañana o Tarde.')).toBeVisible();
  });

  test('carga un consolidado válido, lo muestra y permite editar y guardar', async ({ page, isMobile }) => {
    await open(page);
    await page.setInputFiles('input[type=file]', `${FIXTURES}/consolidado-valido.xlsx`);
    await chooseTurno(page, 'Mañana');
    await page.getByRole('button', { name: 'Procesar y guardar en BD' }).click();
    await expect(page.getByText(/Carga registrada: 4 filas del grupo GRUPO B\./)).toBeVisible({ timeout: 30_000 });
    await expect(page.getByRole('heading', { name: 'Detalle del consolidado' })).toBeVisible();
    await expectNoHorizontalScroll(page);

    const viewportWidth = page.viewportSize()?.width ?? 1440;
    if (viewportWidth >= 1024 && !isMobile) {
      const cell = page.locator('table.grid tbody tr').first().locator('td').nth(48); // resultado_escritorio
      await cell.click();
      await page.locator('select.cell-input').selectOption('ALTO');
    } else {
      await page.getByRole('button', { name: /Ver y editar los 53 campos/ }).first().click();
      await page.getByLabel('Nombres', { exact: true }).fill('CAMBIO DE PRUEBA');
      await page.getByRole('button', { name: 'Aplicar cambios' }).click();
    }
    await expect(page.getByText('1 fila(s) con cambios sin guardar en esta carga.')).toBeVisible();
    await page.getByRole('button', { name: /Guardar cambios \(1\)/ }).click();
    await expect(page.locator('.mat-mdc-snack-bar-container').filter({ hasText: 'Se guardaron 1 filas editadas' })).toBeVisible();
  });

  test('rechaza todo el archivo con resultado o fecha inválidos y muestra los mensajes de la v1', async ({ page }) => {
    await open(page);
    await page.setInputFiles('input[type=file]', `${FIXTURES}/consolidado-resultado-invalido.xlsx`);
    await chooseTurno(page, 'Tarde');
    await page.getByRole('button', { name: 'Procesar y guardar en BD' }).click();
    const panel = page.getByRole('alertdialog');
    await expect(panel).toContainText('No se cargó el archivo');
    await expect(panel).toContainText('Corrija Fecha de análisis y Resultado del perfilamiento de escritorio.');
    await expect(panel).toContainText('«RIESGO ALTISIMO» no es válido. Solo se admite ALTO, RIESGO MEDIO o SIN RIESGO.');
    await expect(panel).toContainText('incluye hora');
  });

  test('indica las columnas obligatorias que faltan', async ({ page }) => {
    await open(page);
    await page.setInputFiles('input[type=file]', `${FIXTURES}/consolidado-sin-columnas.xlsx`);
    await chooseTurno(page, 'Mañana');
    await page.getByRole('button', { name: 'Procesar y guardar en BD' }).click();
    await expect(page.getByRole('alertdialog')).toContainText('No se encontró la columna «Fecha de análisis».');
  });

  test('Grupo Atenas no accede al módulo', async ({ page }) => {
    await login(page, 'atenas');
    await page.goto('/escritorio');
    await expect(page).toHaveURL(/\/$/);
    await expect(page.locator('.mat-mdc-snack-bar-container')).toContainText('Acceso denegado');
  });
});
