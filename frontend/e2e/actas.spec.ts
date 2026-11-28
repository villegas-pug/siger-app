// Flujos del Acta Digital PS: emisión con correlativo oficial, borrador, corrección con sustento y restricciones por rol.
import { expect, test } from '@playwright/test';
import { expectNoHorizontalScroll, login } from './helpers';

test.describe('Acta Digital PS', () => {
  test('acta manual en blanco se emite con correlativo oficial y aparece en el histórico', async ({ page }) => {
    await login(page, 'inspector.api');
    await page.goto('/actas/nueva?mode=new&manual=1');
    await expect(page.getByRole('heading', { name: 'Acta de Resultado de Perfilamiento' })).toBeVisible({ timeout: 20_000 });
    await expect(page.getByText('Acta manual en blanco.')).toBeVisible();
    await page.getByRole('button', { name: /Suscripción$/ }).click();
    await page.getByRole('button', { name: 'Emitir acta' }).click();
    await expect(page.locator('.mat-mdc-snack-bar-container').filter({ hasText: 'Acta emitida correctamente' })).toBeVisible({ timeout: 20_000 });
    await expect(page.getByText(/\d{7}-2026-APIS-MIGRACIONES/).first()).toBeVisible();
    await expectNoHorizontalScroll(page);
    await page.goto('/actas');
    await expect(page.getByRole('heading', { name: 'Histórico de Actas Digitales' })).toBeVisible({ timeout: 20_000 });
    await expect(page.locator('table.data tbody tr').first()).toContainText('2026-APIS-MIGRACIONES');
  });

  test('el coordinador corrige un acta emitida con sustento de al menos 20 caracteres', async ({ page }) => {
    await login(page, 'coord.sala');
    await page.goto('/actas?status=EMITIDA');
    await page.getByRole('tab', { name: /2. Emitida/ }).click();
    await expect(page.locator('table.data tbody tr').first()).toBeVisible({ timeout: 20_000 });
    await page.locator('table.data tbody tr').first().getByRole('link', { name: 'Corregir' }).click();
    await expect(page.getByRole('heading', { name: 'Acta de Resultado de Perfilamiento' })).toBeVisible({ timeout: 20_000 });
    await page.getByRole('button', { name: /Suscripción$/ }).click();
    await page.getByRole('button', { name: 'Guardar corrección' }).click();
    await expect(page.getByRole('heading', { name: 'Sustento de la corrección' })).toBeVisible();
    await page.getByPlaceholder(/Ejemplo: se corrige/).fill('Corto');
    await page.getByRole('button', { name: 'Registrar corrección' }).click();
    await expect(page.getByText('Escriba al menos 20 caracteres.')).toBeVisible().catch(async () => {
      await expect(page.locator('.notice.error')).toContainText('mínimo 20 caracteres');
    });
  });

  test('el inspector sin privilegio de corrección no ve el enlace Corregir', async ({ page }) => {
    await login(page, 'inspector.api');
    await page.goto('/actas');
    await page.getByRole('tab', { name: /2. Emitida/ }).click();
    await expect(page.locator('table.data tbody tr').first()).toBeVisible({ timeout: 20_000 });
    await expect(page.getByRole('link', { name: 'Corregir' })).toHaveCount(0);
  });
});
