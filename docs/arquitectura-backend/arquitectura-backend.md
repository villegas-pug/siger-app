# Arquitectura backend propuesta para SIGER

**Estado: propuesta para revisión; no aprobada.** Este documento es la fuente de verdad de la propuesta de arquitectura backend. Las decisiones pendientes no constituyen autorización de implementación ni conformidad institucional.

## Objetivo y antecedentes

Migrar la tecnología del sistema preservando las funcionalidades, reglas de negocio, perfiles, permisos y resultados de SIGER v1. La propuesta organiza el backend como un monolito modular en Java y Spring Boot, por funcionalidades y capas. PostgreSQL es el motor confirmado para SIGER y el backend accederá a él mediante JPA e Hibernate.

El [acta del 23 de noviembre de 2026](../Acta_Reunion_000001_2026_SRIM_OTIC_MIGRACIONES.docx) recoge una **recomendación sujeta a evaluación**: Angular para la interfaz, Python para procesamiento y una capa Java/Spring Boot para seguridad y exposición de API. El tratamiento de Django y la transferencia de soporte están pendientes. El acta no prescribe un monolito modular ni OAuth 2.0.

Cristopher comunicó que OTIC recomienda OAuth 2.0 para la migración. En respuesta se propone evaluar OAuth 2.0 junto con OpenID Connect (OIDC), con usuarios administrados por SIGER. Su diseño concreto y conformidad institucional siguen pendientes. Para revisar la propuesta, consulta la [infografía ejecutiva](siger-arquitectura-ejecutiva-backend.png) y el [mapa técnico del monorepositorio](siger-arquitectura-backend.png). Las fuentes editables se conservan en [infografia-arquitectura.svg](infografia-arquitectura.svg) y [mapa-backend.svg](mapa-backend.svg).

## Vista general

```mermaid
flowchart LR
    U[Usuario] --> A[Frontend Angular]
    A -->|HTTPS · cookie de sesión · CSRF| S
    U -. Inicio de sesión .-> I
    S <-->|Canje de código y tokens OAuth 2.0 / OIDC| I

    subgraph SOL[Solución SIGER]
        direction TB
        I[Emisor OAuth 2.0 / OIDC de SIGER<br/>Despliegue por definir]
        subgraph B[Backend: monolito modular · Java / Spring Boot]
            direction TB
            S[Spring Security<br/>Sesión y control de acceso]
            F[Funcionalidades de SIGER]
            UA[Usuarios y auditoría]
            P[JPA / Hibernate]
            S --> F --> P
            S --> UA
            UA --> P
        end
        D[(PostgreSQL)]
        P --> D
        I -. Usuarios y credenciales<br/>persistencia por definir .-> D
    end
```

El diagrama muestra las responsabilidades lógicas del backend. La ubicación del componente de identidad y su persistencia se definirán con OTIC. El procesamiento de datos en Python forma parte de la recomendación del acta. El intercambio con el backend y la convivencia o sustitución de Django siguen pendientes de definición.

## Organización de cada funcionalidad

```mermaid
flowchart LR
    C[Controller<br/>API HTTP y validación de entrada] --> S[Service<br/>casos de uso y reglas]
    S --> R[Repository<br/>acceso a datos]
    R --> J[JPA / Hibernate] --> DB[(PostgreSQL)]
    C -. Solicitud / respuesta .-> DTO[DTO]
    S -. Conversión cuando corresponda .-> M[Mapper]
    R -. Persistencia .-> E[Entity]
    H[Handler de errores] -. Respuesta de error .-> C
```

Los controladores delegan las reglas a servicios; los repositorios encapsulan el acceso a datos. Los DTO delimitan el contrato de la API; los mappers se usan cuando la conversión es necesaria. Las entidades representan datos persistentes. Los handlers traducen errores a respuestas coherentes; los problemas transversales pueden gestionarse de forma compartida. `model` se agrega solo cuando existe un concepto distinto de la entidad o del DTO. No se crean capas o directorios vacíos por obligación.

```text
siger-app/
├── AGENTS.md
├── docs/
├── frontend/                         # Angular
├── siger-legacy-v1/                  # versión existente; destino por definir
└── backend/                          # Spring Boot propuesto
    ├── pom.xml                       # Maven propuesto
    ├── mvnw
    ├── mvnw.cmd
    ├── .mvn/wrapper/
    └── src/
        ├── main/
        │   ├── java/<paquete-base>/
        │   │   ├── SigerApplication.java
        │   │   ├── config/
        │   │   ├── security/
        │   │   │   ├── config/
        │   │   │   ├── oauth2/
        │   │   │   ├── session/
        │   │   │   └── authorization/
        │   │   ├── shared/
        │   │   └── features/
        │   │       ├── usuarios/
        │   │       ├── auditoria/
        │   │       ├── alertas/
        │   │       ├── busqueda/
        │   │       ├── dashboard/
        │   │       ├── vuelos/
        │   │       ├── pasajeros/
        │   │       ├── riesgo/
        │   │       ├── actas/
        │   │       ├── escritorio/
        │   │       ├── estandar/
        │   │       ├── atenas/
        │   │       ├── campo/
        │   │       ├── reportes/
        │   │       └── sincronizacion/
        │   └── resources/
        │       └── application.yml
        └── test/java/<paquete-base>/
```

El árbol muestra el destino propuesto dentro de `siger-app/backend/`. Maven y el paquete base están pendientes de aprobación. Cada funcionalidad conserva sus reglas y expone sus dependencias a través de interfaces explícitas. El mapa amplía `actas/` como ejemplo de los subdirectorios que pueden usarse según la necesidad de cada funcionalidad.

## Correspondencia entre frontend y backend

La tabla cubre las 13 carpetas de funcionalidades de Angular, las 15 claves de acceso y tres operaciones transversales. Las claves identifican el catálogo de acceso, mientras que los paquetes agrupan las responsabilidades del backend.

| Pantalla o capacidad | Origen Angular | Clave de acceso | Paquete Java propuesto |
| --- | --- | --- | --- |
| Ingreso, sesión, cierre y cambio de contraseña | `auth` | — (según operación) | `security/`, con `features/usuarios/` para cuentas |
| Dashboard | `dashboard` | `dashboard` | `features/dashboard/` |
| Radar LIM | `dashboard`, `/#radar` | `mapa` | `features/dashboard/` |
| Vuelos y manifiestos | `vuelos`, `/vuelos` | `vuelos` | `features/vuelos/` |
| Pasajeros, resumen y ficha | `pasajeros`, `/vuelos/pasajeros` | `pasajeros` | `features/pasajeros/` |
| Casos de riesgo ATSG/SIM | `riesgo`, `/riesgo` | `casos_riesgo` | `features/riesgo/` |
| Perfilamiento Escritorio | `escritorio` | `escritorio` | `features/escritorio/` |
| Perfilamiento Estándar | `estandar` | `estandar` | `features/estandar/` |
| Perfilamiento Secundario | `actas`, `/actas/nueva` | `secundario` | `features/actas/` |
| Acta Digital PS, histórico e impresión | `actas`, `/actas` | `actas` | `features/actas/` |
| Grupo Atenas | `atenas` | `atenas` | `features/atenas/` |
| Equipo de Campo | `campo` | `campo` | `features/campo/` |
| Reportes | `reportes`, `/reportes` | `reportes` | `features/reportes/` |
| Estadísticas | `reportes`, `/reportes/estadisticas` | `estadisticas` | `features/reportes/` |
| Usuarios, perfiles y matriz de permisos | `usuarios` | `usuarios` | `features/usuarios/` |
| Bitácora | `auditoria` | `auditoria` | `features/auditoria/` |
| Búsqueda global | Barra superior, `/api/search` | — (sesión) | `features/busqueda/` |
| Alertas | Barra superior, `/api/alerts` | — (sesión) | `features/alertas/` |
| Estado e inicio de sincronizaciones | Servicio de sincronización, `/api/sync/jobs` | — (sesión, inicio solo para administrador) | `features/sincronizacion/` |

Fuentes de la correspondencia: [rutas Angular](../../frontend/src/app/app.routes.ts), [catálogo de acceso](../../frontend/src/app/domain/rules/access.rules.ts), [rutas simuladas](../../frontend/src/app/mock/api/routes.ts), [inventario de paridad](../frontend-prototipo/inventario-paridad.md) y [código legado de las operaciones transversales](../../siger-legacy-v1/apps/api/views.py).

Las claves se verifican por operación. Por ejemplo, el catálogo identifica el radar con `mapa` y la API simulada usa `dashboard` para las llegadas. El inventario de v1 recoge que se puede acceder al detalle de pasajero con `pasajeros` o `vuelos`, mientras la ruta Angular exige `pasajeros`. Antes de fijar el contrato del backend, resolver esas diferencias y revisar las [desviaciones documentadas](../frontend-prototipo/desviaciones.md). Las opciones de simulación y datos demo pertenecen al prototipo.

## Identidad, sesión y autorización

```mermaid
sequenceDiagram
    actor Usuario
    participant Angular as Angular / navegador
    participant Backend as Backend Spring Boot
    participant Identidad as Identidad SIGER (propuesta)
    participant Datos as Usuarios y permisos SIGER
    Usuario->>Angular: Solicita ingresar
    Angular->>Backend: Inicia autenticación
    Backend-->>Angular: Redirige al emisor OAuth 2.0 / OIDC
    Angular->>Identidad: Abre el inicio de sesión
    Identidad-->>Usuario: Solicita usuario y contraseña de SIGER
    Usuario->>Identidad: Proporciona credenciales
    Identidad->>Datos: Verifica cuenta y credenciales
    Identidad-->>Angular: Redirige al backend con el código
    Angular->>Backend: Entrega el código de autorización
    Backend->>Identidad: Canjea el código por tokens
    Identidad-->>Backend: Entrega tokens
    Backend-->>Angular: Establece sesión mediante cookie segura
    Angular->>Backend: Solicita operación con sesión y CSRF cuando corresponda
    Backend->>Datos: Comprueba estado, perfil y permisos
    Backend-->>Angular: Resultado o acceso denegado
```

El esquema es conceptual: el flujo y los límites de despliegue se detallarán al seleccionar el componente de identidad. El backend mantiene los tokens del protocolo fuera del acceso directo de JavaScript; el navegador recibe una cookie de sesión con `HttpOnly`, `Secure` y `SameSite` apropiado al flujo, bajo HTTPS. La cookie contiene un identificador de sesión, no elimina toda credencial del navegador. Se requiere protección CSRF para solicitudes con efectos y protección frente a XSS; una cookie `HttpOnly` no impide que código malicioso actúe desde el navegador.

En la propuesta, `security/config/` concentra la configuración de Spring Security, `security/oauth2/` la integración del backend con el emisor, `security/session/` la sesión y CSRF, y `security/authorization/` las comprobaciones de acceso. `features/usuarios/` gestiona cuentas, perfiles y matriz de permisos. `features/auditoria/` registra los eventos de seguridad y de negocio que correspondan. La ubicación física del emisor sigue pendiente.

OIDC permite verificar la identidad y OAuth 2.0 gestionar la autorización de acceso a recursos. Ninguno reproduce automáticamente los permisos y reglas de SIGER: el backend debe verificar el estado del usuario y la autorización correspondiente en cada operación, sin depender de la visibilidad de la interfaz. Los cambios de permisos y desactivaciones deben reflejarse en el acceso efectivo de acuerdo con el comportamiento que se verifique en v1.

**Ejemplo:** un inspector autenticado solicita consultar actas. El backend comprueba su perfil y acceso al módulo antes de responder. Para corregir un acta emitida aplica además la regla específica: administrador o coordinador SALA API. Una solicitud de otro perfil se rechaza. Las eliminaciones sujetas a confirmación de contraseña deben conservar esa verificación y su auditoría.

## Funcionalidad que debe preservarse

La referencia funcional es el código de [`siger-legacy-v1`](../../siger-legacy-v1/) y el [inventario de paridad](../frontend-prototipo/inventario-paridad.md), que debe contrastarse con el código ante cualquier discrepancia. Entre los comportamientos a conservar están:

- Ingreso y cierre de sesión, rechazo de usuarios inactivos, cambio de contraseña y cambio obligatorio cuando se haya establecido, con las validaciones existentes.
- Alta, edición, activación y desactivación de usuarios; perfil por usuario; matriz editable de acceso a módulos y restricciones para conservar al menos un administrador activo.
- Control en servidor de acceso por módulo y por operación, incluidos los permisos específicos de actas y la confirmación de contraseña cuando corresponda.
- Auditoría de accesos, rechazos, cambios administrativos y operaciones relevantes, sin registrar contraseñas ni tokens.
- Las demás reglas, datos, resultados y flujos de SIGER v1, no solo los de seguridad. Las posibles discrepancias o cambios de comportamiento se elevan para aprobación; no se presumen autorizados.

El prototipo Angular actual usa datos ficticios y un interceptor simulado con `Bearer`. Su integración deberá adaptarse a la sesión propuesta sin alterar las funcionalidades aceptadas; el contrato efectivo y las diferencias de la v1 deben verificarse antes de implementar.

## Decisiones pendientes para OTIC y el proyecto

1. Aprobar la arquitectura modular y precisar el alcance de OAuth 2.0/OIDC, el componente de identidad, su despliegue, custodia de claves, sesiones y responsabilidades operativas.
2. Inventariar los formatos reales de contraseñas Django y acordar una migración compatible y segura; no asumir compatibilidad directa ni recuperar contraseñas en texto claro. Definir el tratamiento de sesiones existentes y cuentas inactivas.
3. Definir el esquema de PostgreSQL, las fuentes existentes y la estrategia de migración y recuperación.
4. Determinar cómo interactúan Java y Python, y si Django convivirá con el nuevo backend o será sustituido, sin interrumpir las funciones vigentes.
5. Acordar despliegue, gestión de secretos, monitoreo, disponibilidad y controles institucionales. Revisar los valores predeterminados de credenciales presentes en configuración de v1 y confirmar si deben rotarse.

## Criterios de aceptación para la futura implementación

- Comparar v1 y el nuevo backend por perfil, módulo y operación: mismo acceso autorizado o denegado, mismas reglas y resultados funcionales sobre datos equivalentes.
- Verificar ingreso, cuenta inactiva, cambio de contraseña obligatorio, cierre y expiración de sesión, y la aplicación de cambios de perfil y permisos.
- Verificar la matriz de acceso, la conservación de un administrador activo, las reglas de corrección y eliminación de actas, la confirmación de contraseña y los eventos de auditoría.
- Verificar la adaptación del frontend, protección CSRF, sesión y controles de seguridad, además de los escenarios de error e integración que se acuerden con OTIC.
- Verificar la migración de usuarios y credenciales con formatos reales identificados y preservar los datos funcionales. Resolver y aprobar cualquier diferencia antes de la puesta en servicio.

Estas verificaciones describen la aceptación futura; su ejecución requiere autorización explícita del usuario.
