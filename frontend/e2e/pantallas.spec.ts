// Barrido de pantallas: cada pantalla del administrador carga sin errores de consola, sin scroll horizontal y queda como evidencia por viewport.
import { expect, test } from '@playwright/test';
import { expectNoHorizontalScroll, login } from './helpers';

const SCREENS: { path: string; heading: RegExp }[] = [
  { path: '/', heading: /Pasajeros con mayor score del día/ },
  { path: '/vuelos', heading: /Centro de Control de Vuelos/ },
  { path: '/vuelos/pasajeros', heading: /Padrón y Evaluación Integrada/ },
  { path: '/riesgo', heading: /Matriz de Casos de Riesgo/ },
  { path: '/escritorio', heading: /Consolidado de Perfilamiento de Escritorio/ },
  { path: '/estandar', heading: /^Perfilamiento Estándar$/ },
  { path: '/actas/nueva?mode=new&manual=1', heading: /Acta de Resultado de Perfilamiento/ },
  { path: '/actas', heading: /Histórico de Actas Digitales/ },
  { path: '/atenas', heading: /Grupo Atenas · Red Atenas/ },
  { path: '/atenas/nuevo', heading: /Nueva atención · Red Atenas/ },
  { path: '/campo', heading: /^Equipo de Campo$/ },
  { path: '/campo/nuevo', heading: /Nueva ocurrencia/ },
  { path: '/reportes', heading: /Perfilamiento de Escritorio/ },
  { path: '/reportes/estadisticas', heading: /Estadísticas de la plataforma/ },
  { path: '/usuarios', heading: /Administración de usuarios/ },
  { path: '/auditoria', heading: /Bitácora de auditoría/ },
  { path: '/cuenta/cambiar-password', heading: /Cambiar contraseña/ },
];

test('todas las pantallas cargan, sin errores ni scroll horizontal', async ({ page }) => {
  test.setTimeout(240_000);
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => {
    if (m.type() === 'error' || (m.type() === 'warning' && m.text().includes('[ECharts]'))) errors.push(m.text());
  });
  await login(page, 'admin');
  const project = test.info().project.name;
  for (const s of SCREENS) {
    await page.goto(s.path);
    await expect(page.getByRole('heading', { name: s.heading }).first(), s.path).toBeVisible({ timeout: 20_000 });
    await page.waitForTimeout(400);
    await expectNoHorizontalScroll(page);
    const name = s.path.replace(/[/?=&]+/g, '_').replace(/^_|_$/g, '') || 'dashboard';
    await page.screenshot({ path: `e2e-report/pantallas/${project}/${name}.png`, fullPage: true });
  }
  expect(errors, errors.join('\n')).toEqual([]);
});
