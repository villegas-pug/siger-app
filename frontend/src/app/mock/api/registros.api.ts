// Grupo Atenas y Equipo de Campo: listado con filtros y KPIs, alta, edición, detalle y anulación (atenas/views.py, campo/views.py).
import { AtenasRegistro, CampoOcurrencia, RegistroListResponse } from '../../domain/models/operaciones.model';
import { ATENAS_DEFAULTS, FieldErrors, normalizeAtenas, normalizeCampo, validateAtenas, validateCampo } from '../../domain/rules/registros.rules';
import { fold } from '../../shared/utils/text';
import { HttpError, MockCtx, RouteDef, paginate, result } from './mock-http';

const PAGE = 40;

/** Campos mínimos que comparten los registros. */
interface RegistroBase {
  id: number;
  codigo: string;
  item: number;
  estado: string;
  fecha: string;
  created_by: string;
  updated_by: string;
  created_at: string;
  updated_at: string;
}

interface CrudSpec<T extends RegistroBase> {
  basePath: string;
  module: 'atenas' | 'campo';
  prefix: 'ATN' | 'CMP';
  label: 'Atención' | 'Ocurrencia';
  rows: (ctx: MockCtx) => T[];
  touch: 'atenas' | 'campo';
  filter: (ctx: MockCtx, rows: T[]) => T[];
  kpis: (rows: T[], today: string) => { key: string; label: string; value: number }[];
  normalize: (p: Record<string, unknown>) => Record<string, unknown>;
  validate: (p: Record<string, unknown>) => FieldErrors;
  defaults: (ctx: MockCtx) => Record<string, unknown>;
  createdMessage: (codigo: string) => string;
  updatedMessage: (codigo: string) => string;
  annulledMessage: (codigo: string) => string;
  pick: (ctx: MockCtx, body: Record<string, unknown>) => Record<string, unknown>;
}

function fail(errors: FieldErrors): never {
  throw new HttpError(400, 'Revise los campos marcados. Hay errores en el formulario.', { fieldErrors: errors });
}

function nextCode<T extends RegistroBase>(prefix: string, rows: T[], year: number): { item: number; codigo: string } {
  const maxItem = rows.filter((r) => r.codigo.startsWith(`${prefix}-${year}-`)).reduce((m, r) => Math.max(m, r.item), 0);
  const item = maxItem + 1;
  return { item, codigo: `${prefix}-${year}-${String(item).padStart(4, '0')}` };
}

function inRange(fecha: string, desde: string, hasta: string): boolean {
  return (!desde || fecha >= desde) && (!hasta || fecha <= hasta);
}

function crudRoutes<T extends RegistroBase>(spec: CrudSpec<T>): RouteDef[] {
  const base = spec.basePath;
  const access = spec.module;
  return [
    {
      method: 'GET',
      pattern: base,
      access,
      handler: (ctx) => {
        const all = spec.rows(ctx);
        const filtered = spec.filter(ctx, all);
        const sorted = [...filtered].sort((a, b) => b.fecha.localeCompare(a.fecha) || b.item - a.item);
        if (ctx.q('all') === '1') {
          // Exportación: todas las filas filtradas (máximo 8000, como el Excel de la v1).
          const items = sorted.slice(0, 8000);
          return { items, total: items.length, page: 1, pages: 1, pageSize: items.length, kpis: spec.kpis(all, ctx.today) } as RegistroListResponse<T>;
        }
        const p = paginate(sorted, ctx.int('page', 1), PAGE);
        const out: RegistroListResponse<T> = { items: p.items, total: p.total, page: p.page, pages: p.pages, pageSize: PAGE, kpis: spec.kpis(all, ctx.today) };
        return out;
      },
    },
    {
      method: 'GET',
      pattern: `${base}/:id`,
      access,
      handler: (ctx) => {
        const r = spec.rows(ctx).find((x) => x.id === +ctx.req.params['id']);
        if (!r) throw new HttpError(404, 'No se encontró el registro solicitado.');
        return r;
      },
    },
    {
      method: 'POST',
      pattern: base,
      access,
      handler: (ctx) => {
        const u = ctx.requireUser();
        const merged = { ...spec.defaults(ctx), ...spec.pick(ctx, ctx.body<Record<string, unknown>>()) };
        const normalized = spec.normalize(merged);
        const errors = spec.validate(normalized);
        if (Object.keys(errors).length) fail(errors);
        const all = spec.rows(ctx);
        const year = +String(normalized['fecha']).slice(0, 4) || ctx.now.getUTCFullYear();
        const code = nextCode(spec.prefix, all, year);
        const now = new Date().toISOString();
        const reg = {
          ...normalized,
          id: ctx.db.nextId(`${spec.module}Records`),
          codigo: code.codigo,
          item: code.item,
          created_by: u.username,
          updated_by: u.username,
          created_at: now,
          updated_at: now,
        } as unknown as T;
        all.push(reg);
        ctx.db.touch(spec.touch);
        const msg = spec.createdMessage(code.codigo);
        ctx.audit({ action: 'ALTA', module: spec.module, summary: msg, targetType: spec.label, targetId: String(reg.id), targetLabel: code.codigo });
        return result({ ok: true, message: msg, item: reg }, 201);
      },
    },
    {
      method: 'PUT',
      pattern: `${base}/:id`,
      access,
      handler: (ctx) => {
        const u = ctx.requireUser();
        const all = spec.rows(ctx);
        const idx = all.findIndex((x) => x.id === +ctx.req.params['id']);
        if (idx < 0) throw new HttpError(404, 'No se encontró el registro solicitado.');
        const current = all[idx];
        const normalized = spec.normalize({ ...current, ...spec.pick(ctx, ctx.body<Record<string, unknown>>()) });
        const errors = spec.validate(normalized);
        if (Object.keys(errors).length) fail(errors);
        const updated = {
          ...normalized,
          id: current.id,
          codigo: current.codigo,
          item: current.item,
          created_by: current.created_by,
          created_at: current.created_at,
          updated_by: u.username,
          updated_at: new Date().toISOString(),
        } as unknown as T;
        all[idx] = updated;
        ctx.db.touch(spec.touch);
        const msg = spec.updatedMessage(current.codigo);
        ctx.audit({ action: 'EDICION', module: spec.module, summary: msg, targetType: spec.label, targetId: String(current.id), targetLabel: current.codigo });
        return { ok: true, message: msg, item: updated };
      },
    },
    {
      method: 'POST',
      pattern: `${base}/:id/anular`,
      access,
      handler: (ctx) => {
        const u = ctx.requireUser();
        const r = spec.rows(ctx).find((x) => x.id === +ctx.req.params['id']);
        if (!r) throw new HttpError(404, 'No se encontró el registro solicitado.');
        r.estado = 'ANULADO';
        r.updated_by = u.username;
        r.updated_at = new Date().toISOString();
        ctx.db.touch(spec.touch);
        const msg = spec.annulledMessage(r.codigo);
        ctx.audit({ action: 'ELIMINACION', module: spec.module, summary: msg, targetType: spec.label, targetId: String(r.id), targetLabel: r.codigo });
        return { ok: true, message: msg };
      },
    },
  ];
}

// ---------- Grupo Atenas ----------

const ATENAS_SEARCH: (keyof AtenasRegistro)[] = [
  'codigo', 'servidor_a_cargo', 'nombres', 'primer_apellido', 'segundo_apellido', 'numero_identidad', 'nacionalidad',
  'tipo_documento', 'pais_emite_documento', 'acciones_resultado', 'observaciones', 'comentarios',
];

const atenasSpec: CrudSpec<AtenasRegistro> = {
  basePath: '/api/atenas',
  module: 'atenas',
  prefix: 'ATN',
  label: 'Atención',
  touch: 'atenas',
  rows: (ctx) => ctx.data.atenas,
  filter: (ctx, rows) => {
    const q = fold(ctx.q('q'));
    const estado = ctx.q('estado');
    const resultado = ctx.q('resultado');
    return rows.filter((r) => {
      if (q && !ATENAS_SEARCH.some((k) => fold(String(r[k] ?? '')).includes(q))) return false;
      if (estado && r.estado !== estado) return false;
      if (resultado && r.resultado !== resultado) return false;
      return inRange(r.fecha, ctx.q('desde'), ctx.q('hasta'));
    });
  },
  kpis: (rows, today) => {
    const hoy = rows.filter((r) => r.fecha === today && r.estado !== 'ANULADO');
    return [
      { key: 'hoy', label: 'Atenciones hoy', value: hoy.length },
      { key: 'autenticos', label: 'Auténticos hoy', value: hoy.filter((r) => r.resultado === 'AUTÉNTICO').length },
      { key: 'falsos', label: 'Falsos hoy', value: hoy.filter((r) => r.resultado === 'FALSO').length },
      { key: 'detenidos', label: 'Detenidos hoy', value: hoy.filter((r) => r.detenido === 'SI').length },
      { key: 'total', label: 'Total filtrado', value: rows.filter((r) => r.estado !== 'ANULADO').length },
    ];
  },
  normalize: (p) => normalizeAtenas(p as never) as unknown as Record<string, unknown>,
  validate: (p) => validateAtenas(p as never),
  defaults: (ctx) => ({ ...ATENAS_DEFAULTS, estado: 'REGISTRADO', fecha: ctx.today, servidor_a_cargo: ctx.operatorLabel().split(' · ')[0] }),
  pick: (_ctx, body) => body,
  createdMessage: (c) => `Registro ${c} guardado correctamente.`,
  updatedMessage: (c) => `Registro ${c} actualizado.`,
  annulledMessage: (c) => `Registro ${c} anulado.`,
};

// ---------- Equipo de Campo ----------

const CAMPO_SEARCH: (keyof CampoOcurrencia)[] = ['codigo', 'nombre_completo', 'documento', 'nacionalidad', 'ubicacion', 'detalle_ocurrencia', 'personal_campo', 'numero_informe'];

const campoSpec: CrudSpec<CampoOcurrencia> = {
  basePath: '/api/campo',
  module: 'campo',
  prefix: 'CMP',
  label: 'Ocurrencia',
  touch: 'campo',
  rows: (ctx) => ctx.data.campo,
  filter: (ctx, rows) => {
    const q = fold(ctx.q('q'));
    const estado = ctx.q('estado');
    const tipo = ctx.q('tipo');
    const grupo = ctx.q('grupo');
    return rows.filter((r) => {
      if (q && !CAMPO_SEARCH.some((k) => fold(String(r[k] ?? '')).includes(q))) return false;
      if (estado && r.estado !== estado) return false;
      if (tipo && r.tipo_ocurrencia !== tipo) return false;
      if (grupo && r.grupo_operativo !== grupo) return false;
      return inRange(r.fecha, ctx.q('desde'), ctx.q('hasta'));
    });
  },
  kpis: (rows, today) => {
    const hoy = rows.filter((r) => r.fecha === today && r.estado !== 'ANULADO');
    return [
      { key: 'hoy', label: 'Ocurrencias hoy', value: hoy.length },
      { key: 'riesgo', label: 'Persona de riesgo hoy', value: hoy.filter((r) => r.tipo_ocurrencia === 'PERSONA DE RIESGO').length },
      { key: 'inadmitidos', label: 'Inadmitidos hoy', value: hoy.filter((r) => r.tipo_ocurrencia === 'INADMITIDOS').length },
      { key: 'otros', label: 'Otros hoy', value: hoy.filter((r) => r.tipo_ocurrencia === 'OTROS' || r.tipo_ocurrencia === 'OTRO').length },
      { key: 'total', label: 'Total filtrado', value: rows.filter((r) => r.estado !== 'ANULADO').length },
    ];
  },
  normalize: (p) => normalizeCampo(p as never) as unknown as Record<string, unknown>,
  validate: (p) => validateCampo(p as never),
  defaults: (ctx) => ({ estado: 'REGISTRADO', fecha: ctx.today, grupo_operativo: 'A', personal_campo: ctx.operatorLabel().split(' · ')[0], tipo_ocurrencia: '' }),
  pick: (_ctx, body) => body,
  createdMessage: (c) => `Ocurrencia ${c} registrada.`,
  updatedMessage: (c) => `Ocurrencia ${c} actualizada.`,
  annulledMessage: (c) => `Ocurrencia ${c} anulada.`,
};

export const REGISTRO_ROUTES: RouteDef[] = [...crudRoutes(atenasSpec), ...crudRoutes(campoSpec)];
