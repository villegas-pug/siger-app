# Desviaciones intencionales y exclusiones

Decisión del usuario: los defectos confirmados de la v1 se **corrigen** y se documentan aquí. Las reglas de negocio se mantienen.

| ID | Comportamiento v1 | Prototipo | Referencia v1 |
|---|---|---|---|
| DEV-01 | El paginador recibe `total` y muestra "de  registros" vacío en Bitácora, Atenas y Campo | Muestra el total real | `templates/includes/pager.html`, `auditoria/views.py:89` |
| DEV-02 | Donut del dashboard con gradiente fijo 33/50/100 | Donut con datos reales | `core/dashboard.html:207` |
| DEV-03 | KPIs y top nacionalidades globales aunque el panel dice "del periodo" | Se calculan sobre el periodo operativo seleccionado | `core/views.py:231-285` |
| DEV-04 | EXTREMO pintado en verde en dashboard y pasajeros | EXTREMO usa el color de riesgo extremo | `dashboard.html:128,194`, `pasajeros_list.html` |
| DEV-05 | "Calcular scores" visible a todos los roles, POST solo admin (trabajo #undefined) | Botón visible solo para el administrador | `dashboard.html:16,272` |
| DEV-06 | El panel de sincronización se oculta al fallar y queda visible al terminar bien | Queda visible en error y se oculta tras el éxito | `siger-admin-sync.js:83-89` |
| DEV-07 | El HUD del radar sobrescribe el alcance con "RADAR LIM · TOP 15" | El badge indica alcance internacional/nacional | `dashboard.html:431` |
| DEV-08 | Reportes no carga en la primera visita con localStorage vacío | Carga con el periodo por defecto | `base.html:1332-1351`, `reportes.js:507-513` |
| DEV-09 | SEC-05 toma la última etiqueta alfabética; líneas planas de tasa | Muestra el origen con mejor tasa; sin series planas | `reportes/dashboards.py:703` |
| DEV-10 | "Secundario" y "Actas emitidas" tienen el mismo valor | "Actas emitidas" cuenta solo EMITIDAS | `reportes/views.py:209-216` |
| DEV-11 | Se puede abrir la pestaña Estadísticas sin el módulo | La pestaña se oculta sin el permiso `estadisticas` | `reportes.js:68-74` |
| DEV-12 | Las casillas de `auditoria` de la matriz son editables pero sin efecto | Bloqueadas para perfiles no administradores | `usuarios/views.py:132-144` |
| DEV-13 | `get_role_display` muestra el código crudo de GRUPO_ATENAS y EQUIPO_CAMPO | Etiquetas correctas para los 8 roles | `core/models.py:7-14` |
| DEV-14 | Las alertas SYNC enlazan al JSON `/api/sync/jobs/` | Abren el panel de sincronización | `api/views.py:489-558` |
| DEV-15 | Historiales de Escritorio y Estándar solo muestran la página 1 | Paginación completa | `escritorio/views.py:124`, `perfilamiento-estandar-vuelo.js` |
| DEV-16 | Fecha por defecto de Estándar en UTC (desfase después de 19:00 en Lima) | Fecha de hoy en America/Lima | `perfilamiento-estandar-vuelo.js:552` |
| DEV-17 | La lista y el detalle de Atenas no muestran el estado (anulado indistinguible) | Columna y pill de estado | `templates/atenas/list.html`, `detail.html` |
| DEV-18 | Campo puede duplicar mensajes de obligatorio (form + model) | Un solo mensaje por campo | `campo/forms.py:50-62`, `models.py:107-116` |
| DEV-19 | Filtro de riesgo de Pasajeros sin "Extremo" | Se añade "Extremo" | `pasajeros_list.html:12-21` |
| DEV-20 | Columna "Usuario" de Estándar muestra el operador actual | Muestra quién guardó la fila (o el operador para filas nuevas) | `perfilamiento-estandar-vuelo.js:156` |
| DEV-21 | Inline de Escritorio acepta cualquier texto en Resultado | Selector ALTO / RIESGO MEDIO / SIN RIESGO y fecha sin hora, con las mismas reglas del importador | `perfilamiento_escritorio.html` |
| DEV-22 | Estándar: la marca "NO DERIVAR…" cuenta como derivado | No cuenta como derivado | `perfilamiento-estandar-vuelo.js` |
| DEV-23 | Acta Final (PDF y Excel) se genera en el servidor (PDF con pdf-lib en el cliente, Excel con openpyxl) y el PDF simple solo se pide por URL | Todo se genera en el navegador a partir de los anexos guardados; el PDF simple (`jsPDF`) se ofrece como botón "PDF simple" en la vista de impresión | `actas/excel_final.py`, `actas/simple_pdf.py`, `templates/actas/acta_final.html` |
| DEV-24 | Una evidencia WEBP no se incrusta en el Excel del Acta Final | Igual: se referencia en la hoja Anexos; en el PDF unificado se convierte a PNG con canvas (como la v1) | `actas/excel_final.py:225` |
| DEV-25 | En ≤900 px la búsqueda global ocupa una fila completa de la barra superior | En móvil (<600 px) se abre desde una lupa como capa a pantalla completa; en tablet queda en la barra | `base.html:194,683` |
| DEV-26 | Los tres enlaces de *Filtros rápidos* se muestran siempre, aunque el perfil no tenga el módulo (la navegación termina en acceso denegado); el campo de búsqueda no declara roles ARIA | Los enlaces solo se ofrecen si el perfil tiene el módulo; la búsqueda es un `combobox` con `aria-activedescendant` y el botón de periodo expone `aria-label` | `base.html:850,878-886` |

## Adiciones propias del prototipo (no existen en la v1)

| Adición | Motivo |
|---|---|
| Menú de usuario → *Simulación y datos demo*: latencia, fallos inyectados por servicio y *Restablecer datos demo* | Probar estados de error y volver al estado inicial sin backend. Se retira junto con el mock. |
| Reanudación de trabajos de sincronización al abrir la aplicación | El worker real sigue vivo aunque se cierre la página; el mock lo reproduce al arrancar. |
| Descarte de respuestas tardías en listas y filtros (una consulta lenta ya no pisa a la más reciente) | Evita mostrar datos de un filtro anterior; es propio de una SPA con latencia variable. |
| El interceptor del mock entrega copias de los datos (`structuredClone`) | Un servidor real nunca devuelve objetos compartidos con la pantalla. |

## Exclusiones

| Exclusión | Motivo |
|---|---|
| `/escritorio/legacy`, `/estandar/legacy`, `/estandar/carga` | Pantallas de respaldo; decisión del usuario. Se retiran los botones "Versión anterior (backup)" y "Carga masiva (backup)". |
| `/api/routes`, `/api/kpis` | Sin consumidores en la v1. |
| JS legado no cargado (`static/casos-*.js`, `passenger-*.js`, `sidebar-navigation.js`) | No referenciado por ninguna plantilla. |
| Admin de Django `/admin/` | Fuera del alcance funcional del producto. |
| Consultas reales a ATSG/SIM (SQL Server) y worker | Se simulan con datos ficticios y trabajos temporizados. |
| CSRF y bfcache del login | Propio del servidor Django; el contrato de seguridad real se define en Spring Boot. |
| Datos calculados no mostrados en Reportes (`narrative`, `gaps`, `heatmap`, etc.) | La v1 no los muestra. |
