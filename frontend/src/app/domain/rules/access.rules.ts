// Catálogo de módulos, perfiles y reglas de acceso (réplica de apps/usuarios/permissions.py y access.py).
import { ModuleDef, ModuleKey, RoleCode, RoleDef, RoleModuleAccess } from '../models/access.model';

export const MODULE_CATALOG: ModuleDef[] = [
  { key: 'dashboard', label: 'Dashboard', section: 'Inicio', hint: 'Sala de riesgo', icon: 'space_dashboard', path: '/' },
  { key: 'vuelos', label: 'Vuelos', section: 'Centro de riesgo', hint: 'Manifiestos ATSG', icon: 'flight', path: '/vuelos' },
  { key: 'pasajeros', label: 'Pasajeros', section: 'Centro de riesgo', hint: 'Padrón y scores', icon: 'groups', path: '/vuelos/pasajeros' },
  { key: 'mapa', label: 'Radar LIM', section: 'Centro de riesgo', hint: 'Top 15 llegadas', icon: 'radar', path: '/', fragment: 'radar' },
  { key: 'casos_riesgo', label: 'Casos de riesgo', section: 'Centro de riesgo', hint: 'ATSG / SIM', icon: 'policy', path: '/riesgo' },
  { key: 'escritorio', label: 'Perfilamiento Escritorio', section: 'Operaciones', icon: 'table_view', path: '/escritorio' },
  { key: 'estandar', label: 'Perfilamiento Estándar', section: 'Operaciones', icon: 'fact_check', path: '/estandar' },
  { key: 'secundario', label: 'Perfilamiento Secundario', section: 'Operaciones', icon: 'assignment_ind', path: '/actas/nueva', queryParams: { mode: 'new', manual: '1' } },
  { key: 'actas', label: 'Acta Digital PS', section: 'Operaciones', icon: 'description', path: '/actas' },
  { key: 'atenas', label: 'Grupo Atenas', section: 'Operaciones', icon: 'verified_user', path: '/atenas' },
  { key: 'campo', label: 'Equipo de Campo', section: 'Operaciones', icon: 'badge', path: '/campo' },
  { key: 'reportes', label: 'Reportes', section: 'Análisis', icon: 'summarize', path: '/reportes' },
  { key: 'estadisticas', label: 'Estadísticas', section: 'Análisis', icon: 'monitoring', path: '/reportes/estadisticas' },
  { key: 'usuarios', label: 'Usuarios', section: 'Administración', icon: 'manage_accounts', path: '/usuarios', adminOnly: true },
  { key: 'auditoria', label: 'Bitácora', section: 'Administración', hint: 'Trazabilidad', icon: 'history', path: '/auditoria', adminOnly: true },
];

export const MODULE_KEYS: ModuleKey[] = MODULE_CATALOG.map((m) => m.key);
export const MODULE_BY_KEY = Object.fromEntries(MODULE_CATALOG.map((m) => [m.key, m])) as Record<ModuleKey, ModuleDef>;
export const SECTIONS = ['Inicio', 'Centro de riesgo', 'Operaciones', 'Análisis', 'Administración'] as const;

const SALA_MODULES: ModuleKey[] = [
  'dashboard', 'vuelos', 'pasajeros', 'mapa', 'casos_riesgo', 'escritorio', 'estandar',
  'secundario', 'actas', 'atenas', 'campo', 'reportes', 'estadisticas',
];
const ANALISIS_MODULES: ModuleKey[] = ['dashboard', 'vuelos', 'pasajeros', 'mapa', 'casos_riesgo', 'reportes', 'estadisticas'];

export const ROLE_DEFINITIONS: RoleDef[] = [
  { code: 'ADMINISTRADOR', label: 'Administrador', description: 'Administrador supremo del sistema. Único perfil con acceso al módulo de usuarios.', defaultTitle: 'Administrador del Sistema SIGER-MIGRA', modules: MODULE_KEYS },
  { code: 'INSPECTOR_API', label: 'Inspector API', description: 'Inspector API. Ve Centro de riesgo y Operaciones completos.', defaultTitle: 'Inspector API - Sala de Riesgos', modules: SALA_MODULES },
  { code: 'COORDINADOR_SALA_API', label: 'Coordinador SALA API', description: 'Coordinador de la Sala API. Mismos módulos que Inspector API. Junto con el Administrador, puede corregir actas ya emitidas dejando sustento y trazabilidad.', defaultTitle: 'Coordinador SALA API', modules: SALA_MODULES },
  { code: 'INSPECTOR_AIJCH', label: 'Inspector AIJCH', description: 'Inspector AIJCH. Ve Centro de riesgo y Operaciones completos.', defaultTitle: 'Inspector AIJCH - UFASM', modules: SALA_MODULES.filter((m) => m !== 'estadisticas') },
  { code: 'GRUPO_ATENAS', label: 'Grupo Atenas', description: 'Operadores del Grupo Atenas. Registro operativo de control y validación de admisión.', defaultTitle: 'Operador Grupo Atenas', modules: ['dashboard', 'atenas', 'reportes'] },
  { code: 'EQUIPO_CAMPO', label: 'Equipo de Campo', description: 'Personal de campo. Registro de ocurrencias operativas en puestos de control.', defaultTitle: 'Operador Equipo de Campo', modules: ['dashboard', 'campo', 'reportes'] },
  { code: 'ANALISTA_SCM', label: 'Analista SCM', description: 'Análisis de riesgo y seguimiento operativo SCM.', defaultTitle: 'Analista SCM - Gestión de Riesgo', modules: ANALISIS_MODULES },
  { code: 'DIRECTIVO', label: 'Directivos', description: 'Alta dirección / supervisión estratégica.', defaultTitle: 'Directivo - Especialista en Riesgos', modules: ANALISIS_MODULES },
];

export const ROLE_BY_CODE = Object.fromEntries(ROLE_DEFINITIONS.map((r) => [r.code, r])) as Record<RoleCode, RoleDef>;
export const ADMIN_ROLE: RoleCode = 'ADMINISTRADOR';
export const COORDINADOR_SALA_API: RoleCode = 'COORDINADOR_SALA_API';

export function roleLabel(role: string): string {
  return ROLE_BY_CODE[role as RoleCode]?.label ?? (role || 'Sin perfil');
}

export function defaultModulesForRole(role: string): ModuleKey[] {
  const def = ROLE_BY_CODE[role as RoleCode];
  return def ? [...def.modules] : ['dashboard'];
}

export interface AccessSubject {
  role: RoleCode;
  isSuperuser: boolean;
}

export function isSystemAdmin(user: AccessSubject | null | undefined): boolean {
  return !!user && (user.isSuperuser || user.role === ADMIN_ROLE);
}

/** access.py:31-35 — Administrador o Coordinador SALA API. */
export function canCorrectIssuedActas(user: AccessSubject | null | undefined): boolean {
  return isSystemAdmin(user) || user?.role === COORDINADOR_SALA_API;
}

/** actas/views.py:33-40 — Administrador o Analista SCM. */
export function canDeleteDrafts(user: AccessSubject | null | undefined): boolean {
  return isSystemAdmin(user) || user?.role === 'ANALISTA_SCM';
}

/** access.py:64-86. `matrix` son las filas guardadas para el rol (o vacío si no hay). */
export function modulesForUser(user: AccessSubject | null | undefined, matrix: RoleModuleAccess[]): Set<ModuleKey> {
  if (!user) return new Set();
  if (isSystemAdmin(user)) return new Set(MODULE_KEYS);
  const role = user.role || 'INSPECTOR_AIJCH';
  const rows = matrix.filter((r) => r.role === role);
  let allowed: Set<ModuleKey>;
  if (rows.length === 0) {
    allowed = new Set(defaultModulesForRole(role));
  } else {
    allowed = new Set(rows.filter((r) => r.allowed).map((r) => r.moduleKey));
    allowed.delete('usuarios');
    allowed.delete('auditoria');
    if (allowed.size === 0) allowed = new Set(defaultModulesForRole(role));
  }
  allowed.delete('usuarios');
  allowed.delete('auditoria');
  allowed.add('dashboard');
  allowed.add('mapa');
  return allowed;
}

/** access.py:89-96 */
export function canAccessModule(user: AccessSubject | null | undefined, key: ModuleKey, matrix: RoleModuleAccess[]): boolean {
  if (!user) return false;
  if (key === 'usuarios' || key === 'auditoria') return isSystemAdmin(user);
  if (key === 'dashboard' || key === 'mapa') return true;
  return modulesForUser(user, matrix).has(key);
}

export const MODULE_HOME_PRIORITY: ModuleKey[] = [
  'dashboard', 'vuelos', 'pasajeros', 'casos_riesgo', 'escritorio', 'estandar',
  'secundario', 'actas', 'atenas', 'campo', 'reportes', 'estadisticas',
];

/** access.py:131-151 — primera pantalla usable. */
export function firstAllowedHome(user: AccessSubject | null | undefined, matrix: RoleModuleAccess[]): string | null {
  if (!user) return null;
  if (isSystemAdmin(user)) return '/';
  const allowed = modulesForUser(user, matrix);
  for (const key of MODULE_HOME_PRIORITY) {
    if (!allowed.has(key)) continue;
    if (key === 'dashboard') return '/';
    return MODULE_BY_KEY[key].path;
  }
  return '/';
}

/** access.py:154-196 — módulo al que pertenece una ruta (longest prefix). */
export function moduleForPath(rawPath: string): ModuleKey | null {
  const path = (rawPath.split('?')[0].split('#')[0] || '/').replace(/\/+$/, '') || '/';
  if (path === '/') return 'dashboard';
  if (path.startsWith('/login') || path.startsWith('/logout') || path.startsWith('/cuenta')) return null;
  if (path.startsWith('/actas/nueva')) return 'secundario';
  if (path.startsWith('/reportes/estadisticas')) return 'estadisticas';
  if (path.startsWith('/vuelos/pasajeros')) return 'pasajeros';
  const prefixes: [string, ModuleKey][] = [
    ['/vuelos', 'vuelos'], ['/riesgo', 'casos_riesgo'], ['/escritorio', 'escritorio'], ['/estandar', 'estandar'],
    ['/actas', 'actas'], ['/atenas', 'atenas'], ['/campo', 'campo'], ['/reportes', 'reportes'],
    ['/usuarios', 'usuarios'], ['/auditoria', 'auditoria'],
  ];
  for (const [p, key] of prefixes) if (path === p || path.startsWith(p + '/')) return key;
  return null;
}

/** Celdas bloqueadas de la matriz (usuarios/views.py:132-144, + DEV-12 auditoria). */
export function isLockedCell(role: RoleCode, key: ModuleKey): { locked: boolean; forced?: boolean } {
  if (role === ADMIN_ROLE) return { locked: true, forced: true };
  if (key === 'usuarios' || key === 'auditoria') return { locked: true, forced: false };
  if (key === 'dashboard') return { locked: true, forced: true };
  return { locked: false };
}
