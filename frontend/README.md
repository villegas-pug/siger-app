# SIGER · Prototipo navegable (frontend)

Migración de **SIGER v1** (Django, `../siger-legacy-v1`) a un prototipo Angular 22 con **datos ficticios**.
No hay backend: un interceptor HTTP (`src/app/mock/`) resuelve el contrato REST `/api/...` contra una base local en IndexedDB.
La siguiente fase (Java/Spring Boot) reemplaza ese interceptor sin tocar las pantallas.

- Inventario de paridad (lista de aceptación): `../docs/frontend-prototipo/inventario-paridad.md`
- Desviaciones intencionales respecto a la v1: `../docs/frontend-prototipo/desviaciones.md`
- Resultado de la validación: `../docs/frontend-prototipo/validacion.md`

## Requisitos

- Node.js 22 o superior y npm 11.
- Para las pruebas E2E: navegadores de Playwright (`npx playwright install chromium`).

## Instalación y ejecución

```bash
npm install
npm start            # http://localhost:4200
```

Compilación de producción: `npm run build` (salida en `dist/siger-frontend`).

## Pruebas y calidad

| Comando | Qué hace |
|---|---|
| `npm run lint` | ESLint (TypeScript y plantillas) |
| `npm test` | Pruebas unitarias (Vitest) de las reglas de dominio |
| `npx playwright test` | E2E por rol en tres viewports: escritorio 1440×900, tablet 810×1080 y móvil (Pixel 7) |
| `npx playwright test --project=movil` | Solo un viewport |
| `npx playwright show-report e2e-report` | Informe HTML de la última corrida |

El servidor `ng serve` se levanta solo si no está activo en el puerto 4200.
Las capturas del barrido de pantallas quedan en `e2e-report/pantallas/<viewport>/`.

## Cuentas demo

Clave de todas las cuentas: `Siger2026demo`. El login también lista las cuentas.

| Usuario | Rol | Notas |
|---|---|---|
| `admin` | Administrador | Todos los módulos, usuarios, bitácora y sincronización |
| `inspector.api` | Inspector API | Operación, actas, Escritorio/Estándar |
| `coord.sala` | Coordinador SALA API | Igual que Inspector API y puede **corregir actas emitidas** |
| `inspector.aijch` | Inspector AIJCH | Sin Estadísticas |
| `atenas` | Grupo Atenas | Dashboard, Atenas, Reportes |
| `campo` | Equipo de Campo | Dashboard, Campo, Reportes |
| `analista.scm` | Analista SCM | Solo lectura de riesgo, Reportes y Estadísticas |
| `directivo` | Directivos | Igual que Analista SCM |
| `nuevo` | Inspector API | Debe cambiar la contraseña en el primer ingreso |
| `inactivo` | — | Cuenta desactivada: el ingreso se rechaza |

## Datos demo y persistencia

- Los datos se generan de forma determinista (semilla fija) la primera vez y se guardan en **IndexedDB** (`siger-mock`).
  Sobreviven a recargas, como la base de la v1. Preferencias de la v1 en `localStorage`: `siger-sidebar-collapsed`, `siger-period-from/to`, `siger-token`, `sigerActaRecovery`.
- **Restablecer datos demo:** menú de usuario → *Simulación y datos demo* → *Restablecer datos demo* (cierra la sesión). Alternativa: borrar el sitio desde las herramientas del navegador.
- Las cargas (.xlsx de Escritorio, anexos de actas) se procesan en el navegador con archivos reales.
  Hay ejemplos en `public/samples/` y fixtures de prueba en `e2e/fixtures/`.
- Las exportaciones (Excel, Word, PDF, CSV) se generan en el navegador.

## Simular errores y latencia

Menú de usuario → *Simulación y datos demo*:

- **Latencia**: aleatoria (250–600 ms, por defecto), sin latencia, 1,5 s o 4 s.
- **Fallos inyectados**: fuerza un error 500 por servicio para ver los estados de error y «Reintentar».

Equivale a editar en `localStorage` las claves `siger-mock-latency` (milisegundos) y `siger-mock-faults` (lista JSON de prefijos, p. ej. `["/api/vuelos"]`).

## Estructura

```
src/app/
  core/      api (ApiService, interceptor de token), auth (sesión, guards), period, layout, ui, charts
  domain/    models, reglas puras de la v1 (acceso, score, actas, importadores…) y datos estáticos
  mock/      IndexedDB, seed, motor de riesgo y handlers por dominio (retirar al conectar Spring Boot)
  shared/    componentes y utilidades reutilizables
  features/  una carpeta por módulo (auth, dashboard, vuelos, pasajeros, riesgo, actas, atenas, campo,
             escritorio, estandar, reportes, usuarios, auditoria)
  layout/    shell (sidebar, topbar), periodo, búsqueda global, alertas y panel de simulación
```

## Stack

Angular 22 (standalone, zoneless, signals) · Angular Material + CDK (tema M3) · Apache ECharts 6 + ngx-echarts 22
(Radar LIM con mapa vectorial local, sin mosaicos externos) · read-excel-file · write-excel-file · docx · jsPDF · pdf-lib (`@pdfme/pdf-lib`) ·
Vitest · Playwright.

## Paso a Spring Boot

1. Retirar `mockBackendInterceptor` de `app.config.ts` y la inicialización de `MockDb`.
2. Mantener `authHeaderInterceptor` (envía `Authorization: Bearer`) y apuntar `/api` al backend (proxy de desarrollo).
3. Los modelos de `domain/models` y las rutas usadas en `mock/api/routes.ts` documentan el contrato esperado.
4. Reglas que hoy viven en `domain/rules` (acceso, score, correlativo, validaciones) deben repetirse en el servidor: el cliente solo las usa para guiar al usuario.
