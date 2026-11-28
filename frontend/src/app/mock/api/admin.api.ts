// Usuarios, matriz de accesos y bitácora de auditoría (usuarios/views.py, auditoria/views.py).
import { AccessMatrix, ModuleKey, RoleCode, UserAdminEvent, UserRecord, UserStats } from '../../domain/models/access.model';
import { AuditAction, AuditEvent, AuditListResponse } from '../../domain/models/platform.model';
import { ADMIN_ROLE, MODULE_CATALOG, ROLE_DEFINITIONS, defaultModulesForRole, isLockedCell, roleLabel } from '../../domain/rules/access.rules';
import { adminPasswordErrors, USERNAME_RE } from '../../domain/rules/password.rules';
import { fmtDateTime, limaDate } from '../../shared/utils/dates';
import { fold } from '../../shared/utils/text';
import { MockData } from '../db/mock-db';
import { HttpError, MockCtx, RouteDef, paginate, result } from './mock-http';
import { publicUser } from './auth.api';

const ROLE_CODES = ROLE_DEFINITIONS.map((r) => r.code);

function isActiveAdmin(u: UserRecord): boolean {
  return u.isActive && (u.role === ADMIN_ROLE || u.isSuperuser);
}

function adminsLeft(data: MockData, excludeId?: number): number {
  return data.users.filter((u) => isActiveAdmin(u) && u.id !== excludeId).length;
}

function userEvent(ctx: MockCtx, action: UserAdminEvent['action'], actionLabel: string, detail: string, target: string): void {
  ctx.data.adminEvents.unshift({
    id: ctx.db.nextId('adminEvents'),
    action,
    actionLabel,
    detail,
    actor: ctx.requireUser().username,
    target,
    createdAt: new Date().toISOString(),
  });
  ctx.db.touch('adminEvents');
}

function stats(data: MockData): UserStats {
  return {
    total: data.users.length,
    active: data.users.filter((u) => u.isActive).length,
    inactive: data.users.filter((u) => !u.isActive).length,
    admins: data.users.filter((u) => isActiveAdmin(u)).length,
    byRole: ROLE_CODES.map((code) => ({ role: code, label: roleLabel(code), n: data.users.filter((u) => u.role === code).length })),
  };
}

function bodyFail(message: string, status = 400): never {
  throw new HttpError(status, message);
}

function applyUserFields(target: UserRecord, b: Record<string, unknown>): void {
  if (b['role'] !== undefined) {
    if (!ROLE_CODES.includes(b['role'] as RoleCode)) bodyFail('Perfil institucional inválido.');
    target.role = b['role'] as RoleCode;
    target.roleLabel = roleLabel(target.role);
    target.positionTitle = (b['positionTitle'] as string) || ROLE_DEFINITIONS.find((r) => r.code === target.role)!.defaultTitle;
  } else if (b['positionTitle'] !== undefined) {
    target.positionTitle = (b['positionTitle'] as string) || target.positionTitle;
  }
  for (const [key, field] of [['firstName', 'firstName'], ['lastName', 'lastName'], ['email', 'email'], ['cip', 'cip'], ['phone', 'phone'], ['office', 'office'], ['notes', 'notes']] as const) {
    if (b[key] !== undefined) (target as unknown as Record<string, unknown>)[field] = String(b[key] ?? '').trim();
  }
  target.fullName = `${target.firstName} ${target.lastName}`.trim();
  target.updatedAt = new Date().toISOString();
}

function listUsers(ctx: MockCtx) {
  const q = fold(ctx.q('q'));
  const role = ctx.q('role');
  const status = ctx.q('status');
  let rows = ctx.data.users.filter((u) => {
    if (q && !fold(`${u.username} ${u.firstName} ${u.lastName} ${u.email} ${u.cip}`).includes(q)) return false;
    if (role && u.role !== role) return false;
    if (status === 'active' && !u.isActive) return false;
    if (status === 'inactive' && u.isActive) return false;
    return true;
  });
  rows = rows.sort((a, b) => a.username.localeCompare(b.username)).slice(0, 300);
  return { users: rows.map(publicUser), stats: stats(ctx.data), events: ctx.data.adminEvents.slice(0, 40) };
}

function createUser(ctx: MockCtx) {
  const b = ctx.body<Record<string, unknown>>();
  const username = String(b['username'] ?? '').trim();
  if (!USERNAME_RE.test(username)) bodyFail('Usuario inválido. Use 3-40 caracteres (letras, números, . _ -).');
  if (ctx.data.users.some((u) => u.username.toLowerCase() === username.toLowerCase())) bodyFail('Ya existe un usuario con ese nombre.');
  const role = b['role'] as RoleCode;
  if (!ROLE_CODES.includes(role)) bodyFail('Perfil institucional inválido.');
  if (!String(b['firstName'] ?? '').trim() || !String(b['lastName'] ?? '').trim()) bodyFail('Ingrese los nombres y apellidos.');
  const password = String(b['password'] ?? '');
  const errors = adminPasswordErrors(password, { username, firstName: String(b['firstName']), lastName: String(b['lastName']) });
  if (errors.length) bodyFail(errors.join(' '));
  const now = new Date().toISOString();
  const user: UserRecord = {
    id: ctx.db.nextId('users'), username, firstName: '', lastName: '', fullName: '', email: '', isActive: true, isSuperuser: false,
    lastLogin: null, dateJoined: now, role, roleLabel: roleLabel(role), cip: '', positionTitle: '', phone: '', office: '', notes: '',
    mustChangePassword: b['mustChangePassword'] !== false, updatedAt: now, password,
  };
  applyUserFields(user, b);
  ctx.data.users.push(user);
  ctx.db.touch('users');
  userEvent(ctx, 'ALTA', 'Alta', `Se dio de alta el usuario ${username} con perfil ${roleLabel(role)}.`, username);
  return result({ ok: true, user: publicUser(user) }, 201);
}

function updateUser(ctx: MockCtx) {
  const me = ctx.requireUser();
  const target = ctx.data.users.find((u) => u.id === +ctx.req.params['id']);
  if (!target) throw new HttpError(404, 'No se encontró el usuario solicitado.');
  const b = ctx.body<Record<string, unknown>>();
  const oldRole = target.role;
  if (b['role'] !== undefined && b['role'] !== oldRole && !ROLE_CODES.includes(b['role'] as RoleCode)) bodyFail('Perfil institucional inválido.');
  if (target.id === me.id && oldRole === ADMIN_ROLE && b['role'] !== undefined && b['role'] !== ADMIN_ROLE) bodyFail('No puede quitarse el perfil Administrador a sí mismo.');
  const newRole = (b['role'] as RoleCode | undefined) ?? oldRole;
  if (isActiveAdmin(target) && newRole !== ADMIN_ROLE && adminsLeft(ctx.data, target.id) < 1) bodyFail('Debe permanecer al menos un Administrador activo.');
  applyUserFields(target, b);
  ctx.db.touch('users');
  if (oldRole !== target.role) {
    userEvent(ctx, 'PERFIL', 'Perfil', `Perfil de ${target.username}: ${roleLabel(oldRole)} → ${roleLabel(target.role)}.`, target.username);
  } else {
    userEvent(ctx, 'EDICION', 'Edición', `Se actualizó el usuario ${target.username}.`, target.username);
  }
  return { ok: true, user: publicUser(target) };
}

function toggleUser(ctx: MockCtx) {
  const me = ctx.requireUser();
  const target = ctx.data.users.find((u) => u.id === +ctx.req.params['id']);
  if (!target) throw new HttpError(404, 'No se encontró el usuario solicitado.');
  const body = ctx.body<{ action?: string; isActive?: boolean }>();
  if (body.action && body.action !== 'toggle_active') bodyFail('Acción no válida.');
  const next = body.isActive ?? !target.isActive;
  if (!next && target.id === me.id) bodyFail('No puede desactivarse a sí mismo.');
  if (!next && isActiveAdmin(target) && adminsLeft(ctx.data, target.id) < 1) bodyFail('Debe permanecer al menos un Administrador activo.');
  target.isActive = next;
  target.updatedAt = new Date().toISOString();
  ctx.db.touch('users');
  userEvent(ctx, 'ESTADO', 'Estado', `Usuario ${target.username} ${next ? 'activado' : 'desactivado'}.`, target.username);
  return { ok: true, user: publicUser(target) };
}

function resetPassword(ctx: MockCtx) {
  const target = ctx.data.users.find((u) => u.id === +ctx.req.params['id']);
  if (!target) throw new HttpError(404, 'No se encontró el usuario solicitado.');
  const b = ctx.body<{ password1?: string; password2?: string; mustChangePassword?: boolean }>();
  if ((b.password1 ?? '') !== (b.password2 ?? '')) bodyFail('La confirmación no coincide.');
  const errors = adminPasswordErrors(b.password1 ?? '', { username: target.username, firstName: target.firstName, lastName: target.lastName, email: target.email });
  if (errors.length) bodyFail(errors.join(' '));
  target.password = b.password1 ?? '';
  target.mustChangePassword = b.mustChangePassword !== false;
  target.updatedAt = new Date().toISOString();
  ctx.db.touch('users');
  userEvent(ctx, 'PASSWORD', 'Contraseña', `Contraseña restablecida para ${target.username}.`, target.username);
  return { ok: true, message: 'Contraseña restablecida.' };
}

function deleteUser(ctx: MockCtx) {
  const me = ctx.requireUser();
  const target = ctx.data.users.find((u) => u.id === +ctx.req.params['id']);
  if (!target) throw new HttpError(404, 'No se encontró el usuario solicitado.');
  if (target.id === me.id) bodyFail('No puede eliminar su propia cuenta.');
  if (isActiveAdmin(target) && adminsLeft(ctx.data, target.id) < 1) bodyFail('Debe permanecer al menos un Administrador activo.');
  target.isActive = false;
  ctx.db.touch('users');
  userEvent(ctx, 'ESTADO', 'Estado', `Usuario ${target.username} desactivado (baja lógica).`, target.username);
  return { ok: true };
}

function matrixOf(ctx: MockCtx): AccessMatrix {
  const rows = ctx.data.roleAccess;
  const cell = (role: RoleCode, key: ModuleKey) => {
    const row = rows.find((r) => r.role === role && r.moduleKey === key);
    const lock = isLockedCell(role, key);
    const allowed = role === ADMIN_ROLE ? true : key === 'dashboard' ? true : key === 'usuarios' || key === 'auditoria' ? false : row ? row.allowed : defaultModulesForRole(role).includes(key);
    return { key, label: MODULE_CATALOG.find((m) => m.key === key)!.label, section: MODULE_CATALOG.find((m) => m.key === key)!.section, allowed, locked: lock.locked };
  };
  return {
    modules: MODULE_CATALOG.map((m) => ({ key: m.key, label: m.label, section: m.section })),
    roles: ROLE_DEFINITIONS.map((r) => ({
      code: r.code,
      label: r.label,
      description: r.description,
      userCount: ctx.data.users.filter((u) => u.role === r.code).length,
      modules: MODULE_CATALOG.map((m) => cell(r.code, m.key)),
    })),
  };
}

function saveMatrix(ctx: MockCtx) {
  const u = ctx.requireUser();
  const body = ctx.body<{ matrix?: Record<string, Record<string, boolean>> }>();
  if (!body.matrix) bodyFail('No se enviaron accesos para guardar.');
  let changed = 0;
  for (const [role, mods] of Object.entries(body.matrix)) {
    if (!ROLE_CODES.includes(role as RoleCode) || role === ADMIN_ROLE) bodyFail(`Perfil inválido: ${role}`);
    let roleChanges = 0;
    for (const key of MODULE_CATALOG.map((m) => m.key)) {
      if (isLockedCell(role as RoleCode, key).locked) continue;
      const allowed = !!mods[key];
      const row = ctx.data.roleAccess.find((r) => r.role === role && r.moduleKey === key);
      if (row) {
        if (row.allowed !== allowed) {
          row.allowed = allowed;
          row.updatedAt = new Date().toISOString();
          roleChanges++;
        }
      } else {
        ctx.data.roleAccess.push({ role: role as RoleCode, moduleKey: key, allowed, updatedAt: new Date().toISOString() });
        roleChanges++;
      }
    }
    if (roleChanges) {
      changed += roleChanges;
      userEvent(ctx, 'ACCESOS', 'Accesos', `Accesos actualizados para perfil ${roleLabel(role)}.`, role);
    }
  }
  ctx.db.touch('roleAccess');
  ctx.audit({ action: 'EDICION', module: 'usuarios', summary: `Guardó la matriz de accesos (${changed} cambio(s)).`, actor: u });
  return {
    ok: true,
    message: changed ? `Accesos guardados (${changed} cambio(s)).` : 'Accesos guardados. La matriz ya estaba actualizada.',
  };
}

function auditRows(ctx: MockCtx): AuditEvent[] {
  const q = fold(ctx.q('q'));
  const usuario = fold(ctx.q('usuario'));
  const action = ctx.q('action');
  const module = ctx.q('module');
  const desde = ctx.q('desde');
  const hasta = ctx.q('hasta');
  return ctx.data.audit
    .filter((e) => {
      if (q && !fold(`${e.summary} ${e.targetLabel} ${e.queryText} ${e.path} ${e.ipAddress}`).includes(q)) return false;
      if (usuario && !fold(e.actorUsername).includes(usuario)) return false;
      if (action && e.action !== action) return false;
      if (module && e.module !== module) return false;
      const localDay = limaDate(new Date(e.createdAt));
      if (desde && localDay < desde) return false;
      if (hasta && localDay > hasta) return false;
      return true;
    })
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

function auditList(ctx: MockCtx): AuditListResponse {
  const rows = auditRows(ctx);
  const today = limaDate();
  const todayRows = ctx.data.audit.filter((e) => limaDate(new Date(e.createdAt)) === today);
  const p = paginate(rows, ctx.int('page', 1), 40);
  return {
    items: p.items,
    total: p.total,
    page: p.page,
    pages: p.pages,
    pageSize: 40,
    counters: {
      filtered: rows.length,
      today: todayRows.length,
      failedToday: todayRows.filter((e) => e.action === 'LOGIN_FALLIDO').length,
      deniedToday: todayRows.filter((e) => e.action === 'ACCESO_DENEGADO').length,
    },
  };
}

function auditExport(ctx: MockCtx) {
  const rows = auditRows(ctx).slice(0, 5000);
  ctx.audit({ action: 'DESCARGA' as AuditAction, module: 'auditoria', summary: `Exportó la bitácora (${rows.length} filas)` });
  return {
    rows: rows.map((e) => ({
      fecha: fmtDateTime(e.createdAt),
      usuario: e.actorUsername,
      perfil: e.actorRole ? roleLabel(e.actorRole) : '',
      accion: e.action,
      modulo: e.module,
      resumen: e.summary,
      registro: e.targetLabel,
      criterio: e.queryText,
      ip: e.ipAddress,
      ruta: e.path,
      estado: e.statusCode ?? '',
    })),
  };
}

export const ADMIN_ROUTES: RouteDef[] = [
  { method: 'GET', pattern: '/api/usuarios', access: 'admin', handler: listUsers },
  { method: 'POST', pattern: '/api/usuarios', access: 'admin', handler: createUser },
  { method: 'PUT', pattern: '/api/usuarios/matriz', access: 'admin', handler: saveMatrix },
  { method: 'PUT', pattern: '/api/usuarios/:id', access: 'admin', handler: updateUser },
  { method: 'PATCH', pattern: '/api/usuarios/:id', access: 'admin', handler: toggleUser },
  { method: 'DELETE', pattern: '/api/usuarios/:id', access: 'admin', handler: deleteUser },
  { method: 'POST', pattern: '/api/usuarios/:id/password', access: 'admin', handler: resetPassword },
  { method: 'GET', pattern: '/api/usuarios/matriz', access: 'admin', handler: matrixOf },
  { method: 'GET', pattern: '/api/auditoria', access: 'auditoria', handler: auditList },
  { method: 'GET', pattern: '/api/auditoria/export', access: 'auditoria', handler: auditExport },
];

