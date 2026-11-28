// Reportes y Estadísticas: carga inicial, filtros cruzados coherentes y permiso de Estadísticas (DEV-08, DEV-11).
import { expect, test } from '@playwright/test';
import { expectNoHorizontalScroll, login } from './helpers';

test.describe('Reportes y Estadísticas', () => {
  test('carga en la primera visita y un clic en una barra filtra KPIs y gráficos', async ({ page }) => {
    await login(page, 'analista.scm');
    await page.goto('/reportes');
    await expect(page.getByRole('heading', { name: 'Dashboard · Perfilamiento de Escritorio' })).toBeVisible({ timeout: 20_000 });
    await page.getByRole('button', { name: 'Últimos 30 días' }).click();
    const kpi = page.locator('.kpi').first().locator('.kpi-value');
    await expect(kpi).not.toHaveText('0', { timeout: 20_000 });
    // El cambio de periodo recarga datos (latencia simulada): esperar a que el KPI se estabilice antes de medir.
    let before = -1;
    await expect
      .poll(
        async () => {
          const current = +(await kpi.innerText());
          const stable = current === before;
          before = current;
          await page.waitForTimeout(900);
          return stable;
        },
        { timeout: 20_000 },
      )
      .toBe(true);
    const bar = page.locator('section:has(h2:text-is("Nacionalidad")) svg path[fill="#2563eb"]').first();
    await expect(bar).toBeVisible();
    await bar.click();
    await expect(page.locator('.chip')).toHaveCount(1);
    const after = +(await kpi.innerText());
    expect(after).toBeLessThan(before);
    await page.locator('.chip').first().click();
    await expect(page.locator('.chip')).toHaveCount(0);
    await expect(kpi).toHaveText(String(before));
    await expectNoHorizontalScroll(page);
  });

  test('Estadísticas muestra sus indicadores a perfiles con permiso', async ({ page }) => {
    await login(page, 'directivo');
    await page.goto('/reportes/estadisticas');
    await expect(page.getByRole('heading', { name: 'Estadísticas de la plataforma' })).toBeVisible({ timeout: 20_000 });
    await expect(page.getByRole('heading', { name: 'Tendencia operativa' })).toBeVisible();
    await expectNoHorizontalScroll(page);
  });

  test('sin permiso de Estadísticas la pestaña no aparece y la URL directa se rechaza', async ({ page }) => {
    await login(page, 'atenas');
    await page.goto('/reportes');
    await expect(page.getByRole('heading', { name: 'Dashboard · Perfilamiento de Escritorio' })).toBeVisible({ timeout: 20_000 });
    await expect(page.getByRole('tab', { name: 'Estadísticas' })).toHaveCount(0);
    await page.goto('/reportes/estadisticas');
    await expect(page).toHaveURL(/\/$/);
  });
});
