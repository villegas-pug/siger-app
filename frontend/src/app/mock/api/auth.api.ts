// Autenticación, sesión, cambio de contraseña y auditoría de navegación (core/views.py, auditoria/services.py).
import { SessionInfo, User, UserRecord } from '../../domain/models/access.model';
import { canCorrectIssuedActas, canDeleteDrafts, firstAllowedHome, isSystemAdmin, modulesForUser, roleLabel } from '../../domain/rules/access.rules';
import { newPasswordErrors } from '../../domain/rules/password.rules';
import { MockData } from '../db/mock-db';
import { HttpError, MockCtx, RouteDef, result } from './mock-http';

export function publicUser(u: UserRecord): User {
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const { password, ...rest } = u;
  return { ...rest, roleLabel: roleLabel(u.role) };
}

export function sessionInfo(u: UserRecord, data: MockData): SessionInfo {
  return {
    user: publicUser(u),
    modules: [...modulesForUser(u, data.roleAccess)],
    isAdmin: isSystemAdmin(u),
    canCorrectIssued: canCorrectIssuedActas(u),
    canDeleteDrafts: canDeleteDrafts(u),
    home: firstAllowedHome(u, data.roleAccess) ?? '/',
  };
}

const SECRET_KEYS = new Set(['password', 'password1', 'password2', 'old_password', 'oldPassword', 'new_password1', 'new_password2', 'newPassword1', 'newPassword2', 'token', 'secret', 'authorization']);

export function stripSecrets(obj: Record<string, unknown> | undefined): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(obj ?? {}).slice(0, 20)) {
    if (SECRET_KEYS.has(k)) continue;
    out[k] = String(v ?? '').slice(0, 180);
  }
  return out;
}

async function login(ctx: MockCtx) {
  const { username = '', password = '' } = ctx.body<{ username?: string; password?: string }>();
  const uname = username.trim();
  if (!uname || !password) throw new HttpError(400, 'Ingrese usuario y contraseña para continuar.');
  const user = ctx.data.users.find((u) => u.username.toLowerCase() === uname.toLowerCase());
  if (!user || !user.isActive || user.password !== password) {
    ctx.audit({ action: 'LOGIN_FALLIDO', module: 'cuenta', summary: `Intento fallido de acceso para ${uname || 'usuario vacío'}`, actor: null, actorUsername: uname, targetType: 'Usuario', targetLabel: uname });
    throw new HttpError(401, 'Usuario o contraseña incorrectos. Por favor verifique sus credenciales.');
  }
  const token = `mock.${user.id}.${crypto.randomUUID()}`;
  ctx.data.sessions.push({ token, userId: user.id, createdAt: new Date().toISOString() });
  user.lastLogin = new Date().toISOString();
  ctx.db.touch('sessions', 'users');
  await ctx.db.flush(); // la sesión debe estar en IndexedDB antes de responder (sobrevive a una recarga)
  ctx.audit({ action: 'LOGIN', module: 'cuenta', summary: `Inicio de sesión de ${user.username}`, actor: user, targetType: 'Usuario', targetLabel: user.username });
  return { ok: true, token, session: sessionInfo(user, ctx.data), message: `¡Bienvenido de nuevo, ${user.fullName || user.username}!` };
}

function logout(ctx: MockCtx) {
  const u = ctx.requireUser();
  ctx.audit({ action: 'LOGOUT', module: 'cuenta', summary: `Cerró sesión (${u.username})`, targetType: 'Usuario', targetLabel: u.username, statusCode: 302 });
  ctx.data.sessions = ctx.data.sessions.filter((s) => s.token !== ctx.token);
  ctx.db.touch('sessions');
  return { ok: true, message: 'Ha cerrado su sesión de manera segura.' };
}

function changePassword(ctx: MockCtx) {
  const u = ctx.requireUser();
  const b = ctx.body<{ oldPassword?: string; newPassword1?: string; newPassword2?: string }>();
  const fieldErrors: Record<string, string[]> = {};
  const add = (k: string, m: string) => (fieldErrors[k] = [...(fieldErrors[k] ?? []), m]);
  if (!b.oldPassword) add('oldPassword', 'Este campo es obligatorio.');
  else if (b.oldPassword !== u.password) add('oldPassword', 'La contraseña actual no es correcta.');
  const p1 = b.newPassword1 ?? '';
  const p2 = b.newPassword2 ?? '';
  if (!p1) add('newPassword1', 'Este campo es obligatorio.');
  else for (const m of newPasswordErrors(p1, { username: u.username, firstName: u.firstName, lastName: u.lastName, email: u.email })) add('newPassword1', m);
  if (!p2) add('newPassword2', 'Este campo es obligatorio.');
  else if (p1 && p1 !== p2) add('newPassword2', 'La nueva contraseña y su confirmación no coinciden.');
  if (b.oldPassword && p1 && b.oldPassword === p1) add('newPassword1', 'La nueva contraseña debe ser distinta a la contraseña actual.');
  if (Object.keys(fieldErrors).length) {
    throw new HttpError(400, 'No se pudo cambiar la contraseña. Revise los datos ingresados.', { fieldErrors });
  }
  u.password = p1;
  u.mustChangePassword = false;
  u.updatedAt = new Date().toISOString();
  ctx.db.touch('users');
  ctx.audit({ action: 'CAMBIO_PASSWORD', module: 'cuenta', summary: 'Cambió su contraseña', targetType: 'Usuario', targetLabel: u.username });
  return { ok: true, message: 'Contraseña actualizada correctamente. Su sesión activa se mantuvo por seguridad.', session: sessionInfo(u, ctx.data) };
}

/** Registro de vistas de pantalla (equivale al AuditTrailMiddleware por url_name). */
function pageView(ctx: MockCtx) {
  const b = ctx.body<{ path: string; module: string; summary: string; query?: string; targetType?: string; targetId?: string; targetLabel?: string; params?: Record<string, unknown> }>();
  const hasQuery = !!(b.query && b.query.trim());
  ctx.audit({
    action: hasQuery ? 'BUSQUEDA' : 'CONSULTA',
    module: b.module,
    summary: hasQuery ? `${b.summary} · criterio «${b.query}»` : b.summary,
    queryText: b.query ?? '',
    targetType: b.targetType,
    targetId: b.targetId,
    targetLabel: b.targetLabel,
    extra: { parametros: stripSecrets(b.params) },
  });
  return result({ ok: true }, 201);
}

function denied(ctx: MockCtx) {
  const b = ctx.body<{ path: string; module: string }>();
  ctx.audit({ action: 'ACCESO_DENEGADO', module: b.module, summary: 'Intento de acceso a un módulo no autorizado', statusCode: 302, extra: { ruta: b.path } });
  return result({ ok: true }, 201);
}

export const AUTH_ROUTES: RouteDef[] = [
  { method: 'POST', pattern: '/api/auth/login', access: 'public', handler: login },
  { method: 'GET', pattern: '/api/auth/me', access: 'auth', allowPendingPassword: true, handler: (ctx) => sessionInfo(ctx.requireUser(), ctx.data) },
  { method: 'POST', pattern: '/api/auth/logout', access: 'auth', allowPendingPassword: true, handler: logout },
  { method: 'POST', pattern: '/api/auth/change-password', access: 'auth', allowPendingPassword: true, handler: changePassword },
  { method: 'POST', pattern: '/api/audit/page-view', access: 'auth', allowPendingPassword: true, handler: pageView },
  { method: 'POST', pattern: '/api/audit/denied', access: 'auth', allowPendingPassword: true, handler: denied },
];
