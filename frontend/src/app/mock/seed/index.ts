// Ensamblado del seed determinista del backend simulado.
import { RoleCode, RoleModuleAccess, UserAdminEvent, UserRecord } from '../../domain/models/access.model';
import { ActaAttachment, ActaCorrection, ActaForm, ActaStaffMember, FinalResult, SecondaryActa } from '../../domain/models/actas.model';
import { AuditEvent, SyncJob } from '../../domain/models/platform.model';
import { MODULE_KEYS, ROLE_DEFINITIONS, defaultModulesForRole, roleLabel } from '../../domain/rules/access.rules';
import { actaPassengerName, actaRoute, emptyActaForm, newValidationCode, officialNumber, recommendationFor, serializeImpediments } from '../../domain/rules/acta.rules';
import { addDays, limaDate, limaInstant } from '../../shared/utils/dates';
import { MockData } from '../db/mock-db';
import { passengerPrefill } from '../engine/acta-prefill';
import { consolidateContacts } from '../engine/contacts';
import { rebuildCases, rescorePassengers } from '../engine/risk-engine';
import { DEMO_PASSWORD, STAFF_API, STAFF_PCM } from './catalogs';
import { seedFlights } from './flights.seed';
import { minimalPdf, samplePng } from './files';
import { seedAtenas, seedCampo, seedEscritorio, seedEstandar } from './operations.seed';
import { Rng } from './rng';

export interface SeedResult {
  data: MockData;
  blobs: { id: string; blob: Blob }[];
}

const DEMO_USERS: [string, RoleCode, string, string, Partial<UserRecord>?][] = [
  ['admin', 'ADMINISTRADOR', 'Rosa Elena', 'Quispe Huamán', { cip: '10001', office: 'OTIC - Administración' }],
  ['inspector.api', 'INSPECTOR_API', 'Iván', 'Torres Medina', { cip: '20431', office: 'Sala API' }],
  ['coord.sala', 'COORDINADOR_SALA_API', 'Patricia', 'Gamarra León', { cip: '20117', office: 'Sala API' }],
  ['inspector.aijch', 'INSPECTOR_AIJCH', 'Marco', 'Salas Vera', { cip: '30552', office: 'AIJCH' }],
  ['atenas', 'GRUPO_ATENAS', 'Lucía', 'Paz Rojas', { office: 'Red Atenas' }],
  ['campo', 'EQUIPO_CAMPO', 'Jorge', 'Cano Melgar', { office: 'Equipo de Campo' }],
  ['analista.scm', 'ANALISTA_SCM', 'Daniela', 'Ortiz Ramos', { office: 'SCM' }],
  ['directivo', 'DIRECTIVO', 'Alfredo', 'Benavente Ruiz', { office: 'Dirección' }],
  ['inactivo', 'INSPECTOR_API', 'Sergio', 'Nolasco Paredes', { isActive: false, office: 'Sala API' }],
  ['nuevo', 'INSPECTOR_AIJCH', 'Karen', 'Vílchez Soto', { mustChangePassword: true, office: 'AIJCH' }],
];

function seedUsers(now: string): UserRecord[] {
  return DEMO_USERS.map(([username, role, firstName, lastName, extra], i) => ({
    id: i + 1, username, firstName, lastName, fullName: `${firstName} ${lastName}`,
    email: `${username.replace('.', '_')}@migraciones-demo.test`, isActive: true, isSuperuser: false, lastLogin: null,
    dateJoined: limaInstant(addDays(limaDate(), -120), 9), role, roleLabel: roleLabel(role), cip: '',
    positionTitle: ROLE_DEFINITIONS.find((r) => r.code === role)!.defaultTitle, phone: `9${String(10000000 + i * 7311).slice(0, 8)}`,
    office: '', notes: '', mustChangePassword: false, updatedAt: now, password: DEMO_PASSWORD, ...extra,
  }));
}

/** usuarios/models.py:78-98 — ensure_role_access_matrix con los valores por defecto. */
export function defaultMatrix(now: string): RoleModuleAccess[] {
  const rows: RoleModuleAccess[] = [];
  for (const r of ROLE_DEFINITIONS) {
    if (r.code === 'ADMINISTRADOR') continue;
    const allowed = new Set(defaultModulesForRole(r.code));
    for (const key of MODULE_KEYS) {
      rows.push({ role: r.code, moduleKey: key, allowed: key === 'usuarios' || key === 'auditoria' ? false : key === 'dashboard' ? true : allowed.has(key), updatedAt: now });
    }
  }
  return rows;
}

const REASONS = ['TURISMO', 'TRABAJO', 'NEGOCIOS', 'FAMILIAR', 'ESTUDIOS'];

function interviewAnswers(rng: Rng, risk: boolean): Partial<ActaForm> {
  return {
    operationalGroup: rng.pick(['GRUPO A', 'GRUPO B', 'GRUPO C', 'GRUPO D']), shift: rng.pick(['MAÑANA', 'NOCHE']),
    operator: rng.pick(STAFF_API), inspector: rng.pick(STAFF_PCM.slice(1)), inspectorModule: `MÓDULO ${rng.int(1, 18)}`,
    civil: rng.pick(['SOLTERO', 'CASADO']), reason: rng.pick(REASONS), reasonDetail: 'Visita declarada a familiares y lugares turísticos de Lima.',
    stay: `${rng.int(3, 30)} DÍAS`, city: 'LIMA', address: `JR. DEMO ${rng.int(100, 999)}, MIRAFLORES`, occupation: rng.pick(['COMERCIANTE', 'INGENIERO', 'ESTUDIANTE', 'INDEPENDIENTE']),
    company: 'INDEPENDIENTE', income: `${rng.int(400, 3000)} USD`, fundType: 'EFECTIVO', fundAmount: `${rng.int(300, 2500)}`, currency: 'USD',
    returnTicket: risk ? 'NO' : 'SI', returnDate: risk ? '' : addDays(limaDate(), rng.int(5, 25)),
    xPassenger: 'Manifiesta viajar por turismo y no presenta reserva de hotel.', xPcm: 'Respuestas inconsistentes sobre el itinerario.',
    justification: risk ? 'NO JUSTIFICA LA ACTIVIDAD QUE REALIZARÁ EN EL PERÚ' : '',
    apiResult: risk ? 'PERSONA DE RIESGO' : 'PERSONA SIN RIESGO', request: rng.pick(['ESCRITORIO', 'ESTÁNDAR (CAMPO)', 'PCM - AIJCH', 'HIT']),
    validacionAdmitido: risk ? 'NO ADMITIDO' : 'ADMITIDO', observaciones: risk ? 'Se dispone el reembarque al país de procedencia.' : '',
  };
}

function seedActas(rng: Rng, data: MockData, now: Date): { actas: SecondaryActa[]; attachments: ActaAttachment[]; corrections: ActaCorrection[]; lastSeq: number; blobs: SeedResult['blobs'] } {
  const today = limaDate(now);
  const year = +today.slice(0, 4);
  const flights = new Map(data.flights.map((f) => [f.id, f]));
  const candidates = [...data.passengers].sort((a, b) => b.score - a.score).slice(0, 26);
  const actas: SecondaryActa[] = [];
  const attachments: ActaAttachment[] = [];
  const corrections: ActaCorrection[] = [];
  const blobs: SeedResult['blobs'] = [];
  let seq = 3238;
  const users = data.users;
  candidates.forEach((p, i) => {
    const f = p.flightId ? flights.get(p.flightId) ?? null : null;
    const contacts = consolidateContacts(data, p);
    const risk = rng.chance(0.55);
    const created = limaInstant(addDays(today, -Math.floor(i / 2)), rng.int(6, 22), rng.int(0, 59));
    const form: ActaForm = { ...emptyActaForm(created.slice(0, 10), '10:30'), ...passengerPrefill(p, f, contacts.history, contacts.emails, contacts.phones), ...interviewAnswers(rng, risk) };
    form.date = limaDate(new Date(created));
    form.time = `${String(rng.int(6, 22)).padStart(2, '0')}:${String(rng.int(0, 59)).padStart(2, '0')}`;
    if (risk) Object.assign(form, serializeImpediments([{ code: rng.pick(['48.1.g', '48.1.h', '48.1.e']), label: '' }]));
    form.recommendation = recommendationFor(form.validacionAdmitido);
    form.signApiName = form.operator;
    form.signPcmName = form.inspector;
    form.inspectorConfirm = form.inspector;
    form.inspectorModuleConfirm = form.inspectorModule;
    const draft = i < 6;
    const id = crypto.randomUUID();
    const draftId = `BOR-${form.date.replace(/-/g, '')}-${rng.letters(3)}${rng.digits(3)}`;
    let number = draftId;
    let issuedAt: string | null = null;
    if (!draft) {
      if (i === 24) number = officialNumber(3150, 2026);
      else if (i === 25) number = 'ACTA-20260310-7F2A';
      else number = officialNumber(++seq, year);
      issuedAt = new Date(new Date(created).getTime() + rng.int(20, 90) * 60000).toISOString();
      form.actaNo = number;
      form.status = 'EMITIDA';
    } else {
      form.actaNo = draftId;
    }
    const creator = users[i % 3 === 0 ? 2 : 1];
    actas.push({
      id, submissionKey: draftId, actaNumber: number, draftId, status: draft ? 'BORRADOR' : 'EMITIDA', pdfFormat: 'reducida',
      inspectorName: form.inspector, inspectorBadge: '', operatorName: form.operator,
      location: 'Aeropuerto Internacional Jorge Chávez - Sala de Gestión de Riesgo', passengerId: p.id, passengerName: actaPassengerName(form, false),
      passengerDocument: form.docNo || 'S/N', passengerNationality: form.nationality || 'ND', flightCode: form.flight || 'S/N', route: actaRoute(form),
      interventionReason: form.reasonDetail || form.reason || 'Perfilamiento secundario', riskEvaluation: form.finalRisk || 'ALTO',
      evidenceNotes: form.xPassenger, interviewSummary: form.reasonDetail, finalResult: (form.apiResult || 'PERSONA SIN RIESGO') as FinalResult, form,
      meta: { passengerId: p.id, atsgId: p.atsgId, userId: creator.id, username: creator.username, manualBlank: false, contactHistory: contacts.history, riskAtsg: p.riskLevel, riskScore: p.score, riskAlert: form.riskAlertText },
      createdById: creator.id, createdByName: creator.fullName, validationCode: newValidationCode(() => rng.next()), issuedAt, createdAt: created,
      updatedAt: issuedAt ?? created,
    });
    // Expedientes: algunos completos (firmada + evidencias), otros parciales.
    if (!draft && (i % 4 === 0 || i === 7)) {
      const signedId = crypto.randomUUID();
      const pdf = minimalPdf([`ACTA FIRMADA ${number}`, `Pasajero: ${actaPassengerName(form, false)}`, 'Sello de recepción - documento de demostración']);
      blobs.push({ id: signedId, blob: pdf });
      attachments.push({ id: signedId, actaId: id, kind: 'signed', kindLabel: 'Acta firmada (PDF)', name: `acta-firmada-${number}.pdf`, description: `acta-firmada-${number}`, contentType: 'application/pdf', size: pdf.size, source: 'ARCHIVO', uploadedBy: creator.username, createdAt: issuedAt! });
      if (i !== 7) {
        const evId = crypto.randomUUID();
        const png = samplePng();
        blobs.push({ id: evId, blob: png });
        attachments.push({ id: evId, actaId: id, kind: 'evidence', kindLabel: 'Evidencia / anexo', name: 'evidencia-documento.png', description: 'evidencia-documento', contentType: 'image/png', size: png.size, source: 'ARCHIVO', uploadedBy: creator.username, createdAt: issuedAt! });
      }
    }
    if (!draft && i === 9) {
      corrections.push({
        id: crypto.randomUUID(), actaId: id, editorUsername: 'coord.sala', editorName: 'Patricia Gamarra León', editorRole: 'COORDINADOR_SALA_API',
        editorRoleLabel: 'Coordinador SALA API', reason: 'Se corrige el módulo PCM porque el pasajero fue atendido en otro módulo según el registro.',
        changes: [{ field: 'inspectorModule', label: 'Módulo PCM', before: 'MÓDULO 3', after: form.inspectorModule }], createdAt: new Date(new Date(issuedAt!).getTime() + 3600000).toISOString(),
      });
    }
  });
  return { actas, attachments, corrections, lastSeq: seq, blobs };
}

function seedAudit(rng: Rng, users: UserRecord[], now: Date): AuditEvent[] {
  const events: AuditEvent[] = [];
  const today = limaDate(now);
  const actions: [AuditEvent['action'], string, string, string][] = [
    ['LOGIN', 'cuenta', 'POST', '/login'], ['CONSULTA', 'dashboard', 'GET', '/'], ['CONSULTA', 'vuelos', 'GET', '/vuelos'],
    ['BUSQUEDA', 'pasajeros', 'GET', '/vuelos/pasajeros'], ['CONSULTA', 'casos_riesgo', 'GET', '/riesgo'], ['CONSULTA', 'actas', 'GET', '/actas'],
    ['LOGOUT', 'cuenta', 'GET', '/logout'],
  ];
  for (let i = 0; i < 90; i++) {
    const u = rng.pick(users.filter((x) => x.isActive));
    const [action, module, method, path] = rng.pick(actions);
    const at = limaInstant(addDays(today, -rng.int(0, 10)), rng.int(6, 22), rng.int(0, 59));
    const summary = action === 'LOGIN' ? `Inicio de sesión de ${u.username}` : action === 'LOGOUT' ? `Cerró sesión (${u.username})` : action === 'BUSQUEDA' ? 'Abrió el padrón de pasajeros · criterio «GARCIA»' : 'Abrió el tablero principal';
    events.push({
      id: i + 1, createdAt: at, actorUsername: u.username, actorName: u.fullName, actorRole: u.role, action, module, method, path, statusCode: 200,
      ipAddress: `10.20.${rng.int(1, 9)}.${rng.int(10, 250)}`, targetType: '', targetId: '', targetLabel: '', summary,
      queryText: action === 'BUSQUEDA' ? 'GARCIA' : '', extra: { perfil: u.roleLabel },
    });
  }
  events.push({ id: 91, createdAt: limaInstant(today, 7, 5), actorUsername: 'jperez', actorName: '', actorRole: '', action: 'LOGIN_FALLIDO', module: 'cuenta', method: 'POST', path: '/login', statusCode: 200, ipAddress: '10.20.3.44', targetType: 'Usuario', targetId: '', targetLabel: 'jperez', summary: 'Intento fallido de acceso para jperez', queryText: '', extra: {} });
  events.push({ id: 92, createdAt: limaInstant(today, 8, 12), actorUsername: 'atenas', actorName: 'Lucía Paz Rojas', actorRole: 'GRUPO_ATENAS', action: 'ACCESO_DENEGADO', module: 'vuelos', method: 'GET', path: '/vuelos', statusCode: 302, ipAddress: '10.20.4.18', targetType: '', targetId: '', targetLabel: '', summary: 'Intento de acceso a un módulo no autorizado', queryText: '', extra: { perfil: 'Grupo Atenas' } });
  return events.sort((a, b) => a.createdAt.localeCompare(b.createdAt)).map((e, i) => ({ ...e, id: i + 1 }));
}

function seedSync(now: Date, passengers: number, flights: number): SyncJob[] {
  const t = (h: number) => new Date(now.getTime() - h * 3600000).toISOString();
  const job = (id: number, module: SyncJob['module'], label: string, status: SyncJob['status'], records: number, h: number, error = ''): SyncJob => ({
    id, module, moduleLabel: label, status, records, progressCurrent: records, progressTotal: records, progressPct: 100, error, window: 'hoy_manana',
    label, queuedAt: t(h), startedAt: t(h), finishedAt: t(h - 0.05),
  });
  return [
    job(1, 'SIM', 'Movimientos SIM', 'ERROR', 0, 20, 'No se pudo conectar con el servidor SIM (tiempo de espera agotado).'),
    job(2, 'VUELOS', 'Vuelos y pasajeros ATSG', 'SUCCESS', flights, 3),
    job(3, 'SCORE', 'Cálculo de scores', 'SUCCESS', passengers, 2),
  ];
}

/** Los registros sembrados de "hoy" no pueden tener marcas de tiempo posteriores al instante de generación. */
function clampToNow(data: MockData, now: Date): void {
  const limit = now.toISOString();
  const cap = (v: string | null): string | null => (v && v > limit ? limit : v);
  for (const a of data.actas) {
    a.createdAt = cap(a.createdAt) ?? a.createdAt;
    a.updatedAt = cap(a.updatedAt) ?? a.updatedAt;
    a.issuedAt = cap(a.issuedAt);
  }
  for (const e of data.audit) e.createdAt = cap(e.createdAt) ?? e.createdAt;
  for (const r of data.atenas) {
    r.created_at = cap(r.created_at) ?? r.created_at;
    r.updated_at = cap(r.updated_at) ?? r.updated_at;
  }
  for (const r of data.campo) {
    r.created_at = cap(r.created_at) ?? r.created_at;
    r.updated_at = cap(r.updated_at) ?? r.updated_at;
  }
  for (const b of data.escBatches) {
    b.createdAt = cap(b.createdAt) ?? b.createdAt;
    b.updatedAt = cap(b.updatedAt) ?? b.updatedAt;
  }
  for (const b of data.estBatches) {
    b.createdAt = cap(b.createdAt) ?? b.createdAt;
    b.updatedAt = cap(b.updatedAt) ?? b.updatedAt;
  }
  for (const c of data.corrections) c.createdAt = cap(c.createdAt) ?? c.createdAt;
  for (const t of data.attachments) t.createdAt = cap(t.createdAt) ?? t.createdAt;
}

export async function buildSeed(now = new Date()): Promise<SeedResult> {
  const rng = new Rng(20261127);
  const nowIso = now.toISOString();
  const today = limaDate(now);
  const fs = seedFlights(rng, now);
  const users = seedUsers(nowIso);
  const data: MockData = {
    users, roleAccess: defaultMatrix(nowIso), sessions: [], flights: fs.flights, passengers: fs.passengers, manifests: fs.manifests,
    pnrs: fs.pnrs, contacts: fs.contacts, cases: [], sim: fs.sim, actas: [], actaSeq: [], attachments: [], corrections: [], staff: [],
    atenas: [], campo: [], escBatches: [], escRows: [], estBatches: [], estRows: [], audit: [], adminEvents: [], syncJobs: [], seq: {},
  };
  rescorePassengers(data);
  rebuildCases(data);
  const flightMap = new Map(data.flights.map((f) => [f.id, f]));
  data.atenas = seedAtenas(rng, data.passengers, today);
  data.campo = seedCampo(rng, data.passengers, today);
  const esc = seedEscritorio(rng, data.passengers, flightMap, today);
  data.escBatches = esc.batches;
  data.escRows = esc.rows;
  const est = seedEstandar(rng, data.passengers, data.flights, today);
  data.estBatches = est.batches;
  data.estRows = est.rows;
  const staff: ActaStaffMember[] = [
    ...STAFF_PCM.map((name, i) => ({ id: i + 1, name, role: 'INSPECTOR_PCM' as const, active: true })),
    ...STAFF_API.map((name, i) => ({ id: STAFF_PCM.length + i + 1, name, role: 'OPERADOR_API' as const, active: true })),
  ];
  data.staff = staff;
  const ac = seedActas(rng, data, now);
  data.actas = ac.actas;
  data.attachments = ac.attachments;
  data.corrections = ac.corrections;
  data.actaSeq = [{ year: +today.slice(0, 4), lastValue: ac.lastSeq }];
  data.audit = seedAudit(rng, users, now);
  data.adminEvents = users.slice(1).map((u, i): UserAdminEvent => ({
    id: i + 1, action: 'ALTA', actionLabel: 'Alta', detail: `Se dio de alta el usuario ${u.username} con perfil ${u.roleLabel}.`, actor: 'admin', target: u.username,
    createdAt: limaInstant(addDays(today, -90 + i), 10),
  }));
  data.syncJobs = seedSync(now, data.passengers.length, data.flights.length);
  clampToNow(data, now);
  data.seq = {
    users: users.length, flights: data.flights.length, passengers: data.passengers.length, atenas: data.atenas.length, campo: data.campo.length,
    escBatches: data.escBatches.length, escRows: data.escRows.length, estBatches: data.estBatches.length, estRows: data.estRows.length,
    audit: data.audit.length, adminEvents: data.adminEvents.length, syncJobs: data.syncJobs.length, staff: staff.length, cases: data.cases.length,
  };
  return { data, blobs: ac.blobs };
}
