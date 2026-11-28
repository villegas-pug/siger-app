// Usuarios, roles, módulos y matriz de accesos (apps/usuarios).

export type RoleCode =
  | 'ADMINISTRADOR'
  | 'INSPECTOR_API'
  | 'COORDINADOR_SALA_API'
  | 'INSPECTOR_AIJCH'
  | 'GRUPO_ATENAS'
  | 'EQUIPO_CAMPO'
  | 'ANALISTA_SCM'
  | 'DIRECTIVO';

export type ModuleKey =
  | 'dashboard'
  | 'vuelos'
  | 'pasajeros'
  | 'mapa'
  | 'casos_riesgo'
  | 'escritorio'
  | 'estandar'
  | 'secundario'
  | 'actas'
  | 'atenas'
  | 'campo'
  | 'reportes'
  | 'estadisticas'
  | 'usuarios'
  | 'auditoria';

export type ModuleSection = 'Inicio' | 'Centro de riesgo' | 'Operaciones' | 'Análisis' | 'Administración';

export interface ModuleDef {
  key: ModuleKey;
  label: string;
  section: ModuleSection;
  hint?: string;
  icon: string;
  path: string;
  queryParams?: Record<string, string>;
  fragment?: string;
  adminOnly?: boolean;
}

export interface RoleDef {
  code: RoleCode;
  label: string;
  description: string;
  defaultTitle: string;
  modules: ModuleKey[];
}

export interface User {
  id: number;
  username: string;
  firstName: string;
  lastName: string;
  fullName: string;
  email: string;
  isActive: boolean;
  isSuperuser: boolean;
  lastLogin: string | null;
  dateJoined: string;
  role: RoleCode;
  roleLabel: string;
  cip: string;
  positionTitle: string;
  phone: string;
  office: string;
  notes: string;
  mustChangePassword: boolean;
  updatedAt: string;
}

/** Usuario interno del mock (incluye la contraseña de prototipo). */
export interface UserRecord extends User {
  password: string;
}

/** Datos de sesión que entrega `/api/auth/me`. */
export interface SessionInfo {
  user: User;
  modules: ModuleKey[];
  isAdmin: boolean;
  canCorrectIssued: boolean;
  canDeleteDrafts: boolean;
  home: string;
}

export interface UserStats {
  total: number;
  active: number;
  inactive: number;
  admins: number;
  byRole: { role: RoleCode; label: string; n: number }[];
}

export type UserAdminAction = 'ALTA' | 'EDICION' | 'PASSWORD' | 'ESTADO' | 'PERFIL' | 'ACCESOS';

export interface UserAdminEvent {
  id: number;
  action: UserAdminAction;
  actionLabel: string;
  detail: string;
  actor: string;
  target: string;
  createdAt: string;
}

export interface RoleModuleAccess {
  role: RoleCode;
  moduleKey: ModuleKey;
  allowed: boolean;
  updatedAt: string;
}

export interface AccessMatrixCell {
  key: ModuleKey;
  label: string;
  section: ModuleSection;
  allowed: boolean;
  locked: boolean;
}

export interface AccessMatrix {
  modules: { key: ModuleKey; label: string; section: ModuleSection }[];
  roles: { code: RoleCode; label: string; description: string; userCount: number; modules: AccessMatrixCell[] }[];
}

export interface UserListResponse {
  users: User[];
  stats: UserStats;
  events: UserAdminEvent[];
}

export interface UserPayload {
  username?: string;
  role: RoleCode;
  firstName: string;
  lastName: string;
  email: string;
  cip: string;
  phone: string;
  office: string;
  positionTitle: string;
  notes: string;
  password?: string;
  mustChangePassword?: boolean;
  isActive?: boolean;
}
