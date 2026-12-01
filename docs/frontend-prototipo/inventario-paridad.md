# Inventario de paridad funcional SIGER v1 → prototipo Angular 22

Fuente de verdad: `siger-legacy-v1/` (Django). Referencias `file:line` relativas a esa carpeta.
Cada ítem tiene un ID estable que se cruza en `validacion.md`. Las desviaciones intencionales se marcan `[DEV-xx]` (ver `desviaciones.md`).

## 0. Roles y módulos

### ACC — Control de acceso (`apps/usuarios/permissions.py`, `access.py`, `middleware.py`)

| Rol | Etiqueta | Título por defecto | Módulos por defecto |
|---|---|---|---|
| ADMINISTRADOR | Administrador | Administrador del Sistema SIGER-MIGRA | todos |
| INSPECTOR_API | Inspector API | Inspector API - Sala de Riesgos | dashboard, vuelos, pasajeros, mapa, casos_riesgo, escritorio, estandar, secundario, actas, atenas, campo, reportes, estadisticas |
| COORDINADOR_SALA_API | Coordinador SALA API | Coordinador SALA API | igual que INSPECTOR_API |
| INSPECTOR_AIJCH | Inspector AIJCH | Inspector AIJCH - UFASM | igual que INSPECTOR_API sin estadisticas |
| GRUPO_ATENAS | Grupo Atenas | Operador Grupo Atenas | dashboard, atenas, reportes |
| EQUIPO_CAMPO | Equipo de Campo | Operador Equipo de Campo | dashboard, campo, reportes |
| ANALISTA_SCM | Analista SCM | Analista SCM - Gestión de Riesgo | dashboard, vuelos, pasajeros, mapa, casos_riesgo, reportes, estadisticas |
| DIRECTIVO | Directivos | Directivo - Especialista en Riesgos | igual que ANALISTA_SCM |

Módulos (15): dashboard, vuelos, pasajeros, mapa, casos_riesgo, escritorio, estandar, secundario, actas, atenas, campo, reportes, estadisticas, usuarios, auditoria. Secciones: Inicio, Centro de riesgo, Operaciones, Análisis, Administración.

- ACC-01 `modulesForUser`: admin → todos; si existe matriz guardada se usa, si no los del rol; se quita `usuarios`; matriz vacía → defaults; siempre se agregan `dashboard` y `mapa` (access.py:64-86).
- ACC-02 `usuarios` y `auditoria` solo administrador; `dashboard` y `mapa` para todo autenticado (access.py:89-96).
- ACC-03 `firstAllowedHome`: admin → `/`; prioridad dashboard, vuelos, pasajeros, casos_riesgo, escritorio, estandar, secundario, actas, atenas, campo, reportes, estadisticas (access.py:115-151).
- ACC-04 Ruta → módulo con prefijo más largo; `/actas/nueva` → secundario; `/reportes/estadisticas` → estadisticas; `/vuelos/pasajeros` → pasajeros (access.py:154-196).
- ACC-05 Acceso denegado en pantalla: redirección a la primera pantalla permitida + toast "Acceso denegado: su perfil no tiene permiso para este módulo." (deduplicado) y auditoría ACCESO_DENEGADO "Intento de acceso a un módulo no autorizado".
- ACC-06 Acceso denegado en API: JSON 403 "Acceso denegado: su perfil no tiene permiso para este módulo.".
- ACC-07 `pasajero_detalle` permitido con `pasajeros` o `vuelos` (middleware.py).
- ACC-08 `must_change_password`: pantallas → redirección a cambio de contraseña con aviso; API → 403 "Debe actualizar su contraseña para continuar.".
- ACC-09 `can_correct_issued_actas` = ADMINISTRADOR o COORDINADOR_SALA_API (access.py:31-35).
- ACC-10 Eliminar borradores de acta: ADMINISTRADOR o ANALISTA_SCM; eliminar actas antiguas: solo ADMINISTRADOR (actas/views.py:33-45).
- ACC-11 Catálogo de personal de actas editable solo por administrador.
- ACC-12 API sin sesión → 401 "La sesión expiró. Vuelva a ingresar." (core/api_json.py:32-35).

## 1. Autenticación (AUTH)

- AUTH-01 Login `/login`: logo, H1 "Sistema Inteligente **de Perfilamiento**", subtítulo "Una sala para leer vuelos, documentos y reservas antes de la decisión operativa.", pie "Acceso institucional · Superintendencia Nacional de Migraciones / Sistema Inteligente de Perfilamiento". Fondo animado de grafo (15 % nodos rojos).
- AUTH-02 Campos `username` ("Usuario:", placeholder "Ingrese su usuario", autofocus, se conserva el último intento) y `password` ("Contraseña:", toggle "Mostrar u ocultar contraseña").
- AUTH-03 Botón "Ingresar a la sala"; al enviar "Ingresando…" deshabilitado; bloquea doble envío y campos vacíos.
- AUTH-04 Vacío → "Ingrese usuario y contraseña para continuar."; credenciales inválidas o usuario inactivo → "Usuario o contraseña incorrectos. Por favor verifique sus credenciales.".
- AUTH-05 Éxito → toast "¡Bienvenido de nuevo, {nombre completo o usuario}!"; si debe cambiar contraseña → aviso "Por seguridad debe actualizar su contraseña antes de continuar." y redirección a cambio.
- AUTH-06 Autenticado que abre `/login` → redirige a su inicio (o a cambio de contraseña).
- AUTH-07 Auditoría LOGIN "Inicio de sesión de {u}" y LOGIN_FALLIDO "Intento fallido de acceso para {u|usuario vacío}".
- AUTH-08 Logout: audita LOGOUT "Cerró sesión ({username})", mensaje "Ha cerrado su sesión de manera segura." y vuelve al login.
- AUTH-09 Cambio de contraseña: tarjeta "Cambiar contraseña" ("Actualice su clave de acceso. Se pedirá la contraseña actual y la nueva se validará con la política de la sala."), aside "Política de seguridad" con 5 viñetas (Mínimo 10 caracteres. / Debe combinar letras y números. / No puede ser igual a la contraseña actual. / Evite datos personales evidentes (usuario, nombre, CIP). / No use contraseñas comunes ni secuencias simples.) y meta Usuario, Rol, CIP.
- AUTH-10 Campos "Contraseña actual", "Nueva contraseña" (placeholder "Mínimo 10 caracteres", medidor), "Confirmar nueva contraseña"; todos con toggle.
- AUTH-11 Medidor: +1 por longitud ≥10, ≥14, mayús+minús, dígito, símbolo → débil 25 % #dc2626 / básica 45 % #f97316 / aceptable 65 % #eab308 / sólida 85 % #16a34a / robusta 100 % #0f766e; vacío "Fortaleza: sin evaluar".
- AUTH-12 Errores: "La contraseña actual no es correcta." / "La nueva contraseña y su confirmación no coinciden." / "La nueva contraseña debe tener al menos 10 caracteres." / "Combine letras y números. No use solo letras o solo dígitos." / "La nueva contraseña debe ser distinta a la contraseña actual." + validadores (similar al usuario, común, solo numérica). General: "No se pudo cambiar la contraseña. Revise los datos ingresados.".
- AUTH-13 Éxito: se mantiene la sesión, se limpia `must_change_password`, toast "Contraseña actualizada correctamente. Su sesión activa se mantuvo por seguridad.", auditoría CAMBIO_PASSWORD "Cambió su contraseña". "Cancelar" → `/`.
- AUTH-14 Sin acceso: "Sin módulos asignados", "Su perfil ({rol}) no tiene pantallas habilitadas… Solicite al Administrador que active los módulos correspondientes en Usuarios → Accesos por perfil.", botones "Cambiar contraseña" y "Cerrar sesión".

## 2. Shell (SHELL)

- SHELL-01 Sidebar 268/80 px con logo / emblema, título "Sistema Inteligente de Perfilamiento"; secciones visibles solo si hay al menos un módulo. Ítems: Dashboard ("Sala de riesgo"), Vuelos ("Manifiestos ATSG"), Pasajeros ("Padrón y scores"), Radar LIM ("Top 15 llegadas", → dashboard#radar), Casos de riesgo ("ATSG / SIM"), Perfilamiento Escritorio, Perfilamiento Estándar, Perfilamiento Secundario, Acta Digital PS, Grupo Atenas, Equipo de Campo, Reportes, Estadísticas, Usuarios, Bitácora ("Trazabilidad").
- SHELL-02 Estado activo por ruta (incluye subrutas). Pie "Sistema operativo" y "Compactar menú"/"Expandir menú"; estado en localStorage `siger-sidebar-collapsed`; tooltips en modo compacto; ≤900 px drawer con backdrop que se cierra al navegar.
- SHELL-03 Búsqueda global (en dashboard, vuelos y riesgo): placeholder "Buscar nombre, documento, vuelo, PNR o ruta", debounce 180 ms, mínimo 2 caracteres, grupos "Pasajeros · N" y "Vuelos · N" con chip de coincidencia y pill de riesgo; botones "Ver pasajeros" y "Ver vuelos"; ↑/↓/Esc/Enter; Enter sin selección: patrón de vuelo → vuelos, si no → pasajeros; vacío → toast "Ingrese un nombre, documento, PNR, vuelo o ruta."; sin resultados "Sin coincidencias para “q”. Pulse Enter para buscar en todo el padrón y los vuelos."; error "No se pudo completar la búsqueda. Pulse Enter para abrir el padrón.".
- SHELL-04 Reglas de búsqueda (`apps/vuelos/search.py`): queryKind flight / route / contact / document / pnr / airport / name; ranking de pasajeros Documento 100/92, PNR 90, Nombre 80/70/50, Vuelo 60, Ruta 55, default 10; vuelos 100/95/70/40/20, documento 96, PNR 94; límites 12 pasajeros, 8 vuelos; nombres sin acentos.
- SHELL-05 Periodo: botón "Periodo dd/mm — dd/mm", panel "Periodo operativo", Desde/Hasta, "Hoy + mañana", "Aplicar"; por defecto hoy→mañana; localStorage `siger-period-from/to`; errores "Seleccione fecha de inicio y fin." / "El periodo es inválido: la fecha inicial no puede ser mayor que la final."; en dashboard, vuelos y pasajeros recarga la vista; en otras toast "Periodo aplicado: dd/mm — dd/mm".
- SHELL-06 Filtros rápidos: "Pasajeros riesgo alto" (pasajeros?risk=ALTO), "Casos de riesgo" (riesgo?tab=rutas), "Vuelos del periodo", "Aplicar periodo".
- SHELL-07 Sincronización (solo admin): "Cargar vuelos" (VUELOS) y "Calcular scores" (SCORE); "Encolando {label}…", estados En cola / Ejecutando / Completado / Error / Cancelado, barra de progreso, sondeo 2,5 s, toasts "{label} completado (N reg.)" / "{label}: {error}"; reanuda trabajos activos.
- SHELL-08 API de sincronización: POST solo admin (403 "Solo el Administrador puede disparar sincronizaciones."), módulos SCORE, ENRICH, VUELOS, CASOS, PNR, SIM, FULL, SCORE_ATSG (alias ATSG→VUELOS, SCORES/RIESGO→SCORE); no permitido → "Módulo no permitido"; deduplicación de trabajos en cola/ejecución ("Trabajo #id ya estaba en ejecución"); 202 "Trabajo #id encolado ({module}, hoy + mañana).".
- SHELL-09 Alertas: campana con contador, "Alertas operativas", hasta 8 (riesgo alto/extremo, riesgo medio, fallos de sync, trabajos en cola, contactos PNR, anulaciones SIM); vacío "Sin alertas pendientes / No hay indicadores críticos en este momento."; error "No se pudieron cargar alertas".
- SHELL-10 Menú de usuario: iniciales, nombre, "{rol} · {cargo}", "{rol} · CIP {cip}", accesos por módulo permitido, Usuarios y Bitácora (admin), "Cambiar contraseña", "Cerrar sesión".
- SHELL-11 Pie "© 2026 Superintendencia Nacional de Migraciones · Perfilamiento Inteligente de Pasajeros" y "● Servidor En Línea". Toasts 3,5 s, máximo 3.
- SHELL-12 Tablas ordenables: asc → desc → original; Shift+clic multicolumna; tipos número, fecha, riesgo (EXTREMO/PRIORITARIO 5, ALTO 4, RELEVANTE 3, MEDIO 2, INFORMATIVO 1, BAJO 0); vacíos al final.
- SHELL-13 Paginador "Mostrando X–Y de N registros", "Anterior", "Página n de N", "Siguiente"; página inválida → 1. [DEV-01]

## 3. Dashboard (DASH)

- DASH-01 Banda de estado: "Sala de perfilamiento: {total} pasajeros · {vuelos} vuelos · cobertura score {cov}% · último cálculo: {estado} ({registros} registros)".
- DASH-02 "Calcular scores" (solo admin [DEV-05]): encola SCORE, sondeo 1,5 s "Calculando scores en segundo plano (pct% · done/total)", éxito "Scores actualizados: N pasajeros." y recarga; errores "El cálculo de scores no se completó." / "No se pudo iniciar el cálculo de scores.".
- DASH-03 KPIs: RIESGO ALTO "Pasajeros priorizados", RIESGO MEDIO "Pasajeros en monitoreo", RIESGO BAJO "Sin incidencias", TOTAL PASAJEROS "Manifiestos procesados", TOTAL VUELOS "Vuelos registrados", COBERTURA SCORE floor(score>0·100/total)% "Evaluación ATSG activa". [DEV-03]
- DASH-04 Radar de llegadas a Lima: pestañas Internacionales (defecto) / Nacionales; "Actualizar"; "Pantalla completa" (Alt+F, Esc); leyenda (aproximación, riesgo alto, hub LIM, estela); controles + / − / LIM / Ajustar / Estelas (off) / Etiquetas (on) / ↻ / ⛶; HUD con alcance y hora [DEV-07]; estado "Top N llegadas {alcance} a LIM" / "Sin vuelos … próximos a aterrizar en LIM"; error "No se pudo actualizar el radar de llegadas."; auto-refresco 3 min con la pestaña visible; reduced motion. Mapa base oscuro con mosaicos (v1: Leaflet + Esri; prototipo: MapLibre GL + OpenFreeMap con cartografía operativa en azul profundo, nombres en español y sin vías); silueta de avión rotada según rumbo que avanza en bucle por el tramo restante hasta LIM; encuadre en LIM y aviones (orígenes solo con estelas, `dashboard.html:554-568`). Prototipo: nivel de riesgo por color + texto (EXTREMO/ALTO/MEDIO/BAJO) con resplandor y trazo discontinuo/punteado en alto/extremo; estela = tramo recorrido; anillos de distancia y pulso del hub; controles flotantes con tooltips, selector de capas (Operativo/Relieve, nombres, anillos) y pantalla completa dentro del mapa; HUD con desglose por nivel (resalta el nivel); tarjeta del vuelo al seleccionarlo en el mapa o con «Ubicar en el mapa» desde la lista (teclado; Esc cierra) con datos del contrato `live-arrivals` y acceso al detalle.
- DASH-05 Datos del radar (`api/views.py:303-458`): destino LIM, no COMPLETADO, ETA en [ahora−45 min, ahora+18 h], ETA por defecto ETD+3 h, nacional si ambos extremos en Perú, progreso 0,04–0,96, orden por minutos a aterrizar; popup vuelo/ruta/alcance/estado/ETA/proximidad/pasajeros/riesgo; ETA "Sin ETA" / "Aterrizando" / "En N min" / "En H h M min".
- DASH-06 Panel lateral "Top 15 {alcance}": En radar, Pasajeros, En operación, Riesgo alto; lista con rango, vuelo, origen, estado, ETA; vacío "No hay llegadas próximas a LIM en la ventana actual.".
- DASH-07 Top nacionalidades (6, barras con %); vacío "Sin datos de nacionalidad.". [DEV-03]
- DASH-08 Top 5 pasajeros por score del día operativo (score>0): nombre, chip de riesgo, "{tipo}: {doc} · {vuelo} ORG→DST · dd/mm HH:MM · N vuelos hoy", factores, anillo "Score ATSG"; "Registrar acta" (si secundario) y "Ver resumen ↗" (si pasajeros o vuelos); "Ver todos los pasajeros"; vacío "No hay pasajeros con score en el día operativo dd/mm/YYYY.". [DEV-04]
- DASH-09 Vuelos del periodo (10, orden por salida): #, Vuelo, Carrier, Origen, Destino, Salida, Pax, Estado; "Ver todos"; vacío "No hay vuelos registrados en la base de datos.".
- DASH-10 Distribución de riesgo (donut "Registros", Alto/Medio/Bajo). [DEV-02]

## 4. Vuelos (VUE)

- VUE-01 `/vuelos` "Centro de Control de Vuelos", "{N} vuelos · 50 por página[ · del {from} al {to}, ambos días incluidos]".
- VUE-02 Filtros: q "Buscar vuelo, aerolínea o ruta...", Origen IATA, Destino IATA (≤4, mayúsculas), Aerolínea / carrier, Desde/Hasta (periodo; se ignoran con q), Estado (PROGRAMADO / EN OPERACIÓN / COMPLETADO), Operación (Llegada/Salida/Tránsito/Otro), Riesgo (Extremo/Alto/Medio/Bajo); "Filtrar" y "Limpiar".
- VUE-03 Orden: con q `-salida`; solo periodo `salida asc`; ninguno `-salida`. Paginación 50.
- VUE-04 Columnas #, Vuelo, Aerolínea, Origen, Destino, Fecha Salida, Fecha Llegada, Operación, Pasajeros, Nivel Riesgo; vacío "No se encontraron vuelos que coincidan con la búsqueda.".
- VUE-05 Modal "Detalle operativo del vuelo" ("Lista de pasajeros · abra el resumen en otra pestaña."): ORIGEN → DESTINO, Vuelo, Aerolínea, Salida, Llegada, Nivel de Riesgo; "Pasajeros manifestados (n)" ordenados por -score; filtros cliente nombre/documento y riesgo; columnas Nombre, Documento, Nacionalidad, Asiento, PNR, Riesgo, Score, "Ver resumen ↗"; vacío "Sin pasajeros"; carga "Cargando información del vuelo..."; error "No se pudo cargar el vuelo".
- VUE-06 Periodo inclusivo por salida, si falta llegada → fecha vuelo → fecha operativa; desde>hasta se intercambian.

## 5. Pasajeros (PAX)

- PAX-01 `/vuelos/pasajeros` "Padrón y Evaluación Integrada de Pasajeros", "{N} registros · se muestran 50 por página para no saturar el navegador.".
- PAX-02 Filtros q "Buscar por nombre, doc, PNR...", riesgo (Todos/Alto/Medio/Bajo [+Extremo DEV-19]), periodo de la barra (ignorado con q); orden -score; 50 por página.
- PAX-03 Columnas #, Pasajero, Documento "TIPO: número", Nacionalidad, Vuelo, PNR, Asiento, Riesgo ATSG, Score, Acciones ("Ver resumen ↗", "Ficha rápida", "Crear Acta"); vacío "No hay pasajeros registrados con esos criterios.".
- PAX-04 Ficha rápida "Ficha integral del pasajero" ("Consolidación ATSG, SIM-CALIDAD y SIM-ALERTA."): avatar, nombre, nacionalidad, documento, nacimiento, "Riesgo final"; Datos personales, Vuelo y Manifiesto, Evaluación ATSG/SIM ("Score Total n pts", SIM Calidad, SIM Alerta SÍ/NO), factores o "Sin factores adicionales."; "Cerrar", "Abrir resumen ↗", "Generar Acta Digital del Perfilamiento Secundario".
- PAX-05 Resumen `/vuelos/pasajeros/:id` (404 si no existe; auditoría CONSULTA "Consultó la ficha de {name} ({doc})"): barra "← Pasajeros", "Vuelos", "Imprimir", "Abrir Acta Digital"; héroe con iniciales, chips documento, nacionalidad con bandera, "{edad} años · {sexo}", "PassengerId", ruta con banderas, vuelo, ETD/ETA.
- PAX-06 KPIs: Nivel de riesgo (o "—"/"SCORE PENDIENTE"), Puntaje Total ATSG, Indicadores activos, Fecha operativa.
- PAX-07 Reglas: nivel fuera de EXTREMO/ALTO/MEDIO/BAJO → PENDIENTE; descripción de score (sin score / ≥9 "Revisión prioritaria: PuntajeTotal ATSG mayor o igual a 9." / ≥5 "Revisión recomendada: PuntajeTotal ATSG entre 5 y 8." / "Riesgo bajo: PuntajeTotal ATSG menor a 5."); barra min(100, score·10) %.
- PAX-08 Pestaña Información personal: datos personales, contacto ATSG, historial de contactos (Tipo, Dato, PNR, Vuelo, Ruta, Fecha, Origen Reserva/PNR/Caso) consolidado por documento (correos con @, teléfonos ≥6 dígitos, deduplicados).
- PAX-09 Pestaña Información del vuelo: aerolínea, número, fecha, ETD, ETA, asiento; ruta IATA, ruta países, embarque, desembarque.
- PAX-10 Pestaña Análisis de riesgo: barra de score, factores o "No se registraron factores de riesgo.", Regla ATSG, Caso ATSG, Nivel calculado, Puntaje, SIM-ALERTA.
- PAX-11 Pestaña Itinerario completo: Vuelo, Ruta, Fecha operativa, Asiento, PNR, Puntaje, Nivel; vuelo actual + manifiestos + mismo documento; vacío "No se encontraron otros vuelos.".
- PAX-12 Pestaña PNR / Reserva: localizador, fecha de reserva, forma de pago, tickets, asiento, rutas; equipaje, calidad migratoria SIM, ingresos Perú 30 d; nota de PNR compartido.
- PAX-13 Pestaña Alertas SIM: Estado SÍ/NO y Detalle ("Sin detalle adicional.").

## 6. Casos de riesgo (RSG)

- RSG-01 `/riesgo` "Matriz de Casos de Riesgo Migratorio"; `tab` contactos|rutas|coincidentes|sim (defecto rutas), `q`, `nivel`; subtítulos por pestaña.
- RSG-02 Pestañas con conteo: Contactos PNR, Rutas recurrentes, Viajes coincidentes (últimos 7 días fijos), Anulaciones SIM.
- RSG-03 Filtros: búsqueda "Buscar pasajero, ruta, teléfono, correo..." y nivel (Todos/Prioritario/Alto/Relevante/Medio/Informativo; oculto en SIM).
- RSG-04 Columnas y vacíos por pestaña (contactos, rutas, coincidentes, sim) según `casos_riesgo.html:40-182`.
- RSG-05 Detalle de caso modo vuelo (Pasajeros, PNR distintos, Vuelos, Fecha del vuelo; tabla "Pasajeros del vuelo (n)") y modo caso (Coincidencias, Pasajeros, PNR, Vuelos; "Detalle del conteo (x de y)"; vacío del desglose).
- RSG-06 Detalle SIM "Anulación SIM": anulaciones en el periodo, permanencia y 14 campos.
- RSG-07 Motor de score v3.3.53 (`riesgo/services.py:69-139`): reglas 1–9b con textos exactos; niveles ≥9 ALTO, 5–8 MEDIO, <5 BAJO; vuelo promovido a ALTO si algún pasajero ALTO.
- RSG-08 Reglas de casos: contactos compartidos ≥2 pasajeros → ALTO; rutas ≥7 PRIORITARIO, ≥4 RELEVANTE; coincidentes → INFORMATIVO; SIM reiteradas / peruano con salida → PRIORITARIO, salida → RELEVANTE, otro → INFORMATIVO.

## 7. Actas (ACT)

### Histórico
- ACT-L-01 `/actas` "Histórico de Actas Digitales", resumen "{N} acta(s) en esta vista[ · filtro aplicado]", "+ Nueva Acta Digital".
- ACT-L-02 Pestañas Todas / 1. Borrador / 2. Emitida (sin completas) / 3. Completa con conteos.
- ACT-L-03 "Buscar en" (Todo, Nombre, Documento, Número de acta, Nacionalidad, Vuelo o ruta, Inspector, Resultado o evaluación) con placeholder dinámico; tokens AND sobre columnas OR; búsqueda en vivo 220 ms; "Limpiar"; "Buscando…" / "No se pudo actualizar el listado.".
- ACT-L-04 Orden -creación; # descendente; 50 por página; columnas #, Acciones, Número Acta (✎ y "N corrección(es)"), Estado, Expediente, Pasajero ("Ver pasajero"), Documento, Vuelo / Ruta, Evaluación, Resultado Final, Inspector, Fecha.
- ACT-L-05 Acciones: BORRADOR → Editar, Eliminar (admin/analista SCM); EMITIDA/COMPLETA → Corregir (admin/coordinador), Ver, PDF, Word, Anexos, Final y Excel (si completa), Eliminar (admin + antigua).
- ACT-L-06 Vacíos "No hay actas que coincidan con el filtro aplicado." / "Aún no se han registrado Actas Digitales. Haga clic en “+ Nueva Acta Digital” para emitir una.".
- ACT-L-07 Editor de correlativo en línea: "Ej. 3239", sustento ≥20, validación en vivo 500 ms ("Validando…", disponible/ocupado, "Sin cambios respecto al número actual.", "Ingrese el número correlativo."), "El sustento es obligatorio (mínimo 20 caracteres).".
- ACT-L-08 Modal de anexos (acta firmada PDF única ≤15 MB, evidencias JPG/PNG/WEBP/PDF ≤15 MB, Ver/Quitar, Acta Final lista o pendiente).
- ACT-L-09 Eliminar con clave: "Eliminar borrador" / "Confirmar eliminación", "Ingrese su clave de acceso para confirmar la eliminación.", errores de rol, "El acta {n} es un correlativo oficial y no se puede eliminar.", clave incorrecta "La clave de acceso no es correcta. El acta no se eliminó." (ACCESO_DENEGADO), éxito "Se eliminó el {borrador|acta antigua} {n} ({name})." (ELIMINACION). Antigua = número no oficial o 2026 con correlativo ≤3153.

### Ciclo y numeración
- ACT-N-01 Borrador `BOR-YYYYMMDD-XXXXXX`; emitida `{seq:07d}-{año}-APIS-MIGRACIONES` con piso 3238 en 2026; código de validación `QR-MIGRA-XXXXXXXX`.
- ACT-N-02 EMITIDA → BORRADOR rechazado "El acta ya fue emitida"; reemisión idéntica idempotente; distinta → "Esta acta ya fue emitida. Para cambiar sus datos, use la opción de corrección.".
- ACT-N-03 COMPLETA derivada = emitida + PDF firmado + ≥1 evidencia; etiqueta de expediente (Editable · sin anexos / COMPLETA · N evidencia(s) / Firmada · falta evidencia / Sin firma · N evidencia(s) / Emitida · pendiente anexos).
- ACT-N-04 Normalización de correlativo ("3239", "3239-2026", "3239/2026", "3239 2026 APIS MIGRACIONES", completo) con sus 6 mensajes; cambio con sustento ≥20 y ActaCorrection "Número de acta"; "Correlativo actualizado: {prev} → {new}.".

### Wizard
- ACT-W-01 `/actas/nueva` "Acta de Resultado de Perfilamiento", "Perfilamiento Secundario · formulario de 12 pasos[ · nombre]", estado BORRADOR/EMITIDA/COMPLETA, pista de expediente, línea de guardado.
- ACT-W-02 Modos: manual en blanco (banner "Acta manual en blanco…", sin obligatorios, búsqueda de vuelo), vinculado a pasajero (precarga con mensajes), editar borrador, ver (solo lectura, paso 11), corregir (solo emitidas con permiso).
- ACT-W-03 12 pasos navegables libremente: Operación, Pasajero, Vuelo, Entrevista, Historial, Familia, Antecedentes, Hallazgos, Riesgo, Resultado, Vista previa, Suscripción; "Anterior", "Guardar borrador", "Siguiente", "Emitir acta" / "Guardar corrección".
- ACT-W-04 Paso 1: actaNo, fecha, hora, estado (solo lectura), Área (LLEGADA/SALIDA/TRÁNSITO)*, Operador API*, Inspector PCM* y Módulo* si no es tránsito, Grupo Operativo (GRUPO A–D)*, Turno (MAÑANA/NOCHE)*, Tipo de viajero (PAX/CREW)*.
- ACT-W-05 Paso 2: Nombres*, Primer apellido*, Segundo apellido, Fecha de nacimiento (≤ fecha del acta), Edad automática, Sexo, Estado civil, Nacionalidad*, Segunda nacionalidad, Tipo de documento*, Número de documento*, correos ATSG, correo manifestado, teléfonos, trazabilidad de contactos.
- ACT-W-06 Paso 3: Aerolínea, Número de vuelo*, ETA, ETD, Origen*, Destino*, ruta IATA, ruta países, asiento, PNR, fecha de reserva, tickets, agencia (4 campos), comprador, forma de pago (TARJETA/EFECTIVO/TERCEROS/OTRO), costo, equipaje (5 campos).
- ACT-W-07 Paso 4: Motivo (TURISMO/TRABAJO/NEGOCIOS/ESTUDIOS/FAMILIAR/OTRO)*, Detalle*, Permanencia*, Ciudad, Dirección*, Ocupación*, Empresa, Ingreso, Bolsa (EFECTIVO/DIGITAL/EFECTIVO Y DIGITAL), Monto*, Moneda, Boleto de retorno (SI/NO) → fecha de retorno* y retorno ATSG.
- ACT-W-08 Paso 5: Reside (→ tipo de residencia*, fecha), Viajó antes (→ país* y fecha*), Inadmitido antes (→ país*, fecha, motivo*).
- ACT-W-09 Paso 6: Acompañado (→ nombre*, nacionalidad*, parentesco*, cómo se conocieron), carga familiar.
- ACT-W-10 Paso 7: Antecedentes (→ país*, tipo*, estado VIGENTE/EN TRÁMITE/TERMINADO/OTRO, motivo*).
- ACT-W-11 Paso 8: 8 hallazgos por fuente (xSystems precargado "SIM-ALERTA: …", xAtsg en blanco).
- ACT-W-12 Paso 9: riesgo ATSG, puntaje, SIM-ALERTA (solo lectura), Riesgo final (ALTO/MEDIO/BAJO)*, Motivos del riesgo*.
- ACT-W-13 Paso 10: Resultado (PERSONA DE RIESGO / PERSONA SIN RIESGO)*, Solicitud (ESCRITORIO / ESTÁNDAR (CAMPO) / PCM - AIJCH / FUENTES DE SEGURIDAD / HIT / OTRO)*, impedimentos 48/49 (hasta 12, sin duplicados "Este inciso ya está registrado en otro impedimento.", contador), Validación admitido (ADMITIDO/NO ADMITIDO)* → Observaciones* si NO ADMITIDO; recomendación derivada; panel de evidencias (bloqueado en borrador).
- ACT-W-14 Paso 11: vista previa del formato reducido, "Actualizar vista previa", "Visualizar / Imprimir acta", "Descargar Word" (con avisos si no hay id).
- ACT-W-15 Paso 12: firmantes API* y PCM* (si no es tránsito), inspector de referencia, módulo*; sincronización bidireccional con paso 1.
- ACT-W-16 Autocompletado de personal (OPERADOR_API / INSPECTOR_PCM): tokens por prefijo sin acentos, resaltado, teclado, "Sin coincidencias. Puede dejar el nombre escrito."; edición del catálogo solo admin (agregar, buscar, quitar con confirmación, mínimo 3 caracteres, duplicado "Ese nombre ya está en la lista.").
- ACT-W-17 Búsqueda de vuelo en modo manual (aerolínea ≥2 y vuelo ≥3, 400 ms, alias de aerolíneas) que completa ETA, ETD, origen, destino, rutas y área; mensajes "Buscando el vuelo en ATSG…" / éxito / sin coincidencia / error.
- ACT-W-18 Validación al emitir (no aplica al manual en blanco): "Campo obligatorio", "Obligatorio para llegada o salida", "Requerido por la respuesta seleccionada", resumen "No se puede emitir el acta. Revise {n} campo(s): {labels}." y salto al primer error.
- ACT-W-19 Guardar borrador: requiere contenido ("Para guardar el borrador complete al menos un campo…"), mensaje "Borrador guardado correctamente…", URL a modo edición; fallo → copia local.
- ACT-W-20 Autosave: checkpoint local `sigerActaRecovery` + borrador al servidor a los 1 200 ms; estados "Cambios guardados en este navegador · sincronizando…" / "Borrador guardado automáticamente en el servidor" / "Sin conexión · copia local protegida" / "No se pudo sincronizar · copia local protegida"; restauración "Hay un borrador recuperable guardado en este navegador. ¿Desea restaurarlo?".
- ACT-W-21 Emitir: "Acta emitida correctamente: {n}…", modo ver, salto al paso 10; auditoría ALTA "Emitió el acta {n} · {name}".
- ACT-W-22 Corregir: modal "Sustento de la corrección" (≥20 "Escriba al menos 20 caracteres. Quedará registrado con su usuario."), diferencia de campos con etiquetas, "No hay cambios respecto al acta emitida…", historial "Trazabilidad de correcciones"; rol sin permiso → 403 "Solo el Coordinador SALA API o un administrador puede corregir un acta ya emitida." + ACCESO_DENEGADO.
- ACT-W-23 Anexos solo en actas emitidas: errores "Primero debe emitir el acta con su código oficial…", "El archivo supera el máximo de 15 MB", "El acta firmada debe ser un PDF", "Las evidencias deben ser JPG, PNG, WEBP o PDF", "Ya existe un acta firmada cargada. Elimínela antes de reemplazarla.".

### Salidas
- ACT-O-01 Vista de impresión oficial A4 (`acta_print.html`, `document.py`): encabezado, introducción, secciones 1–5, VALIDACIÓN ADMITIDO, pie institucional, página de huellas; "SIN REGISTRO"/"SIN FECHA"; área → "LLEGADAS/SALIDAS INTERNACIONALES"; hallazgo 48/49/mixto; autoimpresión.
- ACT-O-02 Word `acta-{número}.docx` con el mismo contenido y tablas de firma, validación y huellas.
- ACT-O-03 PDF simple (`simple_pdf.py`).
- ACT-O-04 Acta Final Excel `Acta-Final-{n}.xlsx`: hojas "Acta Final", "Anexos", "Evidencias visuales" (imágenes), "Formulario completo"; requiere completa (3 mensajes de preparación).
- ACT-O-05 Acta Final PDF unificado: firmada + evidencias (imagen en A4 con encabezado y pie), vista en iframe, descarga `Acta-Final-{n}.pdf`, mensajes de error.

## 8. Grupo Atenas (ATN)

- ATN-01 Lista "Grupo Atenas · Red Atenas" ("Verificación documental y atenciones. Sustituye el Excel con la misma estructura de campos."), "Exportar Excel", "+ Nueva atención".
- ATN-02 KPIs (sin ANULADO): Atenciones hoy, Auténticos hoy, Falsos hoy, Detenidos hoy, Total filtrado.
- ATN-03 Filtros q (12 campos), estado, resultado, desde, hasta; "Filtrar" / "Limpiar"; 40 por página; columnas N°, Código, Fecha, Inicio, Fin, Servidor, Documento, Titular, Nacionalidad, Resultado (pill), Acción, Ver · Editar [+Estado DEV-17]; vacío "Aún no hay atenciones con este filtro. Use + Nueva atención.".
- ATN-04 Formulario de 5 pasos (Atención, Requiriente, Documento, Titular, Resultado) con 40 campos, valores por defecto (RED ATENAS, PERÚ, CALLAO, AIJCH, IN SITU, SI, NO, AUTÉNTICO, PROSIGUE SU VIAJE), obligatorios fecha, servidor, tipo de documento, N° identidad, nombres, primer apellido; FALSO → "Indique la acción tomada ante documento falso."; banner "Revise los campos marcados. Hay errores en el formulario."; abre el primer paso con error; mayúsculas y "-" → vacío.
- ATN-05 Código `ATN-{año}-{item:04d}` correlativo anual; mensajes "Registro {codigo} guardado correctamente." / "Registro {codigo} actualizado.".
- ATN-06 Detalle con pills (resultado, DETENIDO, INTERCEPTADO), 4 secciones, "Editar", "Listado", "Anular" (si no anulado, confirmación "¿Anular este registro?", mensaje "Registro {codigo} anulado.").
- ATN-07 Excel `red-atenas-YYYYMMDD.xlsx`, hoja "Red Atenas", 40 columnas, cabecera #0F766E, filtros vigentes, ≤8000, orden fecha/item asc.

## 9. Equipo de Campo (CMP)

- CMP-01 Lista "Equipo de Campo" con "Exportar Excel" y "+ Nueva ocurrencia"; KPIs Ocurrencias hoy, Persona de riesgo hoy, Inadmitidos hoy, Otros hoy, Total filtrado.
- CMP-02 Filtros q, estado, tipo, grupo, desde, hasta; 40 por página; columnas Ítem, Código, Fecha, Hora, Grupo, Ubicación, Tipo (pill), Persona, Nacionalidad, Informe, Ver · Editar; vacío "Aún no hay ocurrencias con este filtro. Use + Nueva ocurrencia para dejar el Excel.".
- CMP-03 Formulario de 4 secciones; obligatorios fecha, ubicación, tipo, detalle ("Indique un breve resumen de la ocurrencia."); INADMITIDOS → nombre completo "Obligatorio para ocurrencias de tipo Inadmitidos."; mayúsculas; grupo A por defecto.
- CMP-04 Código `CMP-{año}-{item:04d}`; mensajes "Ocurrencia {codigo} registrada." / "actualizada." / "anulada.".
- CMP-05 Detalle con pills de tipo y estado, secciones Operativo, Detalle, Persona, Auditoría (creado/actualizado por).
- CMP-06 Excel `equipo-campo-YYYYMMDD.xlsx`, hoja "Equipo de Campo", 15 columnas, cabecera #1D4ED8.

## 10. Perfilamiento Escritorio (ESC)

- ESC-01 `/escritorio` "Consolidado de Perfilamiento de Escritorio"; carga masiva: zona de arrastre (.xlsx, ≤25 MB), Grupo (Detectar / A–D), Turno* (Mañana/Tarde, "Seleccione el turno: Mañana o Tarde."), Periodo (≤80); "Procesar y guardar en BD", "Quitar archivo".
- ESC-02 Importador: detección de hoja y cabecera (filas 1–40, columnas 1–80, puntuación ≥3), metadatos (remitente, servidor, fecha de envío, grupo), fila de instrucciones omitida, 53 columnas canónicas con alias, columnas obligatorias Fecha de análisis y Resultado, validación todo o nada (fecha sin hora; resultado ALTO / RIESGO MEDIO / SIN RIESGO), máximo 25 mensajes "Hay {n} incidencias más. No se guardó ninguna fila.", modal "No se cargó el archivo".
- ESC-03 Éxito "Carga registrada: {n} filas del grupo {label}.", abre la carga.
- ESC-04 KPIs CARGAS, FILAS IMPORTADAS, GRUPO ACTIVO, OMITIDAS, ESTADO.
- ESC-05 Historial: búsqueda (350 ms), grupo, "Recargar historial", columnas Fecha carga, Grupo, Turno, Archivo, Filas, Estado, Usuario, Ver; vacío "Sin cargas registradas."; 30 por página [DEV-15].
- ESC-06 Detalle: meta, "Eliminar carga" (confirmaciones), edición en línea de 53 columnas + Usuario, celdas cambiadas resaltadas, "Guardar cambios (n)", búsqueda de filas, 50 por página, aviso al salir con cambios, mensaje "Se guardaron {n} filas editadas en el consolidado {label}.".

## 11. Perfilamiento Estándar (EST)

- EST-01 `/estandar` "Perfilamiento Estándar": Código de vuelo* (compacto ≥3), Fecha* (hoy Lima [DEV-16]); "Buscar pasajeros"; "Indique el código de vuelo y la fecha."; "No hay un vuelo con ese código en la fecha indicada.".
- EST-02 Precarga: filas prellenadas (fecha_hora, responsable, vuelo, tipo_pax, nombres, apellidos, sexo, tipo de documento, documento, nacionalidad) y sobrescritura con valores guardados; nota de documentos recuperados/faltantes.
- EST-03 KPIs PASAJEROS, CAMPOS EN ROJO, LISTOS, ESTADO (SIN DATOS / BORRADOR / VALIDADA / GUARDADA / PARCIAL).
- EST-04 Grilla de 16 columnas editables (texto y selects con opciones de la v1) + Usuario; celdas inválidas en rojo, filas listas en verde, guardadas con borde; reglas de fila lista.
- EST-05 Guardado parcial: "Carga de perfilamiento estándar creada|actualizada: {n} filas de {code} ({r} completas, {p} pendientes).", "No hay filas para guardar.".
- EST-06 Cargas guardadas: búsqueda, "Actualizar listado", columnas Vuelo, Fecha, Pasajeros, Completas, Pendientes, Estado, Usuario, Actualizado, Acciones (Revisar, Editar/Continuar edición); vacío "Aún no hay cargas de vuelo guardadas."; revisión solo lectura con celdas faltantes en naranja.

## 12. Reportes y Estadísticas (REP)

- REP-01 `/reportes` (módulo reportes, pestaña escritorio) y `/reportes/estadisticas` (módulo estadisticas, pestaña gráficos); pestañas Escritorio, Estándar, Secundario, Riesgo ATSG, Volúmenes, Estadísticas [DEV-11].
- REP-02 Periodo de la barra; por defecto hoy−6 → hoy; tope de 90 días; chip "Periodo …"; estado "N día(s) · actualizado" / "No se pudo cargar el reporte.". [DEV-08]
- REP-03 Escritorio ESC-01..08, gráficos (con/sin riesgo, tendencia, sexo, ciudad top 7, nacionalidad top 8, edad por rangos, aerolínea top 10), tablas productividad por analista y nacionalidad × procedencia.
- REP-04 Estándar EST-01..08, gráficos (movimiento, nivel, derivados, sexo, nacionalidad, nivel × movimiento, motivos de no derivación), tabla "Calidad · Alto/Extremo sin derivar".
- REP-05 Secundario SEC-01..08 [DEV-09], gráficos (riesgo, casos y tasa por origen, sexo, nacionalidad, acciones, aerolínea, edad, tendencia), tabla procedencia → nacionalidad.
- REP-06 Riesgo ATSG: 6 KPIs y tablas pasajeros priorizados, nacionalidades con riesgo alto, vuelos de riesgo, casos ATSG/SIM.
- REP-07 Volúmenes: 6 KPIs [DEV-10], tablas producción diaria, resultado de actas, inspectores/equipos.
- REP-08 Estadísticas: 6 KPIs, gráficos tendencia operativa, distribución de riesgo, volúmenes, resultado de actas, rangos de score, top nacionalidades, casos por tipo.

## 13. Usuarios (USR)

- USR-01 "Administración de usuarios", "Nuevo usuario", "Actualizar" ("Datos actualizados."), KPIs Total, Activos, Inactivos, Administrador, Perfiles; pestañas Usuarios, Accesos por perfil, Bitácora.
- USR-02 Directorio: búsqueda 280 ms (usuario, nombre, apellido, correo, CIP), Perfil, Estado; columnas Usuario, Nombre, Perfil, CIP, Dependencia, Estado, Último acceso, Acciones (Editar, Contraseña, Desactivar/Activar, propio deshabilitado); vacío "No hay usuarios con esos filtros.".
- USR-03 Modal alta/edición con 14 campos y validaciones cliente en orden (8 mensajes) y servidor ("Ya existe un usuario con ese nombre.", "No puede quitarse el perfil Administrador a sí mismo.", "Debe permanecer al menos un Administrador activo.", "No puede desactivarse a sí mismo."); toasts "Usuario creado correctamente." / "Usuario actualizado."; eventos ALTA, EDICION, PERFIL.
- USR-04 Restablecer contraseña con "Obligar cambio en el próximo acceso"; "La confirmación no coincide."; evento PASSWORD; toast "Contraseña restablecida.".
- USR-05 Matriz 15 × 8 con celdas bloqueadas (admin, usuarios=false, dashboard=true [+auditoria DEV-12]); "Guardar accesos" → "Accesos guardados (n cambio(s))." / "Accesos guardados. La matriz ya estaba actualizada."; evento ACCESOS por rol; los cambios afectan de inmediato al menú y a los guards.
- USR-06 Bitácora administrativa: últimos 40 eventos; vacío "Sin eventos / Las acciones administrativas aparecerán aquí.".

## 14. Auditoría (AUD)

- AUD-01 "Bitácora de auditoría" ("Trazabilidad de consultas, registros, ediciones y accesos. Visible solo para el perfil Administrador."), "Exportar CSV".
- AUD-02 Contadores: Eventos filtrados, Hoy, Accesos fallidos hoy, Accesos denegados hoy.
- AUD-03 Filtros q (resumen, registro, criterio, ruta, IP), usuario, acción (12), módulo (15), desde, hasta; "Filtrar" / "Limpiar".
- AUD-04 Tabla Fecha y hora, Usuario, Perfil, Acción (pill por color), Módulo, Qué hizo, Registro / criterio, IP; 40 por página; vacío "Aún no hay eventos con este filtro. La bitácora se llena con la actividad de los usuarios.". [DEV-01]
- AUD-05 CSV `bitacora-siger.csv` UTF-8 BOM, ≤5000, columnas Fecha, Usuario, Perfil, Acción, Módulo, Resumen, Registro, Criterio, IP, Ruta, Estado HTTP.
- AUD-06 Eventos: CONSULTA por pantalla, BUSQUEDA con criterio, ALTA/EDICION/ELIMINACION por mutación, DESCARGA por exportación, LOGIN/LOGOUT/LOGIN_FALLIDO, ACCESO_DENEGADO, CAMBIO_PASSWORD, SINCRONIZACION; secretos eliminados.

## 15. Transversales (UX)

- UX-01 Cada pantalla con estados de carga, error (con "Reintentar") y sin resultados.
- UX-02 Escritorio ≥1024, tablet 600–1023, móvil <600 sin scroll horizontal de página; todas las acciones alcanzables.
- UX-03 Tablas en tarjetas en móvil con toda la información; filtros en panel plegable.
- UX-04 Gráficos ECharts interactivos, legibles y adaptables; filtros coherentes entre KPIs, gráficos y tablas.
- UX-05 Persistencia local de los datos ficticios entre recargas; "Restablecer datos demo".
