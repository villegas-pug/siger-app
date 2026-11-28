// Tipos e utilidades del enrutador del backend simulado (contrato REST que luego implementará Spring Boot).
import { ModuleKey, UserRecord } from '../../domain/models/access.model';
import { AuditAction, AuditEvent } from '../../domain/models/platform.model';
import { roleLabel } from '../../domain/rules/access.rules';
import { limaDate, limaParts } from '../../shared/utils/dates';
import { MockData, MockDb } from '../db/mock-db';

export interface MockRequest {
  method: string;
  path: string;
  params: Record<string, string>;
  query: URLSearchParams;
  body: unknown;
}

export type RouteAccess = 'public' | 'auth' | 'admin' | ModuleKey | ModuleKey[];

export interface AuditInput {
  action: AuditAction;
  module: string;
  summary: string;
  targetType?: string;
  targetId?: string;
  targetLabel?: string;
  queryText?: string;
  statusCode?: number;
  extra?: Record<string, unknown>;
  actor?: UserRecord | null;
  actorUsername?: string;
}

export class MockCtx {
  constructor(
    public readonly req: MockRequest,
    public readonly db: MockDb,
    public readonly user: UserRecord | null,
    public readonly token: string | null,
  ) {}

  get data(): MockData {
    return this.db.data;
  }

  get now(): Date {
    return new Date();
  }

  get today(): string {
    return limaDate();
  }

  q(name: string): string {
    return (this.req.query.get(name) ?? '').trim();
  }

  int(name: string, fallback: number): number {
    const v = parseInt(this.req.query.get(name) ?? '', 10);
    return Number.isFinite(v) && v > 0 ? v : fallback;
  }

  body<T>(): T {
    return (this.req.body ?? {}) as T;
  }

  requireUser(): UserRecord {
    if (!this.user) throw new HttpError(401, 'La sesión expiró. Vuelva a ingresar.');
    return this.user;
  }

  /** Nombre visible del operador: "Nombre Apellido · usuario". */
  operatorLabel(): string {
    const u = this.requireUser();
    return `${u.fullName || u.username} · ${u.username}`;
  }

  audit(input: AuditInput): void {
    const actor = input.actor === undefined ? this.user : input.actor;
    const p = limaParts(new Date());
    const cuando = `${p.y}-${String(p.m).padStart(2, '0')}-${String(p.d).padStart(2, '0')} ${String(p.hh).padStart(2, '0')}:${String(p.mm).padStart(2, '0')}:${String(p.ss).padStart(2, '0')}`;
    const event: AuditEvent = {
      id: this.db.nextId('audit'),
      createdAt: new Date().toISOString(),
      actorUsername: input.actorUsername ?? actor?.username ?? '',
      actorName: actor?.fullName ?? '',
      actorRole: actor?.role ?? '',
      action: input.action,
      module: input.module,
      method: this.req.method,
      path: this.req.path,
      statusCode: input.statusCode ?? 200,
      ipAddress: '10.20.0.15',
      targetType: input.targetType ?? '',
      targetId: input.targetId ?? '',
      targetLabel: input.targetLabel ?? '',
      summary: input.summary,
      queryText: input.queryText ?? '',
      extra: { perfil: actor ? roleLabel(actor.role) : '', cuando, ...(input.extra ?? {}) },
    };
    this.data.audit.push(event);
    this.db.touch('audit');
  }
}

export class HttpError extends Error {
  constructor(public readonly status: number, message: string, public readonly extra: Record<string, unknown> = {}) {
    super(message);
  }
}

export interface MockResult {
  status?: number;
  body: unknown;
  headers?: Record<string, string>;
}

export type Handler = (ctx: MockCtx) => MockResult | unknown | Promise<MockResult | unknown>;

export interface RouteDef {
  method: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  pattern: string;
  access: RouteAccess;
  handler: Handler;
  /** Rutas que el usuario con cambio de contraseña pendiente puede usar. */
  allowPendingPassword?: boolean;
}

export function result(body: unknown, status = 200): MockResult {
  return { status, body };
}

export function isResult(v: unknown): v is MockResult {
  return !!v && typeof v === 'object' && 'body' in (v as object) && Object.keys(v as object).every((k) => ['status', 'body', 'headers'].includes(k));
}

/** Paginación estándar (core/pagination.py: página inválida → 1). */
export function paginate<T>(items: T[], pageRaw: number, pageSize: number): { items: T[]; total: number; page: number; pages: number; pageSize: number } {
  const total = items.length;
  const pages = Math.max(1, Math.ceil(total / pageSize));
  const page = pageRaw >= 1 && pageRaw <= pages ? pageRaw : 1;
  return { items: items.slice((page - 1) * pageSize, page * pageSize), total, page, pages, pageSize };
}

export function compilePattern(pattern: string): { re: RegExp; keys: string[] } {
  const keys: string[] = [];
  const re = new RegExp(
    '^' +
      pattern.replace(/\/:([a-zA-Z]+)/g, (_m, k) => {
        keys.push(k);
        return '/([^/]+)';
      }) +
      '/?$',
  );
  return { re, keys };
}
