// Acta Digital PS y Perfilamiento Secundario (actas/views.py, corrections.py, excel_final.py, flight_lookup.py).
import { ActaAttachment, ActaCorrection, ActaDetailResponse, ActaForm, ActaListResponse, ActaSaveRequest, ActaSaveResponse, ActaStaffMember, ActaView, AttachmentListResponse, FlightLookupResponse, SecondaryActa, StaffRole } from '../../domain/models/actas.model';
import { canCorrectIssuedActas, canDeleteDrafts, isSystemAdmin, roleLabel } from '../../domain/rules/access.rules';
import { actaPassengerName, actaRoute, cleanCorrectionReason, expedienteLabel, formChanges, FINAL_RESULT_LABELS, newValidationCode, normalizeOfficialNumber, nextOfficialSequence, officialNumber, purgeKind, validateActaForIssue, workflowLabel, workflowOf } from '../../domain/rules/acta.rules';
import { collapse, compact, fold } from '../../shared/utils/text';
import { flightMoment } from './flight-moment';
import { limaDate, toLocalInput } from '../../shared/utils/dates';
import { passengerPrefill } from '../engine/acta-prefill';
import { consolidateContacts } from '../engine/contacts';
import { HttpError, MockCtx, RouteDef, paginate, result } from './mock-http';
import { MockData } from '../db/mock-db';

const PAGE = 50;
const ATTACH_MAX = 15 * 1024 * 1024;

function attachmentsOf(data: MockData, actaId: string): ActaAttachment[] {
  return data.attachments.filter((a) => a.actaId === actaId);
}

function toView(data: MockData, a: SecondaryActa): ActaView {
  const atts = attachmentsOf(data, a.id);
  const signed = atts.some((x) => x.kind === 'signed');
  const evidence = atts.filter((x) => x.kind === 'evidence').length;
  const workflow = workflowOf(a.status, signed, evidence);
  return {
    ...a,
    hasSignedPdf: signed,
    evidenceCount: evidence,
    isCompleta: workflow === 'COMPLETA',
    workflow,
    workflowLabel: workflowLabel(workflow),
    expedienteLabel: expedienteLabel(a.status, signed, evidence),
    correctionCount: data.corrections.filter((c) => c.actaId === a.id).length,
    purgeKind: purgeKind(a.status, a.actaNumber),
    finalResultLabel: FINAL_RESULT_LABELS[a.finalResult] ?? a.finalResult,
  };
}

function correctionsOf(data: MockData, actaId: string): ActaCorrection[] {
  return data.corrections.filter((c) => c.actaId === actaId).sort((x, y) => y.createdAt.localeCompare(x.createdAt)).slice(0, 25);
}

const SEARCH_FIELDS: Record<string, (a: SecondaryActa) => string> = {
  todo: (a) => [a.actaNumber, a.passengerName, a.passengerDocument, a.passengerNationality, a.flightCode, a.route, a.inspectorName, a.operatorName, a.finalResult, a.riskEvaluation].join(' '),
  nombre: (a) => a.passengerName,
  documento: (a) => a.passengerDocument,
  numero: (a) => a.actaNumber,
  nacionalidad: (a) => a.passengerNationality,
  vuelo: (a) => `${a.flightCode} ${a.route}`,
  inspector: (a) => `${a.inspectorName} ${a.operatorName}`,
  resultado: (a) => `${a.finalResult} ${a.riskEvaluation}`,
};

function listActas(ctx: MockCtx) {
  const status = ctx.q('status');
  const field = SEARCH_FIELDS[ctx.q('field') || 'todo'] ? ctx.q('field') || 'todo' : 'todo';
  const tokens = fold(ctx.q('q')).split(' ').filter(Boolean);
  const views = ctx.data.actas.map((a) => toView(ctx.data, a));
  const counts = {
    all: views.length,
    borrador: views.filter((v) => v.status === 'BORRADOR').length,
    emitida: views.filter((v) => v.workflow === 'EMITIDA').length,
    completa: views.filter((v) => v.workflow === 'COMPLETA').length,
  };
  let rows = views;
  if (status === 'BORRADOR') rows = rows.filter((v) => v.status === 'BORRADOR');
  else if (status === 'EMITIDA') rows = rows.filter((v) => v.workflow === 'EMITIDA');
  else if (status === 'COMPLETA') rows = rows.filter((v) => v.workflow === 'COMPLETA');
  if (tokens.length) rows = rows.filter((v) => { const hay = fold(SEARCH_FIELDS[field](v)); return tokens.every((t) => hay.includes(t)); });
  rows.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const p = paginate(rows, ctx.int('page', 1), PAGE);
  const body: ActaListResponse = {
    items: p.items, total: p.total, page: p.page, pages: p.pages, pageSize: PAGE, counts,
    canCorrect: canCorrectIssuedActas(ctx.user), canDeleteDrafts: canDeleteDrafts(ctx.user), isAdmin: isSystemAdmin(ctx.user),
  };
  return body;
}

function findActa(ctx: MockCtx, id: string): SecondaryActa {
  const a = ctx.data.actas.find((x) => x.id === id);
  if (!a) throw new HttpError(404, 'No se encontró el acta solicitada.');
  return a;
}

function nextSeq(ctx: MockCtx, year: number): number {
  let entry = ctx.data.actaSeq.find((s) => s.year === year);
  if (!entry) {
    entry = { year, lastValue: 0 };
    ctx.data.actaSeq.push(entry);
  }
  entry.lastValue = nextOfficialSequence(entry.lastValue, year);
  ctx.db.touch('actaSeq');
  return entry.lastValue;
}

function saveActa(ctx: MockCtx) {
  const u = ctx.requireUser();
  const b = ctx.body<ActaSaveRequest>();
  if (!b || typeof b.formData !== 'object') throw new HttpError(400, 'formData inválido');
  if (b.status !== 'BORRADOR' && b.status !== 'EMITIDA') throw new HttpError(400, 'Estado inválido');
  const form = b.formData as ActaForm;
  const existing = b.actaId ? ctx.data.actas.find((x) => x.id === b.actaId) : undefined;
  const blank = !!b.manualBlank;

  // --- Corrección de un acta ya emitida ---
  if (existing && existing.status === 'EMITIDA' && b.status === 'EMITIDA' && b.correctionReason) {
    if (!canCorrectIssuedActas(u)) {
      ctx.audit({ action: 'ACCESO_DENEGADO', module: 'actas', summary: `Intentó corregir el acta emitida ${existing.actaNumber} sin privilegio de Coordinador SALA API`, statusCode: 403, targetType: 'Acta', targetId: existing.id, targetLabel: existing.actaNumber });
      throw new HttpError(403, 'Solo el Coordinador SALA API o un administrador puede corregir un acta ya emitida.');
    }
    const { reason, error } = cleanCorrectionReason(b.correctionReason);
    if (error) throw new HttpError(400, error);
    const changes = formChanges(existing.form as unknown as Record<string, unknown>, form as unknown as Record<string, unknown>);
    if (!changes.length) throw new HttpError(400, 'No hay cambios respecto al acta emitida. Ajuste el dato que desea corregir.');
    const validation = validateActaForIssue(form, blank);
    if (!validation.ok) throw new HttpError(400, validation.summary, { fieldErrors: Object.fromEntries(Object.entries(validation.fieldErrors).map(([k, v]) => [k, [v]])) });
    existing.form = { ...form, actaNo: existing.actaNumber, status: 'EMITIDA' };
    existing.passengerName = actaPassengerName(form, blank) || existing.passengerName;
    existing.updatedAt = new Date().toISOString();
    ctx.data.corrections.push({
      id: crypto.randomUUID(), actaId: existing.id, editorUsername: u.username, editorName: u.fullName, editorRole: u.role,
      editorRoleLabel: roleLabel(u.role), reason, changes, createdAt: new Date().toISOString(),
    });
    ctx.db.touch('actas', 'corrections');
    ctx.audit({ action: 'EDICION', module: 'actas', summary: `Corrigió el acta emitida ${existing.actaNumber} · ${existing.passengerName}. Sustento: ${reason}`, targetType: 'Acta', targetId: existing.id, targetLabel: existing.actaNumber, extra: { campos: changes.map((c) => c.label) } });
    return result({ ok: true, acta: toView(ctx.data, existing), created: false, message: `Corrección registrada en el acta ${existing.actaNumber}.` } satisfies ActaSaveResponse);
  }

  // --- Emitida ya existente: idempotencia o rechazo ---
  if (existing && existing.status === 'EMITIDA') {
    if (b.status === 'BORRADOR') throw new HttpError(400, 'El acta ya fue emitida');
    const same = JSON.stringify(formChangesKeys(existing.form)) === JSON.stringify(formChangesKeys(form));
    if (same) return result({ ok: true, acta: toView(ctx.data, existing), created: false, message: 'Acta ya emitida (reintento).' } satisfies ActaSaveResponse);
    throw new HttpError(409, 'Esta acta ya fue emitida. Para cambiar sus datos, use la opción de corrección.');
  }

  // --- Borrador ---
  if (b.status === 'BORRADOR') {
    const draftId = b.draftId || `BOR-${limaDate().replace(/-/g, '')}-${compact(crypto.randomUUID()).slice(0, 6)}`;
    const found = existing ?? ctx.data.actas.find((x) => x.submissionKey === draftId && x.createdById === u.id);
    const now = new Date().toISOString();
    if (found) {
      found.form = { ...form, actaNo: found.draftId, status: 'BORRADOR' };
      found.passengerName = actaPassengerName(form, blank);
      found.updatedAt = now;
      ctx.db.touch('actas');
      ctx.audit({ action: 'EDICION', module: 'actas', summary: `Guardó borrador del acta ${found.draftId} · ${found.passengerName || 'sin nombre'}`, targetType: 'Acta', targetId: found.id, targetLabel: found.draftId });
      return result({ ok: true, acta: toView(ctx.data, found), created: false, message: 'Borrador guardado correctamente.' } satisfies ActaSaveResponse);
    }
    const acta = buildActa(ctx, form, blank, b.passengerId, draftId, 'BORRADOR', null);
    ctx.data.actas.push(acta);
    ctx.db.touch('actas');
    ctx.audit({ action: 'EDICION', module: 'actas', summary: `Guardó borrador del acta ${acta.draftId} · ${acta.passengerName || 'sin nombre'}`, targetType: 'Acta', targetId: acta.id, targetLabel: acta.draftId });
    return result({ ok: true, acta: toView(ctx.data, acta), created: true, message: 'Borrador guardado correctamente.' }, 201);
  }

  // --- Emisión ---
  const draft = existing ?? ctx.data.actas.find((x) => x.submissionKey === b.draftId && x.createdById === u.id);
  if (draft && draft.status === 'EMITIDA') throw new HttpError(409, 'Esta acta ya fue emitida. Para cambiar sus datos, use la opción de corrección.');
  const validation = validateActaForIssue(form, blank);
  if (!validation.ok) {
    throw new HttpError(400, validation.summary, { fieldErrors: Object.fromEntries(Object.entries(validation.fieldErrors).map(([k, v]) => [k, [v]])) });
  }
  const year = +limaDate().slice(0, 4);
  const number = officialNumber(nextSeq(ctx, year), year);
  const issuedAt = new Date().toISOString();
  if (draft) {
    draft.status = 'EMITIDA';
    draft.actaNumber = number;
    draft.form = { ...form, actaNo: number, status: 'EMITIDA' };
    draft.issuedAt = issuedAt;
    draft.updatedAt = issuedAt;
    draft.validationCode = draft.validationCode || newValidationCode();
    draft.passengerName = actaPassengerName(form, blank);
    ctx.db.touch('actas', 'actaSeq');
    ctx.audit({ action: 'ALTA', module: 'actas', summary: `Emitió el acta ${number} · ${draft.passengerName}`, targetType: 'Acta', targetId: draft.id, targetLabel: number });
    return result({ ok: true, acta: toView(ctx.data, draft), created: false, message: `Acta emitida correctamente: ${number}` } satisfies ActaSaveResponse);
  }
  const acta = buildActa(ctx, { ...form, actaNo: number, status: 'EMITIDA' }, blank, b.passengerId, b.draftId || '', 'EMITIDA', issuedAt);
  acta.actaNumber = number;
  acta.draftId = b.draftId || number;
  ctx.data.actas.push(acta);
  ctx.db.touch('actas', 'actaSeq');
  ctx.audit({ action: 'ALTA', module: 'actas', summary: `Emitió el acta ${number} · ${acta.passengerName}`, targetType: 'Acta', targetId: acta.id, targetLabel: number });
  return result({ ok: true, acta: toView(ctx.data, acta), created: true, message: `Acta emitida correctamente: ${number}` } satisfies ActaSaveResponse, 201);
}

function formChangesKeys(f: ActaForm): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(f)) if (!['actaNo', 'status', 'manualBlank'].includes(k)) out[k] = String(v ?? '').trim();
  return out;
}

function buildActa(ctx: MockCtx, form: ActaForm, blank: boolean, passengerId: number | null | undefined, draftId: string, status: 'BORRADOR' | 'EMITIDA', issuedAt: string | null): SecondaryActa {
  const u = ctx.requireUser();
  const p = passengerId ? ctx.data.passengers.find((x) => x.id === passengerId) : undefined;
  const now = new Date().toISOString();
  return {
    id: crypto.randomUUID(), submissionKey: draftId || null, actaNumber: status === 'BORRADOR' ? draftId : '', draftId: draftId || '',
    status, pdfFormat: 'reducida', inspectorName: form.inspector, inspectorBadge: '', operatorName: form.operator,
    location: 'Aeropuerto Internacional Jorge Chávez - Sala de Gestión de Riesgo', passengerId: p?.id ?? null,
    passengerName: actaPassengerName(form, blank), passengerDocument: form.docNo || 'S/N', passengerNationality: form.nationality || 'ND',
    flightCode: form.flight || 'S/N', route: actaRoute(form), interventionReason: form.reasonDetail || form.reason || 'Perfilamiento secundario',
    riskEvaluation: form.finalRisk || 'ALTO', evidenceNotes: form.xPassenger, interviewSummary: form.reasonDetail,
    finalResult: (form.apiResult || 'PERSONA SIN RIESGO') as SecondaryActa['finalResult'],
    form: { ...form, actaNo: status === 'BORRADOR' ? draftId : form.actaNo, status },
    meta: {
      passengerId: p?.id ?? null, atsgId: p?.atsgId ?? null, userId: u.id, username: u.username, manualBlank: blank,
      contactHistory: p ? consolidateContacts(ctx.data, p).history : [], riskAtsg: p?.riskLevel ?? '', riskScore: p?.score ?? null, riskAlert: form.riskAlertText,
    },
    createdById: u.id, createdByName: u.fullName, validationCode: newValidationCode(), issuedAt, createdAt: now, updatedAt: now,
  };
}

function prefillFor(ctx: MockCtx) {
  const id = +ctx.q('passenger_id');
  const p = ctx.data.passengers.find((x) => x.id === id);
  if (!p) throw new HttpError(404, 'No se encontró el pasajero solicitado.');
  const f = p.flightId ? ctx.data.flights.find((x) => x.id === p.flightId) ?? null : null;
  const c = consolidateContacts(ctx.data, p);
  return { form: passengerPrefill(p, f, c.history, c.emails, c.phones), passengerName: p.fullName, passengerId: p.id, atsgId: p.atsgId, contactHistory: c.history };
}

function lookupFlight(ctx: MockCtx): FlightLookupResponse {
  const airline = fold(ctx.q('airline'));
  const number = compact(ctx.q('flight'));
  if (airline.length < 2 || number.length < 3) return { ok: true, found: false, matchCount: 0, flight: null };
  const carrier = ctx.data.flights.find((f) => fold(f.airline) === airline || fold(f.carrierCode) === airline)?.carrierCode ?? airline.slice(0, 2);
  const matches = ctx.data.flights.filter((f) => !f.deleted && f.carrierCode === carrier && compact(f.flightCode).endsWith(number));
  if (!matches.length) return { ok: true, found: false, matchCount: 0, flight: null };
  const now = Date.now();
  matches.sort((a, b) => Math.abs(new Date(flightMoment(a) ?? 0).getTime() - now) - Math.abs(new Date(flightMoment(b) ?? 0).getTime() - now));
  const f = matches[0];
  const area = f.operationType === 'LLEGADA' ? 'LLEGADA' : f.operationType === 'SALIDA' ? 'SALIDA' : 'TRÁNSITO';
  return {
    ok: true, found: true, matchCount: matches.length,
    flight: {
      flightCode: f.flightCode, carrier: f.carrierCode, etaDate: toLocalInput(f.arrivalTime), etdDate: toLocalInput(f.departureTime),
      origin: f.originCode, destination: f.destinationCode, routeIata: `${f.originCode} → ${f.destinationCode}`, routeCountry: `${f.originCountry} → ${f.destinationCountry}`,
      area, departure: f.departureTime ?? '', arrival: f.arrivalTime ?? '',
    },
  };
}

function staffList(ctx: MockCtx) {
  const role = (ctx.q('role') || 'OPERADOR_API') as StaffRole;
  const q = fold(ctx.q('q'));
  const all = ctx.q('all') === '1' && isSystemAdmin(ctx.user);
  let rows = ctx.data.staff.filter((s) => s.role === role && (all || s.active));
  if (q) rows = rows.filter((s) => fold(s.name).split(' ').some((w) => w.startsWith(q.split(' ')[0])) || fold(s.name).includes(q));
  return { items: rows.sort((a, b) => a.name.localeCompare(b.name)), role };
}

function staffWrite(ctx: MockCtx) {
  if (!isSystemAdmin(ctx.user)) throw new HttpError(403, 'Solo el administrador puede editar el personal.');
  const b = ctx.body<{ role: StaffRole; action: 'add' | 'rename' | 'delete' | 'toggle'; name?: string; id?: number }>();
  if (!['INSPECTOR_PCM', 'OPERADOR_API'].includes(b.role)) throw new HttpError(400, 'Rol de personal no válido.');
  const label = b.role === 'INSPECTOR_PCM' ? 'inspector' : 'operador';
  if (b.action === 'add' || b.action === 'rename') {
    const name = collapse(b.name ?? '').toUpperCase();
    if (name.length < 3) throw new HttpError(400, `Escriba el nombre completo del ${label}.`);
    if (ctx.data.staff.some((s) => s.role === b.role && s.name === name && s.id !== b.id)) throw new HttpError(400, 'Ese nombre ya está en la lista.');
    if (b.action === 'add') {
      ctx.data.staff.push({ id: ctx.db.nextId('staff'), name, role: b.role, active: true } satisfies ActaStaffMember);
    } else {
      const s = ctx.data.staff.find((x) => x.id === b.id);
      if (!s) throw new HttpError(404, `No se encontró el ${label}.`);
      s.name = name;
    }
  } else if (b.action === 'delete' || b.action === 'toggle') {
    const s = ctx.data.staff.find((x) => x.id === b.id);
    if (!s) throw new HttpError(404, `No se encontró el ${label}.`);
    if (b.action === 'delete') ctx.data.staff = ctx.data.staff.filter((x) => x.id !== b.id);
    else s.active = !s.active;
  } else {
    throw new HttpError(400, 'Acción no válida.');
  }
  ctx.db.touch('staff');
  return { ok: true, items: ctx.data.staff.filter((s) => s.role === b.role) };
}

function purge(ctx: MockCtx) {
  const u = ctx.requireUser();
  const a = findActa(ctx, ctx.req.params['id']);
  const b = ctx.body<{ password?: string }>();
  const kind = purgeKind(a.status, a.actaNumber);
  if (kind === 'borrador' && !canDeleteDrafts(u)) throw new HttpError(403, 'Solo Administrador o Analista SCM pueden eliminar borradores.');
  if (kind === 'antigua' && !isSystemAdmin(u)) throw new HttpError(403, 'Solo el perfil Administrador puede eliminar actas antiguas.');
  if (!kind) throw new HttpError(403, `El acta ${a.actaNumber} es un correlativo oficial y no se puede eliminar.`);
  if (!b.password || b.password !== u.password) {
    ctx.audit({ action: 'ACCESO_DENEGADO', module: 'actas', summary: `Clave incorrecta al intentar eliminar el acta ${a.actaNumber}`, statusCode: 403, targetType: 'Acta', targetId: a.id, targetLabel: a.actaNumber });
    throw new HttpError(403, 'La clave de acceso no es correcta. El acta no se eliminó.');
  }
  for (const att of attachmentsOf(ctx.data, a.id)) void ctx.db.deleteBlob(att.id);
  ctx.data.attachments = ctx.data.attachments.filter((x) => x.actaId !== a.id);
  ctx.data.actas = ctx.data.actas.filter((x) => x.id !== a.id);
  ctx.db.touch('actas', 'attachments');
  ctx.audit({ action: 'ELIMINACION', module: 'actas', summary: `Se eliminó el ${kind === 'borrador' ? 'borrador' : 'acta antigua'} ${a.actaNumber} (${a.passengerName})`, targetType: 'Acta', targetId: a.id, targetLabel: a.actaNumber });
  return { ok: true, message: `Se eliminó el ${kind === 'borrador' ? 'borrador' : 'acta antigua'} ${a.actaNumber} (${a.passengerName}).` };
}

function correlativoCheck(ctx: MockCtx) {
  const a = findActa(ctx, ctx.req.params['id']);
  if (a.status !== 'EMITIDA') throw new HttpError(400, 'Solo se puede editar el correlativo de actas emitidas.');
  const raw = ctx.q('numero');
  if (!raw) return { ok: true, currentNumber: a.actaNumber, message: '' };
  const year = +a.actaNumber.split('-')[1] || +limaDate().slice(0, 4);
  const norm = normalizeOfficialNumber(raw, year);
  if (norm.error) throw new HttpError(400, norm.error);
  if (norm.value === a.actaNumber) return { ok: true, unchanged: true, normalized: norm.value, message: `El número ${norm.value} ya corresponde a esta acta.` };
  const taken = ctx.data.actas.find((x) => x.actaNumber === norm.value && x.id !== a.id);
  if (taken) return { ok: false, available: false, normalized: norm.value, message: `El número ${norm.value} ya está usado por el acta de ${taken.passengerName} (${taken.status}).` };
  return { ok: true, available: true, normalized: norm.value, message: `El número ${norm.value} está disponible.` };
}

function correlativoSave(ctx: MockCtx) {
  const u = ctx.requireUser();
  const a = findActa(ctx, ctx.req.params['id']);
  if (!canCorrectIssuedActas(u)) throw new HttpError(403, 'Solo el Coordinador SALA API o un administrador puede corregir un acta ya emitida.');
  const b = ctx.body<{ numero?: string; reason?: string }>();
  const year = +a.actaNumber.split('-')[1] || +limaDate().slice(0, 4);
  const norm = normalizeOfficialNumber(b.numero ?? '', year);
  if (norm.error || !norm.value) throw new HttpError(400, norm.error ?? 'Número inválido.');
  if (norm.value === a.actaNumber) throw new HttpError(400, 'El correlativo no cambió.');
  const { reason, error } = cleanCorrectionReason(b.reason ?? '');
  if (error) throw new HttpError(400, error);
  if (ctx.data.actas.some((x) => x.actaNumber === norm.value && x.id !== a.id)) throw new HttpError(409, 'Conflicto al asignar número de acta');
  const prev = a.actaNumber;
  a.actaNumber = norm.value;
  a.form = { ...a.form, actaNo: norm.value };
  a.updatedAt = new Date().toISOString();
  ctx.data.corrections.push({
    id: crypto.randomUUID(), actaId: a.id, editorUsername: u.username, editorName: u.fullName, editorRole: u.role, editorRoleLabel: roleLabel(u.role),
    reason, changes: [{ field: 'actaNo', label: 'Número de acta', before: prev, after: norm.value }], createdAt: new Date().toISOString(),
  });
  ctx.db.touch('actas', 'corrections');
  ctx.audit({ action: 'EDICION', module: 'actas', summary: `Corrigió el correlativo del acta ${prev} → ${norm.value}. Sustento: ${reason}`, targetType: 'Acta', targetId: a.id, targetLabel: norm.value });
  return { ok: true, message: `Correlativo actualizado: ${prev} → ${norm.value}.`, acta: toView(ctx.data, a) };
}

function attachmentList(ctx: MockCtx): AttachmentListResponse {
  const a = findActa(ctx, ctx.req.params['id']);
  const view = toView(ctx.data, a);
  return {
    actaId: a.id, actaNumber: a.actaNumber, status: a.status, passengerName: a.passengerName, hasSignedPdf: view.hasSignedPdf,
    evidenceCount: view.evidenceCount, isCompleta: view.isCompleta, expedienteLabel: view.expedienteLabel,
    attachments: attachmentsOf(ctx.data, a.id).map((x) => ({ ...x })),
  };
}

async function attachmentUpload(ctx: MockCtx) {
  const u = ctx.requireUser();
  const a = findActa(ctx, ctx.req.params['id']);
  if (a.status !== 'EMITIDA') throw new HttpError(400, 'Solo se pueden cargar el acta firmada y las evidencias cuando el acta ya fue emitida con su código oficial.');
  const form = ctx.req.body as FormData;
  const kind = String(form.get('kind') ?? '');
  const file = form.get('file');
  if (kind !== 'signed' && kind !== 'evidence') throw new HttpError(400, 'Tipo de anexo inválido');
  if (!(file instanceof File)) throw new HttpError(400, 'Debe seleccionar un archivo');
  if (file.size > ATTACH_MAX) throw new HttpError(400, 'El archivo supera el máximo de 15 MB');
  const isPdf = file.type === 'application/pdf' || /\.pdf$/i.test(file.name);
  const isImg = /^image\/(jpeg|png|webp)$/.test(file.type) || /\.(jpe?g|png|webp)$/i.test(file.name);
  if (kind === 'signed' && !isPdf) throw new HttpError(400, 'El acta firmada debe ser un PDF');
  if (kind === 'evidence' && !isPdf && !isImg) throw new HttpError(400, 'Las evidencias deben ser JPG, PNG, WEBP o PDF');
  if (kind === 'signed' && attachmentsOf(ctx.data, a.id).some((x) => x.kind === 'signed')) throw new HttpError(400, 'Ya existe un acta firmada cargada. Elimínela antes de reemplazarla.');
  const id = crypto.randomUUID();
  await ctx.db.putBlob(id, file);
  const att: ActaAttachment = {
    id, actaId: a.id, kind, kindLabel: kind === 'signed' ? 'Acta firmada (PDF)' : 'Evidencia / anexo', name: file.name,
    description: file.name.replace(/\.[^.]+$/, ''), contentType: file.type || 'application/octet-stream', size: file.size, source: 'ARCHIVO',
    uploadedBy: u.username, createdAt: new Date().toISOString(),
  };
  ctx.data.attachments.push(att);
  ctx.db.touch('attachments');
  ctx.audit({ action: 'ALTA', module: 'actas', summary: `Cargó ${kind === 'signed' ? 'el acta firmada' : 'una evidencia'} del acta ${a.actaNumber}`, targetType: 'Anexo', targetId: id, targetLabel: file.name });
  return result({ ok: true, attachment: att }, 201);
}

function attachmentDelete(ctx: MockCtx) {
  const a = findActa(ctx, ctx.req.params['id']);
  if (a.status !== 'EMITIDA') throw new HttpError(400, 'Los anexos solo se gestionan en actas emitidas.');
  const att = ctx.data.attachments.find((x) => x.id === ctx.req.params['aid'] && x.actaId === a.id);
  if (!att) throw new HttpError(404, 'No se encontró el anexo solicitado.');
  ctx.data.attachments = ctx.data.attachments.filter((x) => x.id !== att.id);
  void ctx.db.deleteBlob(att.id);
  ctx.db.touch('attachments');
  return { ok: true, message: 'Anexo eliminado.' };
}

async function attachmentBlob(ctx: MockCtx) {
  const att = ctx.data.attachments.find((x) => x.id === ctx.req.params['aid']);
  if (!att) throw new HttpError(404, 'No se encontró el anexo solicitado.');
  const blob = await ctx.db.getBlob(att.id);
  if (!blob) throw new HttpError(404, 'El archivo del anexo ya no está disponible.');
  return result(blob);
}

function detailActa(ctx: MockCtx): ActaDetailResponse {
  const a = findActa(ctx, ctx.req.params['id']);
  return { acta: toView(ctx.data, a), corrections: correctionsOf(ctx.data, a.id), canCorrect: canCorrectIssuedActas(ctx.user) && a.status === 'EMITIDA' };
}

export const ACTA_ROUTES: RouteDef[] = [
  { method: 'GET', pattern: '/api/actas', access: 'actas', handler: listActas },
  { method: 'GET', pattern: '/api/actas/prefill', access: 'secundario', handler: prefillFor },
  { method: 'GET', pattern: '/api/actas/vuelo', access: 'secundario', handler: lookupFlight },
  { method: 'GET', pattern: '/api/actas/personal', access: 'secundario', handler: staffList },
  { method: 'POST', pattern: '/api/actas/personal', access: 'secundario', handler: staffWrite },
  { method: 'POST', pattern: '/api/actas/guardar', access: 'secundario', handler: saveActa },
  { method: 'GET', pattern: '/api/actas/:id', access: 'actas', handler: detailActa },
  { method: 'POST', pattern: '/api/actas/:id/eliminar', access: 'actas', handler: purge },
  { method: 'GET', pattern: '/api/actas/:id/correlativo', access: 'actas', handler: correlativoCheck },
  { method: 'POST', pattern: '/api/actas/:id/correlativo', access: 'actas', handler: correlativoSave },
  { method: 'GET', pattern: '/api/actas/:id/anexos', access: 'actas', handler: attachmentList },
  { method: 'POST', pattern: '/api/actas/:id/anexos', access: 'actas', handler: attachmentUpload },
  { method: 'DELETE', pattern: '/api/actas/:id/anexos/:aid', access: 'actas', handler: attachmentDelete },
  { method: 'GET', pattern: '/api/actas/anexos/:aid', access: 'actas', handler: attachmentBlob },
];

