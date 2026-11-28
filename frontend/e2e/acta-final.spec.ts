// Acta Final: un expediente emitido con acta firmada y evidencia genera el PDF unificado y el Excel de 4 hojas.
import { PDFDocument } from '@pdfme/pdf-lib';
import { expect, test } from '@playwright/test';
import { expectNoHorizontalScroll, login } from './helpers';

// PNG de 4×4 px válido (generado con zlib/CRC).
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAQAAAAECAIAAAAmkwkpAAAAEElEQVR4nGOQSzkBRwzEcQAN8hShLrTBdwAAAABJRU5ErkJggg==', 'base64');

async function pdfBytes(pages: number): Promise<Buffer> {
  const doc = await PDFDocument.create();
  for (let i = 0; i < pages; i++) doc.addPage([595, 842]);
  return Buffer.from(await doc.save());
}

test('expediente completo: Acta Final en PDF unificado y exportación a Excel', async ({ page }) => {
  test.setTimeout(120_000);
  await login(page, 'inspector.api');
  await page.goto('/actas/nueva?mode=new&manual=1');
  await expect(page.getByRole('heading', { name: 'Acta de Resultado de Perfilamiento' })).toBeVisible({ timeout: 20_000 });
  await page.getByRole('button', { name: /Suscripción$/ }).click();
  await page.getByRole('button', { name: 'Emitir acta' }).click();
  await expect(page.locator('.mat-mdc-snack-bar-container').filter({ hasText: 'Acta emitida correctamente' })).toBeVisible({ timeout: 20_000 });

  await page.goto('/actas');
  const row = page.locator('table.data tbody tr').first();
  await expect(row).toContainText('2026-APIS-MIGRACIONES', { timeout: 20_000 });
  // Sin anexos no hay acceso al Acta Final.
  await expect(row.getByRole('link', { name: 'Final' })).toHaveCount(0);

  await row.getByRole('button', { name: 'Anexos' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Cargar acta firmada (PDF)').setInputFiles({ name: 'firmada.pdf', mimeType: 'application/pdf', buffer: await pdfBytes(2) });
  await expect(dialog.getByText('Acta firmada cargada.')).toBeVisible({ timeout: 20_000 });
  await expect(dialog.getByText(/Pendiente: Debe cargar al menos una evidencia/)).toBeVisible();
  await dialog.getByLabel('Cargar evidencias').setInputFiles([
    { name: 'foto.png', mimeType: 'image/png', buffer: PNG },
    { name: 'anexo.pdf', mimeType: 'application/pdf', buffer: await pdfBytes(1) },
  ]);
  await expect(dialog.getByRole('link', { name: 'Abrir Acta Final' })).toBeVisible({ timeout: 20_000 });
  await dialog.getByRole('link', { name: 'Abrir Acta Final' }).click();

  await expect(page.getByRole('heading', { name: 'Acta Final unificada (PDF)' })).toBeVisible({ timeout: 20_000 });
  await expect(page.getByText(/Acta Final lista: firmada \+ 2 evidencia\(s\)/)).toBeVisible({ timeout: 30_000 });
  await expect(page.locator('iframe[title="Acta Final PDF"]')).toBeVisible();
  await expectNoHorizontalScroll(page);

  const pdfDownload = page.waitForEvent('download');
  await page.getByRole('link', { name: 'Descargar PDF' }).click();
  const pdf = await pdfDownload;
  expect(pdf.suggestedFilename()).toMatch(/^Acta-Final-.*\.pdf$/);
  const saved = await pdf.path();
  const merged = await PDFDocument.load(await (await import('node:fs/promises')).readFile(saved));
  expect(merged.getPageCount()).toBe(2 + 1 + 1); // firmada (2) + imagen (1) + PDF anexo (1)

  const xlsxDownload = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Exportar Excel' }).click();
  const xlsx = await xlsxDownload;
  expect(xlsx.suggestedFilename()).toMatch(/^Acta-Final-.*\.xlsx$/);
  // Los nombres de las entradas del zip quedan en claro: 4 hojas y la imagen de la evidencia incrustada.
  const zip = (await (await import('node:fs/promises')).readFile((await xlsx.path()) as string)).toString('latin1');
  for (const n of [1, 2, 3, 4]) expect(zip).toContain(`xl/worksheets/sheet${n}.xml`);
  expect(zip).toContain('xl/media/');
});

test('un acta emitida sin expediente completo no genera el Acta Final y explica el motivo', async ({ page }) => {
  await login(page, 'inspector.api');
  await page.goto('/actas');
  await page.getByRole('tab', { name: /2. Emitida/ }).click();
  const row = page.locator('table.data tbody tr').first();
  await expect(row).toBeVisible({ timeout: 20_000 });
  const href = await row.getByRole('link', { name: 'Ver' }).getAttribute('href');
  const id = new URL(href ?? '', 'http://x').searchParams.get('acta_id');
  expect(id).toBeTruthy();
  await page.goto(`/actas/final/${id}`);
  await expect(page.getByRole('status').filter({ hasText: /Debe cargar/ })).toBeVisible({ timeout: 20_000 });
  await expect(page.getByRole('button', { name: 'Exportar Excel' })).toBeDisabled();
});
