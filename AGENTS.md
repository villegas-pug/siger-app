# AGENTS.md

Instrucciones para agentes de código (Claude Code, Codex, OpenCode u otros) en este repositorio.

## Contexto del repositorio

Migración de **SIGER v1** (Django, `siger-legacy-v1/`) a una nueva solución:

| Carpeta | Estado |
|---|---|
| `frontend/` | Prototipo navegable Angular 22 con **datos ficticios** y backend simulado en el navegador. Único código versionado. |
| `backend/` | Vacía. Backend Spring Boot **propuesto, no aprobado**. No crear archivos aquí sin decisión explícita. |
| `siger-legacy-v1/` | Fuente de verdad funcional (Django + scripts PowerShell/SQL). Ignorada por git; solo lectura y consulta. |
| `docs/frontend-prototipo/` | `inventario-paridad.md` (lista de aceptación con IDs estables y referencias `file:line` a la v1), `desviaciones.md` (`DEV-xx`: defectos de v1 corregidos a propósito), `validacion.md`, `identidad-operativa.md` (criterios visuales). |

## Arquitectura backend y paridad con v1

La fuente de verdad de la arquitectura backend **propuesta** es [docs/arquitectura-backend/arquitectura-backend.md](docs/arquitectura-backend/arquitectura-backend.md). Consúltala antes de realizar cambios relevantes en el backend y mantén el documento coherente con las decisiones aprobadas. La propuesta y sus decisiones pendientes no deben presentarse como aprobación institucional.

La migración debe preservar las funcionalidades, reglas, permisos y resultados de SIGER v1. Contrasta el comportamiento con `siger-legacy-v1/` y el inventario de paridad antes de implementar cambios. Toda desviación intencional se registra como `DEV-xx` en `docs/frontend-prototipo/desviaciones.md`.

## Comandos (desde `frontend/`)

```bash
npm install
npm start                                   # ng serve en http://localhost:4200
npm run build                               # producción → dist/siger-frontend
npm run lint                                # ESLint de .ts y plantillas .html
npm test                                    # Vitest (builder @angular/build:unit-test)
npx ng test --include src/app/domain/rules/rules.spec.ts   # un solo archivo de pruebas
npx playwright test                         # E2E en 3 viewports (escritorio, tablet, movil)
npx playwright test e2e/actas.spec.ts --project=escritorio -g "texto del test"
npx playwright show-report e2e-report
node scripts/make-fixtures.mjs              # regenera .xlsx de e2e/fixtures y public/samples
node scripts/build-geo.mjs                  # regenera public/geo/world-110m.json
```

Playwright levanta `ng serve` si el puerto 4200 está libre y reutiliza uno existente. Las E2E corren en serie (`workers: 1`) y muchas verifican ausencia de scroll horizontal (`expectNoHorizontalScroll` en `e2e/helpers.ts`).

Cuentas demo: ver `frontend/README.md` (clave común `Siger2026demo`; una cuenta por rol, más `nuevo` con cambio de contraseña obligatorio e `inactivo`).

## Arquitectura del frontend

**Stack:** Angular 22 standalone, zoneless y con signals; componentes `OnPush`; Angular Material/CDK (M3); ECharts vía ngx-echarts; exportaciones (xlsx, docx, PDF) generadas en el navegador. Prettier: `printWidth: 100`, comillas simples. Selectores con prefijo `app`.

### Backend simulado como contrato REST

Todo el acceso a datos pasa por `ApiService` (`core/api/api.service.ts`) hacia rutas `/api/**`. En desarrollo no hay servidor:

1. `authHeaderInterceptor` añade `Authorization: Bearer <token>` (token en `localStorage`, clave `siger-token`).
2. `mockBackendInterceptor` (`mock/api/mock-backend.interceptor.ts`) intercepta `/api/**`, aplica latencia/fallos simulados, resuelve la ruta en `mock/api/routes.ts`, valida sesión, `mustChangePassword` y acceso por módulo (`RouteDef.access`: `'public' | 'auth' | 'admin' | ModuleKey | ModuleKey[]`), audita los `ACCESO_DENEGADO` y ejecuta el handler del dominio (`mock/api/*.api.ts`).
3. Los handlers operan sobre `MockDb` (`mock/db/mock-db.ts`): colecciones en memoria persistidas en IndexedDB (`siger-mock`). Las escrituras se confirman antes de responder.
4. Errores siguen el contrato `{ ok: false, error, fieldErrors? }`; usar `apiMessage`, `apiFieldErrors` y `applyFieldErrors` de `api.service.ts` en las pantallas.

Al añadir un endpoint: definir el handler en el `*.api.ts` del dominio con su `access`, y respetar el orden de la tabla (rutas literales antes que las parametrizadas). Las pantallas no importan de `mock/` (única excepción: `layout/simulation-dialog.component.ts` y `app.config.ts`, que se retiran o ajustan junto con el mock); ese directorio debe poder retirarse completo al conectar Spring Boot (pasos en `frontend/README.md`, sección «Paso a Spring Boot»).

Datos semilla: `mock/seed/` genera datos deterministas (RNG con semilla fija) solo la primera vez. Si se cambia la forma de los datos o la semilla, incrementar `SEED_VERSION` en `mock/db/mock-db.ts` para forzar la regeneración en navegadores que ya tienen una base guardada.

### Capas

- `domain/models`: tipos que documentan el contrato de la API.
- `domain/rules`: reglas puras portadas de la v1 (acceso por rol/módulo, score de riesgo, correlativo y validación de actas, importadores de Escritorio/Estándar, contraseñas). Las usan tanto el mock como la UI; deben replicarse en el backend real, el cliente solo las usa para guiar. Sus pruebas están en `domain/rules/rules.spec.ts` y citan el archivo de la v1 que reproducen.
- `core/`: sesión (`SessionService` con signals: `can(module)`, `isAdmin`, `canCorrectIssued`, `menu`), guards, periodo operativo, gráficos, layout responsivo, toasts.
- `features/<módulo>/`: una carpeta por módulo de la v1, cargada de forma perezosa desde `app.routes.ts`.
- `layout/`: shell (sidebar, topbar), búsqueda global, alertas y diálogo de simulación.
- `shared/`: componentes UI y utilidades (fechas en zona America/Lima, texto).

### Control de acceso

Los permisos se modelan con 15 `ModuleKey` (dashboard, vuelos, pasajeros, mapa, casos_riesgo, escritorio, estandar, secundario, actas, atenas, campo, reportes, estadisticas, usuarios, auditoria) y 8 roles, con una matriz rol→módulos editable por el administrador (`roleAccess`). La lógica está en `domain/rules/access.rules.ts` (`modulesForUser`, `firstAllowedHome`, `canCorrectIssuedActas`…) y se aplica en dos lugares que deben mantenerse coherentes: `moduleGuard(key)` en las rutas Angular y `RouteDef.access` en el backend simulado. La especificación está en la sección ACC del inventario de paridad.
