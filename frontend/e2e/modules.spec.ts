// Flujos funcionales por módulo: validaciones con los mensajes de la v1, restricciones por rol y casos de error.
import { expect, test } from '@playwright/test';
import { expectNoHorizontalScroll, login, openNavigation, PASSWORD } from './helpers';

test.describe('Autenticación y contraseña', () => {
  test('usuario inactivo no puede entrar (mismo mensaje que credenciales inválidas)', async ({ page }) => {
    await page.goto('/login');
    await page.getByLabel('Usuario').fill('inactivo');
    await page.getByLabel('Contraseña', { exact: true }).fill(PASSWORD);
    await page.getByRole('button', { name: 'Ingresar a la sala' }).click();
    await expect(page.getByRole('alert')).toContainText('Usuario o contraseña incorrectos. Por favor verifique sus credenciales.');
  });

  test('usuario con contraseña temporal es enviado a cambiarla y la política se valida', async ({ page }) => {
    await login(page, 'nuevo');
    await expect(page).toHaveURL(/cambiar-password/);
    await page.getByLabel('Contraseña actual').fill(PASSWORD);
    await page.getByLabel('Nueva contraseña', { exact: true }).fill('solo-letras-abc');
    await page.getByLabel('Confirmar nueva contraseña').fill('solo-letras-abc');
    await page.getByRole('button', { name: 'Actualizar contraseña' }).click();
    await expect(page.locator('mat-error, .mat-mdc-form-field-error').first()).toContainText('debe incluir al menos una letra y un número');
    await expectNoHorizontalScroll(page);
  });
});

test.describe('Restricciones por rol', () => {
  test('equipo de campo no accede a usuarios ni a la bitácora', async ({ page }) => {
    await login(page, 'campo');
    await expect(page.getByRole('navigation', { name: 'Menú principal' }).or(page.getByRole('button', { name: 'Abrir menú' }))).toBeVisible({ timeout: 20_000 });
    await page.goto('/usuarios');
    await expect(page).toHaveURL(/\/$/);
    await expect(page.locator('.mat-mdc-snack-bar-container')).toContainText('Acceso denegado');
    await page.goto('/auditoria');
    await expect(page).toHaveURL(/\/$/);
  });

  test('el administrador ve la matriz de accesos con celdas bloqueadas para el perfil Administrador', async ({ page }) => {
    await login(page, 'admin');
    await page.goto('/usuarios');
    await page.getByRole('tab', { name: 'Accesos por perfil' }).click();
    await expect(page.getByRole('heading', { name: 'Matriz de módulos por perfil' })).toBeVisible({ timeout: 20_000 });
    await expect(page.locator('table.matrix')).toBeVisible({ timeout: 20_000 });
    const adminBoxes = page.locator('table.matrix input[type=checkbox]:disabled');
    expect(await adminBoxes.count()).toBeGreaterThan(15);
    await expectNoHorizontalScroll(page);
  });
});

test.describe('Grupo Atenas', () => {
  test('exige acción ante documento falso y muestra el aviso de revisión', async ({ page }) => {
    await login(page, 'atenas');
    await page.goto('/atenas/nuevo');
    await expect(page.getByRole('heading', { name: 'Nueva atención · Red Atenas' })).toBeVisible({ timeout: 20_000 });
    await page.getByRole('button', { name: /Documento$/ }).click();
    await page.getByLabel('Tipo de documento').click();
    await page.getByRole('option', { name: 'DNI' }).click();
    await page.getByLabel('N° de identidad').fill('45871236');
    await page.getByRole('button', { name: /Titular$/ }).click();
    await page.getByLabel('Nombres (titular)').fill('MARIA');
    await page.getByLabel('Primer apellido (titular)').fill('PEREZ');
    await page.getByRole('button', { name: /Resultado$/ }).click();
    await page.getByLabel('Resultado', { exact: true }).click();
    await page.getByRole('option', { name: 'Falso' }).click();
    await page.getByLabel('Acciones del resultado').fill('');
    await page.getByRole('button', { name: 'Guardar registro' }).click();
    await expect(page.getByText('Revise los campos marcados. Hay errores en el formulario.')).toBeVisible();
    await expect(page.getByText('Indique la acción tomada ante documento falso.')).toBeVisible();
  });

  test('registra una atención, la muestra en detalle y la anula sin motivo', async ({ page }) => {
    await login(page, 'atenas');
    await page.goto('/atenas/nuevo');
    await page.getByRole('button', { name: /Documento$/ }).click();
    await page.getByLabel('Tipo de documento').click();
    await page.getByRole('option', { name: 'PASAPORTE' }).click();
    await page.getByLabel('N° de identidad').fill('PA998877');
    await page.getByRole('button', { name: /Titular$/ }).click();
    await page.getByLabel('Nombres (titular)').fill('JUAN');
    await page.getByLabel('Primer apellido (titular)').fill('LOPEZ');
    await page.getByRole('button', { name: /Resultado$/ }).click();
    await page.getByRole('button', { name: 'Guardar registro' }).click();
    await expect(page.locator('.mat-mdc-snack-bar-container')).toContainText('guardado correctamente');
    await expect(page.getByRole('heading', { name: /ATN-\d{4}-\d{4}/ })).toBeVisible();
    page.once('dialog', (d) => void d.accept());
    await page.getByRole('button', { name: 'Anular' }).click();
    await expect(page.locator('.mat-mdc-snack-bar-container').filter({ hasText: 'anulado' })).toBeVisible();
    await expect(page.getByText('ANULADO').first()).toBeVisible();
    await expectNoHorizontalScroll(page);
  });
});

test.describe('Equipo de Campo', () => {
  test('INADMITIDOS exige el nombre completo', async ({ page }) => {
    await login(page, 'campo');
    await page.goto('/campo/nuevo');
    await expect(page.getByRole('heading', { name: 'Nueva ocurrencia · Equipo de Campo' })).toBeVisible({ timeout: 20_000 });
    await page.getByLabel('Ubicación').fill('recinto de llegadas-10');
    await page.getByLabel('Tipo de ocurrencia').click();
    await page.getByRole('option', { name: 'INADMITIDOS' }).click();
    await page.getByLabel('Detalle de la ocurrencia').fill('Pasajero sin justificar actividades.');
    await page.getByRole('button', { name: 'Guardar ocurrencia' }).click();
    await expect(page.getByText('Obligatorio para ocurrencias de tipo Inadmitidos.')).toBeVisible();
  });
});

test.describe('Vuelos, pasajeros y riesgo', () => {
  test('el listado de vuelos filtra por texto y muestra total', async ({ page }) => {
    await login(page, 'inspector.api');
    await page.goto('/vuelos');
    await expect(page.getByRole('heading', { name: 'Centro de Control de Vuelos' })).toBeVisible({ timeout: 20_000 });
    await page.getByLabel('Buscar').fill('LA');
    await page.getByRole('button', { name: 'Filtrar' }).click();
    await expect(page.locator('table.data tbody tr').first()).toContainText('LA');
    await expectNoHorizontalScroll(page);
  });

  test('el resumen del pasajero abre sus pestañas y el padrón enlaza a él', async ({ page }) => {
    await login(page, 'inspector.api');
    await page.goto('/vuelos/pasajeros');
    await expect(page.locator('table.data tbody tr').first()).toBeVisible({ timeout: 20_000 });
    await page.getByRole('link', { name: 'Ver resumen' }).first().click();
    await expect(page.getByRole('tab', { name: 'Análisis de riesgo' })).toBeVisible({ timeout: 20_000 });
    await page.getByRole('tab', { name: 'Itinerario completo' }).click();
    await expect(page.getByRole('heading', { name: 'Registros de viaje del pasajero' })).toBeVisible();
    await page.getByRole('tab', { name: 'Alertas SIM' }).click();
    await expect(page.getByText('Detalle')).toBeVisible();
  });

  test('casos de riesgo cambia de pestaña y SIM muestra anulaciones', async ({ page }) => {
    await login(page, 'analista.scm');
    await page.goto('/riesgo');
    await expect(page.getByRole('heading', { name: 'Matriz de Casos de Riesgo Migratorio' })).toBeVisible({ timeout: 20_000 });
    await page.getByRole('tab', { name: /Anulaciones SIM/ }).click();
    await expect(page.locator('table.data').first()).toBeVisible({ timeout: 20_000 });
    await expect(page.locator('table.data tbody tr').first()).toContainText(/ENTRADA|SALIDA|OTRO/);
  });
});

test.describe('Dashboard y sincronización', () => {
  test('el administrador calcula scores en segundo plano y ve el resultado', async ({ page }) => {
    test.setTimeout(120_000);
    await login(page, 'admin');
    await expect(page.getByRole('button', { name: 'Calcular scores' })).toBeVisible({ timeout: 20_000 });
    await page.getByRole('button', { name: 'Calcular scores' }).click();
    await expect(page.locator('.mat-mdc-snack-bar-container').first()).toContainText(/encolado|ya estaba|Cálculo de scores/, { timeout: 15_000 });
    await expect(page.locator('.mat-mdc-snack-bar-container')).toContainText('Scores calculados', { timeout: 90_000 });
  });

  test('un perfil sin permiso de sincronización no ve el botón', async ({ page }) => {
    await login(page, 'inspector.api');
    await expect(page.getByRole('heading', { name: 'Pasajeros con mayor score del día' })).toBeVisible({ timeout: 20_000 });
    await expect(page.getByRole('button', { name: 'Calcular scores' })).toHaveCount(0);
    await openNavigation(page);
  });
});
