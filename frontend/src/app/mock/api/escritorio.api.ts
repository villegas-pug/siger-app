// Perfilamiento Escritorio: carga masiva .xlsx, historial, detalle editable y eliminación (escritorio/views.py, importer.py).
import { EscritorioBatch, EscritorioRow, EscritorioUploadResult } from '../../domain/models/operaciones.model';
import { ConsolidadoValidationError, Cell, SheetInput, normalizeShift, parseConsolidado, validateEscritorioEdit } from '../../domain/rules/escritorio-import.rules';
import { fold } from '../../shared/utils/text';
import { HttpError, MockCtx, RouteDef, paginate, result } from './mock-http';

const MAX_BYTES = 25 * 1024 * 1024;

function listBatches(ctx: MockCtx) {
  const q = fold(ctx.q('q'));
  const group = ctx.q('grupo');
  let rows = [...ctx.data.escBatches];
  if (group) rows = rows.filter((b) => b.groupCode === group || fold(b.groupLabel).includes(`GRUPO ${group}`));
  if (q) rows = rows.filter((b) => fold(`${b.fileName} ${b.groupLabel} ${b.servidor} ${b.importedBy} ${b.loadedUsername} ${b.shift}`).includes(q));
  rows.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const p = paginate(rows, ctx.int('page', 1), 30);
  return { ...p, totalBatches: ctx.data.escBatches.length };
}

function detailBatch(ctx: MockCtx) {
  const id = +ctx.req.params['id'];
  const batch = ctx.data.escBatches.find((b) => b.id === id);
  if (!batch) throw new HttpError(404, 'No se encontró la carga solicitada.');
  const q = fold(ctx.q('q'));
  let rows = ctx.data.escRows.filter((r) => r.batchId === id);
  if (q) {
    rows = rows.filter((r) => ['apellido1', 'apellido2', 'nombres', 'numero_documento', 'nacionalidad1', 'resultado_escritorio', 'servidor_perfilamiento', 'fecha_analisis'].some((k) => fold(r.fields[k] ?? '').includes(q)) || fold(`${r.loadedBy} ${r.loadedUsername}`).includes(q));
  }
  rows.sort((a, b) => a.rowIndex - b.rowIndex);
  const p = paginate(rows, ctx.int('page', 1), 50);
  return { batch, ...p };
}

async function readWorkbook(file: File): Promise<SheetInput[]> {
  const read = (await import('read-excel-file/browser')).default;
  const sheets = await read(file);
  return sheets.map((s) => ({ sheet: s.sheet, data: s.data as Cell[][] }));
}

async function upload(ctx: MockCtx) {
  const u = ctx.requireUser();
  const form = ctx.req.body as FormData;
  const file = form.get('file');
  if (!(file instanceof File)) throw new HttpError(400, 'Seleccione un archivo Excel (.xlsx).');
  if (!/\.xlsx$/i.test(file.name)) throw new HttpError(400, 'Solo se admiten archivos .xlsx.');
  if (file.size > MAX_BYTES) throw new HttpError(400, 'El archivo supera el máximo de 25 MB.');
  const shift = normalizeShift(String(form.get('shift') ?? ''));
  if (!shift) throw new HttpError(400, 'Seleccione el turno: Mañana o Tarde.');
  const groupOverride = String(form.get('group') ?? '').toUpperCase();
  const period = String(form.get('period') ?? '').slice(0, 80);

  let parsed;
  try {
    parsed = parseConsolidado(await readWorkbook(file), file.name);
  } catch (e) {
    if (e instanceof ConsolidadoValidationError) throw new HttpError(400, e.message, { validation: true, details: e.details });
    throw new HttpError(400, `No se pudo leer el Excel: ${(e as Error).message}`);
  }
  if (!parsed.rows.length) throw new HttpError(400, 'El archivo no contiene filas de datos utilizables.');

  let groupCode = parsed.groupCode;
  let groupLabel = parsed.groupLabel;
  if (['A', 'B', 'C', 'D'].includes(groupOverride)) {
    groupCode = groupOverride as typeof groupCode;
    groupLabel = parsed.groupLabel || `GRUPO ${groupOverride}`;
  }
  const now = new Date().toISOString();
  const batch: EscritorioBatch = {
    id: ctx.db.nextId('escBatches'), fileName: file.name, originalName: file.name, sheetName: parsed.sheetName, groupCode, groupLabel,
    remitente: parsed.meta.remitente, servidor: parsed.meta.servidor, sendDate: parsed.meta.sendDate, periodLabel: period, shift,
    loadedUsername: u.username, status: parsed.errorRows && parsed.rows.length ? 'PARCIAL' : parsed.errorRows ? 'ERROR' : 'PROCESADO',
    totalRows: parsed.totalRows, importedRows: parsed.rows.length, skippedRows: parsed.skippedRows, errorRows: parsed.errorRows,
    headersDetected: parsed.headersDetected, warnings: parsed.warnings, importedBy: ctx.operatorLabel(), editedRows: 0, lastEditedBy: '',
    createdAt: now, updatedAt: now,
  };
  ctx.data.escBatches.push(batch);
  for (const r of parsed.rows) {
    ctx.data.escRows.push({
      id: ctx.db.nextId('escRows'), batchId: batch.id, rowIndex: r.rowIndex, fields: r.fields, loadedBy: ctx.operatorLabel(),
      loadedUsername: u.username, editedBy: '', updatedAt: now,
    } satisfies EscritorioRow);
  }
  ctx.db.touch('escBatches', 'escRows');
  ctx.audit({ action: 'ALTA', module: 'escritorio', summary: `Cargó el consolidado ${file.name} (${parsed.rows.length} filas, ${groupLabel})`, targetType: 'Carga', targetId: String(batch.id), targetLabel: file.name });
  const body: EscritorioUploadResult = { ok: true, message: `Carga registrada: ${parsed.rows.length} filas del grupo ${groupLabel || '—'}.`, batch, warnings: parsed.warnings };
  return result(body, 201);
}

function saveRows(ctx: MockCtx) {
  const u = ctx.requireUser();
  const id = +ctx.req.params['id'];
  const batch = ctx.data.escBatches.find((b) => b.id === id);
  if (!batch) throw new HttpError(404, 'No se encontró la carga solicitada.');
  const body = ctx.body<{ rows?: { id: number; fields: Record<string, string> }[] }>();
  if (!Array.isArray(body.rows)) throw new HttpError(400, 'El envío no es válido.');
  if (!body.rows.length) throw new HttpError(400, 'No hay filas editadas para guardar.');
  let updated = 0;
  let missing = 0;
  const problems: string[] = [];
  for (const r of body.rows) {
    const row = ctx.data.escRows.find((x) => x.id === r.id && x.batchId === id);
    if (!row) { missing++; continue; }
    for (const [k, v] of Object.entries(r.fields)) {
      const err = validateEscritorioEdit(k, String(v ?? ''));
      if (err) problems.push(`Fila ${row.rowIndex} · ${err}`);
    }
  }
  if (problems.length) throw new HttpError(400, 'Hay valores inválidos en las filas editadas.', { validation: true, details: problems.slice(0, 25) });
  for (const r of body.rows) {
    const row = ctx.data.escRows.find((x) => x.id === r.id && x.batchId === id);
    if (!row) continue;
    for (const [k, v] of Object.entries(r.fields)) row.fields[k] = String(v ?? '').trim();
    row.editedBy = ctx.operatorLabel();
    row.updatedAt = new Date().toISOString();
    updated++;
  }
  batch.editedRows += updated;
  batch.lastEditedBy = u.username;
  if (batch.status === 'ERROR' && updated) batch.status = 'PARCIAL';
  batch.updatedAt = new Date().toISOString();
  ctx.db.touch('escBatches', 'escRows');
  ctx.audit({ action: 'EDICION', module: 'escritorio', summary: `Editó ${updated} fila(s) del consolidado ${batch.groupLabel || batch.fileName}`, targetType: 'Carga', targetId: String(batch.id), targetLabel: batch.fileName });
  return { ok: true, updated, message: `Se guardaron ${updated} filas editadas en el consolidado ${batch.groupLabel || batch.fileName}.${missing ? ` ${missing} filas no se localizaron.` : ''}` };
}

function remove(ctx: MockCtx) {
  const id = +ctx.req.params['id'];
  const batch = ctx.data.escBatches.find((b) => b.id === id);
  if (!batch) throw new HttpError(404, 'No se encontró la carga solicitada.');
  ctx.data.escBatches = ctx.data.escBatches.filter((b) => b.id !== id);
  ctx.data.escRows = ctx.data.escRows.filter((r) => r.batchId !== id);
  ctx.db.touch('escBatches', 'escRows');
  ctx.audit({ action: 'ELIMINACION', module: 'escritorio', summary: `Eliminó la carga ${batch.fileName}`, targetType: 'Carga', targetId: String(id), targetLabel: batch.fileName });
  return { ok: true, message: 'Carga eliminada.' };
}

export const ESCRITORIO_ROUTES: RouteDef[] = [
  { method: 'GET', pattern: '/api/escritorio/cargas', access: 'escritorio', handler: listBatches },
  { method: 'POST', pattern: '/api/escritorio/cargas', access: 'escritorio', handler: upload },
  { method: 'GET', pattern: '/api/escritorio/cargas/:id', access: 'escritorio', handler: detailBatch },
  { method: 'POST', pattern: '/api/escritorio/cargas/:id/guardar', access: 'escritorio', handler: saveRows },
  { method: 'DELETE', pattern: '/api/escritorio/cargas/:id', access: 'escritorio', handler: remove },
];
