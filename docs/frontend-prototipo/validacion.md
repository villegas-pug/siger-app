# Validación del prototipo frontend

Resultado de contrastar el prototipo (`frontend/`) con el inventario de paridad (`inventario-paridad.md`).
Todo se ejecutó en local contra el backend simulado (IndexedDB, datos ficticios).

## 1. Resultado de las comprobaciones

| Comprobación | Comando | Resultado |
|---|---|---|
| Lint (TypeScript y plantillas) | `npm run lint` | Sin errores |
| Compilación de producción | `npm run build` | Correcta, sin avisos de presupuesto. Bundle inicial 1,07 MB (237 kB transferidos); ECharts, jsPDF, docx y exportaciones cargan bajo demanda |
| Pruebas unitarias de reglas de dominio | `npm test` | 26 de 26 |
| Pruebas E2E (Playwright) en 3 viewports | `npx playwright test` | **RESULTADO_E2E** |
| Vulnerabilidades de dependencias | `npm audit` | 0 |

Viewports de las pruebas E2E: **escritorio** 1440×900, **tablet** 810×1080 y **móvil** Pixel 7 (412×915).
Cada prueba corre una vez por viewport; las marcadas «solo escritorio/tablet» o «solo móvil» se omiten en los otros por no aplicar.
Además de sus propias aserciones, buena parte de las pruebas verifican que no haya **scroll horizontal de página** (`expectNoHorizontalScroll`).

Las capturas del barrido de pantallas (17 pantallas × 3 viewports, perfil administrador) quedan en `frontend/e2e-report/pantallas/<viewport>/`.
El barrido falla ante cualquier error de consola, aviso de ECharts o scroll horizontal.

## 2. Cobertura por rol

| Rol | Cuenta | Flujos verificados automáticamente |
|---|---|---|
| Administrador | `admin` | Acceso a todos los módulos; matriz de accesos con celdas bloqueadas; restablecer datos demo; panel de simulación; sincronización ATSG (éxito y error); cálculo de scores; radar a pantalla completa; barrido de 17 pantallas |
| Inspector API | `inspector.api` | Emisión de acta manual con correlativo oficial; Acta Final completa (PDF y Excel); ficha rápida; Escritorio y Estándar (carga, edición, validaciones); no ve «Corregir» |
| Coordinador SALA API | `coord.sala` | Corrección de acta emitida con sustento ≥ 20 caracteres |
| Inspector AIJCH | `inspector.aijch` | Sin pruebas dedicadas (comparte matriz con Inspector API sin Estadísticas) |
| Grupo Atenas | `atenas` | Formulario de 5 pasos, validación de documento falso, anulación; sin acceso a Escritorio; sin Estadísticas; filtros rápidos sin accesos |
| Equipo de Campo | `campo` | `INADMITIDOS` exige nombre completo; sin acceso a Usuarios ni Bitácora |
| Analista SCM | `analista.scm` | Vuelos, pasajeros, casos de riesgo (SIM), Reportes con filtro cruzado, ordenamiento de tablas, filtros rápidos |
| Directivo | `directivo` | Estadísticas con sus indicadores |
| Cambio de contraseña forzado | `nuevo` | Redirección, política de contraseña |
| Usuario inactivo | `inactivo` | Rechazo con el mismo mensaje que credenciales inválidas |

### Casos de error y restricciones de acceso comprobados

- Credenciales inválidas, usuario inactivo y campos vacíos (`smoke`, `modules`).
- URL directa a un módulo sin permiso: redirección a la primera pantalla permitida (`smoke`, `reportes`, `escritorio`, `estandar`, `modules`).
- Pestaña Estadísticas oculta y URL directa rechazada sin permiso (`reportes`).
- Botón de sincronización oculto a perfiles que no son administrador (`modules`).
- Fallo inyectado en un servicio: estado de error con «Reintentar» y recuperación (`simulacion`); fallo al iniciar la sincronización (`sync-radar`).
- Validaciones literales de la v1 en actas, Atenas, Campo, Escritorio y Estándar; archivos .xlsx inválidos o con columnas faltantes rechazados completos.
- Acta sin expediente completo: el Acta Final explica el motivo y bloquea PDF/Excel (`acta-final`).

## 3. Trazabilidad con el inventario

Leyenda de la evidencia:

- **E2E** — prueba de navegador con aserciones sobre el comportamiento (archivo entre paréntesis).
- **UNIT** — prueba unitaria de la regla de dominio (`domain/rules/rules.spec.ts`).
- **BARRIDO** — la pantalla carga sin errores ni scroll horizontal y deja captura en los 3 viewports. No acredita por sí sola el contenido de cada elemento.
- **IMPL** — implementado según el inventario, sin prueba automatizada dedicada. Es la categoría de menor garantía.

| Grupo | Ítems | Evidencia | Observaciones |
|---|---|---|---|
| ACC | 12 | UNIT (reglas de acceso, ruta → módulo, `firstAllowedHome`), E2E (`smoke`, `modules`, `reportes`, `escritorio`, `estandar`) | ACC-05 (auditoría de acceso denegado) y ACC-06 (403 de API): IMPL en el interceptor, no asertados |
| AUTH | 14 | E2E (`smoke`, `modules`), UNIT (política y medidor), BARRIDO | AUTH-01 fondo animado de grafo: IMPL |
| SHELL | 13 | E2E: sincronización (07/08), búsqueda móvil y por teclado (03), filtros rápidos (06), ordenamiento (12), periodo (05, parcial), menú de usuario; UNIT: búsqueda (04) | SHELL-02 (estado persistido del menú, tooltips) y SHELL-11: IMPL |
| DASH | 10 | E2E: cálculo de scores en segundo plano (02), radar a pantalla completa (04), sincronización; BARRIDO; revisión visual de KPIs, donut, radar y alertas | DASH-05 reglas del radar: IMPL |
| VUE | 6 | E2E: filtro por texto, total, detalle de vuelo con filtros del cliente (05), error y reintento | VUE-06 (periodo inclusivo): IMPL |
| PAX | 13 | E2E: resumen y pestañas, ficha rápida, ordenamiento, «Ver resumen» | PAX-07: UNIT (score). PAX-08…13: pestañas abiertas sin aserciones por campo |
| RSG | 8 | E2E: pestañas, SIM, carrera de respuestas corregida; UNIT: score y reglas de casos | RSG-05/06 detalle de caso: IMPL |
| ACT | 41 | E2E: emisión con correlativo oficial, corrección con sustento, restricciones, Acta Final PDF y Excel, anexos, estados; UNIT: correlativo, purga, validación, hallazgo 48/49 | ACT-W-03…W-13 (campos de los 12 pasos), ACT-W-16/17 (autocompletado y búsqueda de vuelo), ACT-L-09 (eliminar con clave) y ACT-O-01/02 (impresión y Word) son IMPL; el Word y el PDF simple se generan pero no se inspecciona su contenido |
| ATN | 7 | E2E: documento falso, registro, detalle, anulación; UNIT: reglas | ATN-07 exportación: IMPL |
| CMP | 6 | E2E: `INADMITIDOS`; BARRIDO | CMP-06 exportación: IMPL |
| ESC | 6 | E2E: turno obligatorio, carga válida, edición y guardado, archivo inválido, columnas faltantes, sin acceso; UNIT: importador | ESC-05 historial: IMPL (búsqueda con 350 ms) |
| EST | 6 | E2E: validaciones, carga de un vuelo guardado, sin acceso; UNIT | EST-06 listado: IMPL |
| REP | 8 | E2E: primera visita, filtro cruzado (clic en barra → KPIs, gráficos y chip), Estadísticas con y sin permiso | REP-04…07 tablas y gráficos: BARRIDO y revisión parcial |
| USR | 6 | E2E: matriz con celdas bloqueadas, rutas restringidas | USR-03/04 alta y restablecer contraseña: IMPL |
| AUD | 6 | E2E: restricción por rol; BARRIDO | AUD-05 CSV: IMPL |
| UX | 5 | E2E: estados de carga/error (`simulacion`), sin scroll horizontal en 3 viewports, restablecer datos demo; persistencia entre recargas | UX-03 «filtros en panel plegable» en móvil: IMPL |

## 4. Defectos hallados durante la validación y corregidos

| Hallazgo | Causa | Corrección |
|---|---|---|
| «Anulaciones SIM (25)» mostraba la tabla vacía en móvil | Condición de carrera: la respuesta lenta de la pestaña anterior pisaba la actual | Descarte de respuestas obsoletas (`shared/utils/latest.ts`) en 10 listas |
| Panel de sincronización congelado en «En cola» | El mock devolvía el mismo objeto mutado: la señal no detectaba el cambio; además los trabajos huérfanos tras recargar nunca avanzaban | El interceptor entrega copias; el mock reanuda los trabajos pendientes al arrancar |
| Subtítulo «Cargando vuelos…» persistía tras un error | Estado sin rama de error | Subtítulo «Listado no disponible.» |
| Sesión perdida al recargar justo después de iniciar sesión | La escritura en IndexedDB era diferida | Toda petición no-GET espera a vaciar las escrituras pendientes |
| Radar: Esc no salía de pantalla completa en el navegador automatizado | Playwright no puede enviar Esc al modo nativo | El manejador de teclado también cubre Esc |
| Aviso de ECharts `grid.containLabel` | Falta registrar `LegacyGridContainLabel` | Registrado; el barrido ahora falla ante cualquier aviso de ECharts |
| Reportes: filtro cruzado medía un valor aún en carga (prueba) | La prueba leía el KPI antes de que terminara la recarga | La prueba espera a que el valor se estabilice |

## 5. Lo que no se verificó o queda abierto

Se indica con franqueza para no sobrestimar la cobertura:

1. **Contenido de las capturas.** El barrido las genera en los 3 viewports, pero solo se revisaron a ojo el dashboard, el radar y las alertas. El resto no se inspeccionó una por una.
2. **Textos y campos sin aserción.** Los ítems marcados IMPL fueron implementados contra el inventario y sometidos a una auditoría automática de literales (66 textos del inventario no aparecían tal cual en el código; los que correspondían a plantillas con variables o a reformulaciones menores se revisaron, y los faltantes de verdad se implementaron: ver §4 y `desviaciones.md`). No hay una prueba por cada literal.
3. **Documentos generados.** Word, PDF simple, CSV de bitácora y Excel de Atenas/Campo se generan, pero no se abren ni se comparan con los de la v1. El Excel y el PDF del Acta Final sí se validan (número de páginas, 4 hojas e imagen incrustada).
4. **Navegadores.** Todas las pruebas usan Chromium. No se probó Firefox ni Safari, ni un dispositivo móvil real (solo emulación de Pixel 7).
5. **Inspector AIJCH, Directivo (más allá de Estadísticas) y Grupo Atenas (más allá de su módulo)** no tienen recorridos propios.
6. **Accesibilidad.** Hay roles ARIA y navegación con teclado en los componentes nuevos, pero no se pasó una auditoría (axe/lector de pantalla).
7. **Rendimiento con datos grandes.** El seed tiene ~1 600 pasajeros y 180 vuelos; no se midió con volúmenes de producción.
8. **Seguridad.** Las reglas de acceso del cliente solo guían la navegación; la sesión es un token en `localStorage` del prototipo. El contrato real de seguridad se define en Spring Boot.

## 6. Cómo repetir la validación

```bash
cd frontend
npm install
npx playwright install chromium
npm run lint && npm run build && npm test
npx playwright test                       # 3 viewports
npx playwright test --project=movil       # un viewport
npx playwright show-report e2e-report     # informe HTML
```
