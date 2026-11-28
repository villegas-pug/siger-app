// Interceptor que resuelve /api/** contra el backend simulado. Retirarlo es lo único necesario al conectar Spring Boot.
import { HttpErrorResponse, HttpEvent, HttpInterceptorFn, HttpRequest, HttpResponse } from '@angular/common/http';
import { inject } from '@angular/core';
import { Observable, from } from 'rxjs';
import { canAccessModule, isSystemAdmin } from '../../domain/rules/access.rules';
import { ModuleKey } from '../../domain/models/access.model';
import { MockDb } from '../db/mock-db';
import { HttpError, MockCtx, MockRequest, RouteDef, compilePattern, isResult } from './mock-http';
import { ROUTES } from './routes';

export const MOCK_FAULTS_KEY = 'siger-mock-faults';
export const MOCK_LATENCY_KEY = 'siger-mock-latency';

const compiled = ROUTES.map((r) => ({ ...r, ...compilePattern(r.pattern) }));

function readLs(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function latency(): number {
  const v = readLs(MOCK_LATENCY_KEY);
  if (v !== null && v !== '' && !Number.isNaN(+v)) return +v;
  return 250 + Math.floor(Math.random() * 350);
}

function faultFor(method: string, path: string): boolean {
  try {
    const list = JSON.parse(readLs(MOCK_FAULTS_KEY) || '[]') as string[];
    return Array.isArray(list) && list.some((p) => p && (`${method} ${path}`.includes(p) || path.includes(p)));
  } catch {
    return false;
  }
}

/** Un servidor real entrega copias: evita que la pantalla reciba (y compare por referencia) objetos vivos de la base simulada. */
function detach<T>(body: T): T {
  if (body === null || typeof body !== 'object' || body instanceof Blob) return body;
  try {
    return structuredClone(body);
  } catch {
    return body;
  }
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

function errorResponse(req: HttpRequest<unknown>, status: number, body: unknown): HttpErrorResponse {
  return new HttpErrorResponse({ status, statusText: String(status), url: req.url, error: body });
}

async function handle(req: HttpRequest<unknown>, db: MockDb): Promise<HttpEvent<unknown>> {
  const url = new URL(req.urlWithParams, location.origin);
  const path = url.pathname;
  const method = req.method.toUpperCase();
  await sleep(latency());

  if (faultFor(method, path)) {
    throw errorResponse(req, 500, { ok: false, error: 'Falla simulada del servicio (inyección de fallos).' });
  }

  let match: (typeof compiled)[number] | undefined;
  let params: Record<string, string> = {};
  for (const r of compiled) {
    if (r.method !== method) continue;
    const m = path.match(r.re);
    if (m) {
      match = r;
      params = Object.fromEntries(r.keys.map((k, i) => [k, decodeURIComponent(m[i + 1])]));
      break;
    }
  }
  if (!match) throw errorResponse(req, 404, { ok: false, error: 'No se encontró el servicio de datos.' });

  const token = (req.headers.get('Authorization') || '').replace(/^Bearer\s+/i, '') || null;
  const session = token ? db.data.sessions.find((s) => s.token === token) : undefined;
  const user = session ? db.data.users.find((u) => u.id === session.userId && u.isActive) ?? null : null;
  const mreq: MockRequest = { method, path, params, query: url.searchParams, body: req.body };
  const ctx = new MockCtx(mreq, db, user, token);

  const route = match as RouteDef;
  if (route.access !== 'public') {
    if (!user) throw errorResponse(req, 401, { ok: false, error: 'La sesión expiró. Vuelva a ingresar.' });
    if (user.mustChangePassword && !route.allowPendingPassword) {
      throw errorResponse(req, 403, { ok: false, error: 'Debe actualizar su contraseña para continuar.' });
    }
    const allowed = checkAccess(route, ctx);
    if (!allowed) {
      const mod = Array.isArray(route.access) ? route.access[0] : route.access;
      ctx.audit({ action: 'ACCESO_DENEGADO', module: String(mod), summary: 'Intento de acceso a un módulo no autorizado', statusCode: 403 });
      throw errorResponse(req, 403, { ok: false, error: route.access === 'admin' ? 'Solo el Administrador puede gestionar usuarios.' : 'Acceso denegado: su perfil no tiene permiso para este módulo.' });
    }
  }

  try {
    const out = await route.handler(ctx);
    // Toda escritura se confirma en IndexedDB antes de responder (una recarga inmediata no pierde datos).
    if (method !== 'GET') await db.flushPending();
    const res = isResult(out) ? out : { status: 200, body: out };
    if ((res.status ?? 200) >= 400) throw errorResponse(req, res.status!, res.body);
    return new HttpResponse({ status: res.status ?? 200, body: detach(res.body), url: req.url });
  } catch (e) {
    if (e instanceof HttpErrorResponse) throw e;
    if (e instanceof HttpError) throw errorResponse(req, e.status, { ok: false, error: e.message, ...e.extra });
    console.error('[mock-backend]', method, path, e);
    throw errorResponse(req, 500, { ok: false, error: 'No se pudo completar la consulta.' });
  }
}

function checkAccess(route: RouteDef, ctx: MockCtx): boolean {
  const user = ctx.user!;
  if (route.access === 'auth') return true;
  if (route.access === 'admin') return isSystemAdmin(user);
  const keys: ModuleKey[] = Array.isArray(route.access) ? route.access : [route.access as ModuleKey];
  return keys.some((k) => canAccessModule(user, k, ctx.data.roleAccess));
}

export const mockBackendInterceptor: HttpInterceptorFn = (req, next) => {
  if (!req.url.startsWith('/api/')) return next(req);
  const db = inject(MockDb);
  return from(handle(req, db)) as Observable<HttpEvent<unknown>>;
};
