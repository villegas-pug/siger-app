// Radar LIM (DASH-04/06): controles flotantes, capas, leyenda, HUD por nivel y tarjeta del vuelo desde la lista (camino por teclado).
import { expect, test } from '@playwright/test';
import { expectNoHorizontalScroll, login } from './helpers';

test.beforeEach(async ({ page }) => {
  await login(page, 'admin');
  await expect(page.locator('#radar .maplibregl-canvas')).toBeVisible({ timeout: 30_000 });
  await page.locator('#radar').scrollIntoViewIfNeeded();
});

test('controles del mapa: interruptores, capas y leyenda', async ({ page }) => {
  const radar = page.locator('#radar');
  const toolbar = radar.getByRole('toolbar', { name: 'Controles del mapa' });
  for (const name of ['Acercar', 'Alejar', 'Centrar en LIM', 'Ajustar a todos los vuelos', 'Capas del mapa', 'Pantalla completa']) {
    await expect(toolbar.getByRole('button', { name, exact: true })).toBeVisible();
  }
  const trails = toolbar.getByRole('button', { name: 'Estelas' });
  await expect(trails).toHaveAttribute('aria-pressed', 'false');
  await trails.click();
  await expect(trails).toHaveAttribute('aria-pressed', 'true');
  const labels = toolbar.getByRole('button', { name: 'Etiquetas' });
  await expect(labels).toHaveAttribute('aria-pressed', 'true');
  await labels.click();
  await expect(labels).toHaveAttribute('aria-pressed', 'false');

  await toolbar.getByRole('button', { name: 'Capas del mapa' }).click();
  const relieve = page.getByRole('menuitemradio', { name: 'Relieve' });
  await expect(relieve).toHaveAttribute('aria-checked', 'false');
  await relieve.click();
  await toolbar.getByRole('button', { name: 'Capas del mapa' }).click();
  await expect(page.getByRole('menuitemradio', { name: 'Relieve' })).toHaveAttribute('aria-checked', 'true');
  await page.keyboard.press('Escape');

  const legendToggle = radar.getByRole('button', { name: /Leyenda/ });
  const expanded = await legendToggle.getAttribute('aria-expanded');
  await legendToggle.click();
  await expect(legendToggle).toHaveAttribute('aria-expanded', expanded === 'true' ? 'false' : 'true');
  await expectNoHorizontalScroll(page);
});

test('HUD por nivel y tarjeta del vuelo desde «Ubicar en el mapa»', async ({ page }) => {
  const radar = page.locator('#radar');
  const levels = radar.getByRole('group', { name: 'Resaltar vuelos por nivel de riesgo' });
  const alto = levels.getByRole('button', { name: /Riesgo Alto/ });
  await alto.click();
  await expect(alto).toHaveAttribute('aria-pressed', 'true');
  await alto.click();
  await expect(alto).toHaveAttribute('aria-pressed', 'false');

  const first = radar.locator('.ranked li').first();
  const code = (await first.locator('.rank-flight').locator('button, strong').first().innerText()).trim();
  const locate = first.getByRole('button', { name: `Ubicar ${code} en el mapa` });
  await locate.focus();
  await page.keyboard.press('Enter');
  const card = radar.getByRole('dialog', { name: code });
  await expect(card).toBeVisible();
  await expect(card.getByRole('heading', { name: code })).toBeFocused();
  await expect(card).toContainText(/Ruta \w+ → LIM/);
  await expect(card).toContainText(/ETA/);
  await expect(card.getByRole('button', { name: 'Ver detalle del vuelo' })).toBeVisible();
  await expectNoHorizontalScroll(page);

  await page.keyboard.press('Escape');
  await expect(card).toBeHidden();
  await expect(locate).toBeFocused();
});
