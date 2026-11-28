// Utilidades compartidas: inicio de sesión por rol y verificación de ausencia de scroll horizontal.
import { expect, Page } from '@playwright/test';

export const PASSWORD = 'Siger2026demo';

export async function login(page: Page, username: string, password = PASSWORD): Promise<void> {
  await page.goto('/login');
  await page.getByLabel('Usuario').fill(username);
  await page.getByLabel('Contraseña', { exact: true }).fill(password);
  await page.getByRole('button', { name: 'Ingresar a la sala' }).click();
  // Espera a salir de /login: el texto de rol también aparece en la lista de cuentas demo.
  await page.waitForURL((url) => !url.pathname.startsWith('/login'), { timeout: 30_000 });
}

export async function expectNoHorizontalScroll(page: Page): Promise<void> {
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(overflow, 'no debe haber scroll horizontal de página').toBeLessThanOrEqual(1);
}

/** En tablet y móvil el menú es un drawer cerrado: lo abre si el botón existe (≤1023 px). */
export async function openNavigation(page: Page): Promise<void> {
  const toggle = page.getByRole('button', { name: 'Abrir menú' });
  if (await toggle.isVisible()) await toggle.click();
}
