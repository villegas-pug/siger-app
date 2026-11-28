// Perfilamiento Estándar por vuelo: precarga, guardado parcial y cargas guardadas (estandar/views.py, vuelo_precarga.py).
import { EstandarBatch, EstandarPrecarga, EstandarPrecargaRow, EstandarRow } from '../../domain/models/operaciones.model';
import { Flight, Passenger } from '../../domain/models/flights.model';
import { ESTANDAR_KEYS, ROW_LIMIT, compactFlightCode, docInvalid, estandarFieldErrors, mapDocType, normalizeDocDisplay, paxType, sexInvalid, sexLabel } from '../../domain/rules/estandar.rules';
import { dateOf, fmtDateTime } from '../../shared/utils/dates';
import { fold } from '../../shared/utils/text';
import { HttpError, MockCtx, RouteDef, paginate, result } from './mock-http';

function dayOf(f: Flight): string | null {
  return dateOf(f.departureTime) ?? f.flightDate ?? dateOf(f.operationalDate);
}

function baseFields(p: Passenger, f: Flight, operator: string): Record<string, string> {
  let sexo = sexLabel(p.sex === 'Femenino' ? 'F' : p.sex === 'Masculino' ? 'M' : p.sex);
  if (sexInvalid(sexo)) sexo = (p.sex || '').trim();
  const fields = Object.fromEntries(ESTANDAR_KEYS.map((k) => [k, ''])) as Record<string, string>;
  Object.assign(fields, {
    fecha_hora: fmtDateTime(f.departureTime ?? f.operationalDate ?? f.arrivalTime),
    responsable: operator,
    vuelo_codnum: f.flightCode,
    tipo_pax: paxType(p.passengerType),
    nombre_pax: [p.firstName, p.middleName].filter(Boolean).join(' '),
    apellidos_pax: p.lastName.trim(),
    sexo,
    tipo_documento: mapDocType(p.documentType) || 'PASAPORTE',
    numero_documento: normalizeDocDisplay(p.documentNumber),
    nacionalidad: (p.nationality || p.nationalityCode || '').trim(),
  });
  return fields;
}

function savedBatchFor(ctx: MockCtx, code: string, day: string): EstandarBatch | undefined {
  const user = ctx.user?.username;
  const matches = ctx.data.estBatches.filter((b) => compactFlightCode(b.flightCode) === compactFlightCode(code) && b.flightDate === day);
  return matches.find((b) => b.loadedUsername === user) ?? matches[0];
}

function precarga(ctx: MockCtx): EstandarPrecarga {
  const code = compactFlightCode(ctx.q('code'));
  const date = ctx.q('date');
  if (!code || !date) throw new HttpError(400, 'Indique el código de vuelo y la fecha.');
  if (code.length < 3) throw new HttpError(400, 'Indique el código de vuelo y la fecha.');
  const flights = ctx.data.flights.filter((f) => !f.deleted && compactFlightCode(f.flightCode) === code && dayOf(f) === date).slice(0, 12);
  if (!flights.length) throw new HttpError(404, 'No hay un vuelo con ese código en la fecha indicada.');
  const flightIds = new Set(flights.map((f) => f.id));
  const operator = ctx.requireUser().fullName || ctx.requireUser().username;
  const manifest = new Map<number, number>();
  for (const m of ctx.data.manifests) if (flightIds.has(m.flightId)) manifest.set(m.passengerId, m.flightId);
  for (const p of ctx.data.passengers) if (p.flightId && flightIds.has(p.flightId)) manifest.set(p.id, p.flightId);
  const passengers = [...manifest.entries()]
    .map(([pid, fid]) => ({ p: ctx.data.passengers.find((x) => x.id === pid)!, f: flights.find((x) => x.id === fid)! }))
    .filter((x) => x.p && x.f)
    .sort((a, b) => a.p.lastName.localeCompare(b.p.lastName) || a.p.firstName.localeCompare(b.p.firstName));
  const truncated = passengers.length > ROW_LIMIT;
  const saved = savedBatchFor(ctx, code, date);
  const savedByPassenger = new Map<number, EstandarRow>();
  if (saved) for (const r of ctx.data.estRows.filter((x) => x.batchId === saved.id)) if (r.passengerId) savedByPassenger.set(r.passengerId, r);
  const rows: EstandarPrecargaRow[] = passengers.slice(0, ROW_LIMIT).map(({ p, f }) => {
    const fields = baseFields(p, f, operator);
    const s = savedByPassenger.get(p.id);
    if (s) for (const [k, v] of Object.entries(s.fields)) if (v) fields[k] = v;
    return { passengerId: p.id, flightId: f.id, fields, errors: estandarFieldErrors(fields), saved: !!s, savedBy: s?.loadedBy ?? '' };
  });
  const missing = rows.filter((r) => docInvalid(r.fields['numero_documento'])).length;
  const docNote = missing ? `Aún faltan ${missing} números de documento; complete o corrija en la columna azul.` : '';
  return {
    total: rows.length, truncated, missingDocs: missing, enrichedDocs: 0, batchId: saved?.id ?? null, docNote,
    flights: flights.map((f) => ({ id: f.id, flightCode: f.flightCode, origin: f.originCode, destination: f.destinationCode, departure: f.departureTime })),
    rows,
  };
}

function guardar(ctx: MockCtx) {
  const u = ctx.requireUser();
  const b = ctx.body<{ code: string; date: string; batchId: number | null; rows: { passengerId: number | null; flightId: number | null; fields: Record<string, string> }[] }>();
  const code = compactFlightCode(b.code ?? '');
  if (!code || !b.date) throw new HttpError(400, 'Indique el código de vuelo y la fecha.');
  if (!Array.isArray(b.rows) || !b.rows.length) throw new HttpError(400, 'No hay filas para guardar.');
  const flight = ctx.data.flights.find((f) => compactFlightCode(f.flightCode) === code && dayOf(f) === b.date);
  let batch = (b.batchId ? ctx.data.estBatches.find((x) => x.id === b.batchId) : undefined) ?? savedBatchFor(ctx, code, b.date);
  const created = !batch;
  const now = new Date().toISOString();
  let ready = 0, pending = 0, low = 0;
  const rows: EstandarRow[] = b.rows.map((r, i) => {
    const fields = Object.fromEntries(ESTANDAR_KEYS.map((k) => [k, String(r.fields[k] ?? '').trim()])) as Record<string, string>;
    if (estandarFieldErrors(fields).length) pending++;
    else ready++;
    if (fields['conclusion_perfilamiento'].toUpperCase() === 'SIN RIESGO') low++;
    return { id: ctx.db.nextId('estRows'), batchId: 0, rowIndex: i + 1, passengerId: r.passengerId, flightId: r.flightId, fields, loadedBy: ctx.operatorLabel(), loadedUsername: u.username };
  });
  const label = flight?.flightCode ?? b.code.toUpperCase();
  if (!batch) {
    batch = {
      id: ctx.db.nextId('estBatches'), fileName: `VUELO ${label} ${b.date}`, originalName: `Precarga ${label} ${b.date}`, sheetName: 'vuelo', source: 'vuelo',
      flightCode: label, flightDate: b.date, areaLabel: 'Sala de perfilamiento', periodLabel: b.date, shift: '', loadedUsername: u.username,
      importedBy: ctx.operatorLabel(), status: 'PROCESADO', totalRows: 0, importedRows: 0, withConclusion: 0, withoutConclusion: 0, lowRisk: 0, createdAt: now, updatedAt: now,
    };
    ctx.data.estBatches.push(batch);
  }
  ctx.data.estRows = ctx.data.estRows.filter((x) => x.batchId !== batch!.id);
  for (const r of rows) r.batchId = batch.id;
  ctx.data.estRows.push(...rows);
  batch.totalRows = rows.length;
  batch.importedRows = rows.length;
  batch.withConclusion = ready;
  batch.withoutConclusion = pending;
  batch.lowRisk = low;
  batch.status = pending ? 'PARCIAL' : 'PROCESADO';
  batch.updatedAt = now;
  ctx.db.touch('estBatches', 'estRows');
  const msg = `Carga de perfilamiento estándar ${created ? 'creada' : 'actualizada'}: ${rows.length} filas de ${label} (${ready} completas, ${pending} pendientes).`;
  ctx.audit({ action: created ? 'ALTA' : 'EDICION', module: 'estandar', summary: msg, targetType: 'Carga', targetId: String(batch.id), targetLabel: batch.fileName });
  return result({ ok: true, message: pending ? `${msg} Carga actualizada: ${ready} filas completas, ${pending} con campos pendientes.` : msg, batch, created }, created ? 201 : 200);
}

function listar(ctx: MockCtx) {
  const q = fold(ctx.q('q'));
  let rows = ctx.data.estBatches.filter((b) => b.source === 'vuelo');
  if (q) rows = rows.filter((b) => fold(`${b.fileName} ${b.areaLabel} ${b.periodLabel} ${b.importedBy} ${b.loadedUsername} ${b.originalName}`).includes(q));
  rows.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  return paginate(rows, ctx.int('page', 1), 40);
}

function detalle(ctx: MockCtx) {
  const id = +ctx.req.params['id'];
  const batch = ctx.data.estBatches.find((b) => b.id === id);
  if (!batch) throw new HttpError(404, 'No se encontró la carga solicitada.');
  const rows = ctx.data.estRows.filter((r) => r.batchId === id).sort((a, b) => a.rowIndex - b.rowIndex).slice(0, ROW_LIMIT);
  return { batch, rows: rows.map((r) => ({ passengerId: r.passengerId, flightId: r.flightId, fields: r.fields, errors: estandarFieldErrors(r.fields), saved: true, savedBy: r.loadedBy } satisfies EstandarPrecargaRow)) };
}

export const ESTANDAR_ROUTES: RouteDef[] = [
  { method: 'GET', pattern: '/api/estandar/vuelo', access: 'estandar', handler: precarga },
  { method: 'POST', pattern: '/api/estandar/vuelo/guardar', access: 'estandar', handler: guardar },
  { method: 'GET', pattern: '/api/estandar/cargas', access: 'estandar', handler: listar },
  { method: 'GET', pattern: '/api/estandar/cargas/:id', access: 'estandar', handler: detalle },
];
