// Vuelos, pasajeros, búsqueda global, dashboard, radar LIM, alertas y sincronización (vuelos/views.py, api/views.py, riesgo/views.py).
import type { MockDb } from '../db/mock-db';
import { Flight, LiveArrival, Passenger, PassengerRow, PassengerSummary, SearchFlightHit, SearchPassengerHit } from '../../domain/models/flights.model';
import { RiskLevel } from '../../domain/models/common.model';
import { CaseDetail, CaseTab, RiskCase, SIMAnnulment } from '../../domain/models/risk.model';
import { SyncJob, SyncModule } from '../../domain/models/platform.model';
import { dateOf, parseFlexibleDate } from '../../shared/utils/dates';
import { compact, fold } from '../../shared/utils/text';
import { flightMatches, flightRank, FlightIndexEntry, passengerMatches, passengerRank, PassengerIndexEntry, queryKind, usableQuery } from '../../domain/rules/search.rules';
import { consolidateContacts } from '../engine/contacts';
import { AIRPORTS, bearing, greatCircle, isPeru } from '../seed/geo';
import { rebuildCases, rescorePassengers } from '../engine/risk-engine';
import { HttpError, MockCtx, paginate, result, RouteDef } from './mock-http';
import { scoreDescription } from '../../domain/rules/score.rules';

const PAGE = 50;

function flightMoment(f: Flight): string | null {
  return f.operationalDate || f.departureTime || f.arrivalTime;
}

/** vuelos/period.py:33-64 — rango inclusivo por fecha de salida (o llegada, fecha, operativa). */
function inPeriod(f: Flight, from: string | null, to: string | null): boolean {
  if (!from && !to) return true;
  const d = dateOf(f.departureTime) ?? dateOf(f.arrivalTime) ?? f.flightDate ?? dateOf(f.operationalDate);
  if (!d) return false;
  let a = from, b = to;
  if (a && b && a > b) [a, b] = [b, a];
  if (a && d < a) return false;
  if (b && d > b) return false;
  return true;
}

function fmtFlight(f: Flight): Flight {
  return f;
}

function flightIndex(ctx: MockCtx): FlightIndexEntry[] {
  return ctx.data.flights.filter((f) => !f.deleted).map((f) => ({
    id: f.id, code: f.flightCode, carrier: f.carrierCode, airline: f.airline, origin: f.originCode, destination: f.destinationCode,
    originCity: f.originCity, destinationCity: f.destinationCity, originCountry: f.originCountry, destinationCountry: f.destinationCountry,
    stamp: new Date(f.departureTime ?? f.operationalDate ?? 0).getTime() || 0,
  }));
}

function passengerIndex(ctx: MockCtx): PassengerIndexEntry[] {
  const flights = new Map(ctx.data.flights.map((f) => [f.id, f]));
  const byPax = new Map<number, { flights: Set<string>; pnrs: Set<string>; routes: [string, string][]; flightIds: Set<number> }>();
  const slot = (id: number) => {
    if (!byPax.has(id)) byPax.set(id, { flights: new Set(), pnrs: new Set(), routes: [], flightIds: new Set() });
    return byPax.get(id)!;
  };
  for (const m of ctx.data.manifests) {
    const s = slot(m.passengerId);
    const f = flights.get(m.flightId);
    s.flightIds.add(m.flightId);
    s.pnrs.add(compact(m.pnr));
    if (f) {
      s.flights.add(compact(f.flightCode));
      s.routes.push([fold(f.originCode), fold(f.destinationCode)]);
    }
  }
  return ctx.data.passengers.map((p) => {
    const s = slot(p.id);
    const f = p.flightId ? flights.get(p.flightId) : undefined;
    if (f) {
      s.flightIds.add(f.id);
      s.flights.add(compact(f.flightCode));
      s.routes.push([fold(f.originCode), fold(f.destinationCode)]);
    }
    s.pnrs.add(compact(p.pnr));
    return {
      id: p.id, fullName: p.fullName, firstName: p.firstName, lastName: p.lastName, nationality: p.nationality, nationalityCode: p.nationalityCode,
      documents: new Set([compact(p.documentNumber)]), pnrs: s.pnrs, flights: s.flights, flightIds: s.flightIds, routes: s.routes,
      emails: p.email ? p.email.split('|').map((x) => x.trim()) : [], phones: p.phone ? [p.phone] : [], score: p.score,
    };
  });
}

function passengerRow(ctx: MockCtx, p: Passenger): PassengerRow {
  const f = p.flightId ? ctx.data.flights.find((x) => x.id === p.flightId) : undefined;
  return {
    id: p.id, fullName: p.fullName, documentType: p.documentType, documentNumber: p.documentNumber, nationality: p.nationality,
    flightCode: f?.flightCode ?? '', pnr: p.pnr, seat: p.seat, riskLevel: p.riskLevel, score: p.score,
  };
}

function periodOf(ctx: MockCtx): { from: string; to: string } {
  const from = parseFlexibleDate(ctx.q('date_from')) ?? ctx.today;
  const to = parseFlexibleDate(ctx.q('date_to')) ?? addOne(from);
  return { from, to };
}
function addOne(iso: string): string {
  const d = new Date(iso + 'T12:00:00Z');
  d.setUTCDate(d.getUTCDate() + 1);
  return d.toISOString().slice(0, 10);
}

function searchAll(ctx: MockCtx) {
  const q = ctx.q('q');
  if (!usableQuery(q)) return { query: q, passengers: [], flights: [], passengerTotal: 0, flightTotal: 0 };
  const kind = queryKind(q);
  const flightIds = new Set<number>();
  if (kind === 'flight' || kind === 'route' || kind === 'airport') {
    for (const f of ctx.data.flights) if (flightMatches({ id: f.id, code: f.flightCode, carrier: f.carrierCode, airline: f.airline, origin: f.originCode, destination: f.destinationCode, originCity: f.originCity, destinationCity: f.destinationCity, originCountry: f.originCountry, destinationCountry: f.destinationCountry, stamp: 0 }, q, new Set())) flightIds.add(f.id);
  }
  const idx = passengerIndex(ctx);
  const paxHits = idx
    .filter((p) => passengerMatches(p, q, flightIds))
    .map((p) => ({ p, r: passengerRank(p, q) }))
    .sort((a, b) => b.r.rank - a.r.rank || b.p.score - a.p.score || b.p.id - a.p.id)
    .slice(0, 12);
  const passengers: SearchPassengerHit[] = paxHits.map(({ p, r }) => {
    const pax = ctx.data.passengers.find((x) => x.id === p.id)!;
    const f = pax.flightId ? ctx.data.flights.find((x) => x.id === pax.flightId) : undefined;
    return {
      id: pax.id, fullName: pax.fullName, documentNumber: pax.documentNumber, documentType: pax.documentType, pnr: pax.pnr,
      nationality: pax.nationality, riskLevel: pax.riskLevel, score: pax.score, flightCode: f?.flightCode ?? '',
      route: f ? `${f.originCode}-${f.destinationCode}` : '', match: r.kind,
    };
  });
  const fIdx = flightIndex(ctx);
  const paxFlightIds = new Set<number>();
  for (const h of paxHits) for (const id of h.p.flightIds) paxFlightIds.add(id);
  const flightHits: SearchFlightHit[] = fIdx
    .filter((f) => flightMatches(f, q, paxFlightIds))
    .map((f) => ({ f, r: flightRank(f, q) }))
    .sort((a, b) => b.r.rank - a.r.rank || b.f.stamp - a.f.stamp)
    .slice(0, 8)
    .map(({ f, r }) => {
      const fl = ctx.data.flights.find((x) => x.id === f.id)!;
      return {
        id: fl.id, flightCode: fl.flightCode, airline: fl.airline, origin: fl.originCode, destination: fl.destinationCode,
        originCity: fl.originCity, destinationCity: fl.destinationCity, riskLevel: fl.riskLevel, passengerCount: fl.passengerCount,
        departureTime: fl.departureTime, match: r.kind,
      };
    });
  return {
    query: q,
    passengers,
    flights: flightHits,
    passengerTotal: paxHits.length,
    flightTotal: flightHits.length,
  };
}

function liveArrivals(ctx: MockCtx) {
  const now = ctx.now.getTime();
  const scope = ctx.q('scope') === 'nacional' ? 'nacional' : 'internacional';
  const limit = Math.min(30, Math.max(1, ctx.int('limit', 15)));
  const lim = AIRPORTS['LIM'];
  const all: LiveArrival[] = [];
  for (const f of ctx.data.flights) {
    if (f.deleted || f.status === 'COMPLETADO' || f.destinationCode !== 'LIM') continue;
    const origin = AIRPORTS[f.originCode];
    if (!origin) continue;
    const dep = f.departureTime ? new Date(f.departureTime).getTime() : null;
    const eta = f.arrivalTime ? new Date(f.arrivalTime).getTime() : dep !== null ? dep + 3 * 3600000 : null;
    if (eta === null) continue;
    if (eta < now - 45 * 60000 || eta > now + 18 * 3600000) continue;
    const nat = isPeru(f.originCode) && isPeru('LIM') ? 'nacional' : 'internacional';
    if (nat !== scope) continue;
    const total = dep !== null ? Math.max(1, eta - dep) : 4 * 3600000;
    const progress = Math.min(0.96, Math.max(0.04, dep !== null ? (now - dep) / total : 0.45));
    const [lng, lat] = greatCircle(origin, lim, progress);
    const [lng2, lat2] = greatCircle(origin, lim, Math.min(1, progress + 0.02));
    const pax = ctx.data.passengers.filter((p) => p.flightId === f.id);
    all.push({
      id: f.id, flight: f.flightCode, airline: f.airline, carrier: f.carrierCode, origin: f.originCode, originName: origin.name,
      originCountry: origin.country, destination: 'LIM', operation: f.operationType, status: f.status, risk: f.riskLevel, scope: nat,
      passengers: f.passengerCount || pax.length, eta: new Date(eta).toISOString(), etd: f.departureTime,
      minutesToLanding: Math.round((eta - now) / 60000), progress, lat, lng, heading: bearing([lng, lat], [lng2, lat2]),
      originLat: origin.lat, originLng: origin.lng, destLat: lim.lat, destLng: lim.lng,
    });
  }
  all.sort((a, b) => (a.minutesToLanding ?? 1e9) - (b.minutesToLanding ?? 1e9));
  const flights = all.slice(0, limit);
  const counts = { internacional: 0, nacional: 0 };
  for (const f of all) counts[f.scope]++;
  return {
    ok: true, generatedAt: new Date(now).toISOString(), scope, hub: lim, limit, count: flights.length, counts,
    stats: { flights: flights.length, passengers: flights.reduce((s, f) => s + f.passengers, 0), highRisk: flights.filter((f) => f.risk === 'ALTO' || f.risk === 'EXTREMO').length, inOperation: flights.filter((f) => f.status === 'EN OPERACIÓN').length },
    flights,
  };
}

function summaryOf(ctx: MockCtx, p: Passenger): PassengerSummary {
  const f = p.flightId ? ctx.data.flights.find((x) => x.id === p.flightId) ?? null : null;
  const contacts = consolidateContacts(ctx.data, p);
  const raw = p.riskLevel.toUpperCase();
  const level = ['EXTREMO', 'ALTO', 'MEDIO', 'BAJO'].includes(raw) ? (raw as RiskLevel) : 'PENDIENTE';
  const scoreValue = p.score || p.scoreDetail.totalScore || null;
  const sameDoc = ctx.data.passengers.filter((x) => x.documentNumber === p.documentNumber && x.id !== p.id);
  const itinerary = [
    ...(f ? [{ passengerId: p.id, flightCode: f.flightCode, route: `${f.originCode} → ${f.destinationCode}`, operationalDate: flightMoment(f), seat: p.seat, pnr: p.pnr, score: p.score, riskLevel: p.riskLevel }] : []),
    ...ctx.data.manifests.filter((m) => m.passengerId === p.id && m.flightId !== f?.id).map((m) => {
      const mf = ctx.data.flights.find((x) => x.id === m.flightId)!;
      return { passengerId: p.id, flightCode: mf.flightCode, route: `${mf.originCode} → ${mf.destinationCode}`, operationalDate: mf.operationalDate, seat: m.seat, pnr: m.pnr, score: m.score, riskLevel: m.riskLevel };
    }),
    ...sameDoc.slice(0, 30).map((x) => {
      const xf = x.flightId ? ctx.data.flights.find((y) => y.id === x.flightId) : undefined;
      return { passengerId: x.id, flightCode: xf?.flightCode ?? '', route: xf ? `${xf.originCode} → ${xf.destinationCode}` : '', operationalDate: xf?.operationalDate ?? null, seat: x.seat, pnr: x.pnr, score: x.score, riskLevel: x.riskLevel };
    }),
  ];
  return {
    passenger: p, flight: f, riskLevel: level, scoreValue, scoreDesc: scoreDescription(scoreValue, level), scoreBar: Math.min(100, (scoreValue ?? 0) * 10),
    factors: p.scoreDetail.factors.length ? p.scoreDetail.factors : [], emails: contacts.emails, phones: contacts.phones,
    contactHistory: contacts.history, itinerary,
    pnr: ctx.data.pnrs.find((r) => r.recordLocator === p.pnr) ?? null,
  };
}

function dashboard(ctx: MockCtx) {
  const pax = ctx.data.passengers;
  const total = pax.length;
  const count = (lvl: RiskLevel) => pax.filter((p) => p.riskLevel === lvl).length;
  const covered = pax.filter((p) => p.score > 0).length;
  const { from, to } = periodOf(ctx);
  const periodFlights = ctx.data.flights.filter((f) => inPeriod(f, from, to));
  const periodPax = pax.filter((p) => {
    const f = p.flightId ? ctx.data.flights.find((x) => x.id === p.flightId) : undefined;
    return f ? inPeriod(f, from, to) : false;
  });
  const natCounts = new Map<string, { label: string; n: number }>();
  for (const p of periodPax) {
    const k = p.nationalityCode || p.nationality;
    const cur = natCounts.get(k) ?? { label: p.nationality, n: 0 };
    cur.n++;
    natCounts.set(k, cur);
  }
  const nationalities = [...natCounts.values()].sort((a, b) => b.n - a.n).slice(0, 6).map((x) => ({ label: x.label, n: x.n, pct: periodPax.length ? Math.round((x.n * 1000) / periodPax.length) / 10 : 0 }));
  const today = ctx.today;
  const dayPax = pax.filter((p) => {
    const f = p.flightId ? ctx.data.flights.find((x) => x.id === p.flightId) : undefined;
    return f && (dateOf(f.operationalDate) ?? dateOf(f.departureTime)) === today && p.score > 0;
  });
  const topPassengers = [...dayPax].sort((a, b) => b.score - a.score).slice(0, 5).map((p) => {
    const f = ctx.data.flights.find((x) => x.id === p.flightId)!;
    return {
      id: p.id, fullName: p.fullName, documentType: p.documentType, documentNumber: p.documentNumber, riskLevel: p.riskLevel, score: p.score,
      factors: p.scoreDetail.factors, flightCode: f.flightCode, route: `${f.originCode} → ${f.destinationCode}`, departure: f.departureTime,
      flightsToday: ctx.data.manifests.filter((m) => m.passengerId === p.id && ctx.data.flights.find((x) => x.id === m.flightId && dateOf(x.operationalDate) === today)).length,
    };
  });
  return {
    period: { from, to },
    kpis: { alto: count('ALTO'), medio: count('MEDIO'), bajo: count('BAJO'), extremo: count('EXTREMO'), total, flights: ctx.data.flights.length, coverage: total ? Math.floor((covered * 100) / total) : 0 },
    lastScore: { statusLabel: 'Completado', records: total },
    nationalities,
    topPassengers,
    operationalDay: today,
    flights: periodFlights.sort((a, b) => (a.departureTime ?? '').localeCompare(b.departureTime ?? '')).slice(0, 10).map(fmtFlight),
    distribution: [
      { label: 'Alto', n: count('ALTO') + count('EXTREMO') },
      { label: 'Medio', n: count('MEDIO') },
      { label: 'Bajo', n: count('BAJO') },
    ],
  };
}

function alerts(ctx: MockCtx) {
  const out: { title: string; detail: string; level: 'ALTO' | 'MEDIO' | 'BAJO'; tag: 'RIESGO' | 'MEDIO' | 'SYNC' | 'PNR' | 'SIM'; href: string; queryParams?: Record<string, string> }[] = [];
  const high = ctx.data.passengers.filter((p) => p.riskLevel === 'ALTO' || p.riskLevel === 'EXTREMO').length;
  const med = ctx.data.passengers.filter((p) => p.riskLevel === 'MEDIO').length;
  if (high) out.push({ title: `${high} pasajeros en riesgo alto/extremo`, detail: 'Priorizar revisión en perfilamiento secundario', level: 'ALTO', tag: 'RIESGO', href: '/vuelos/pasajeros', queryParams: { risk: 'ALTO_EXTREMO' } });
  if (med) out.push({ title: `${med} pasajeros en riesgo medio`, detail: 'Monitoreo operativo recomendado', level: 'MEDIO', tag: 'MEDIO', href: '/vuelos/pasajeros', queryParams: { risk: 'MEDIO' } });
  for (const j of ctx.data.syncJobs.filter((x) => x.status === 'ERROR').slice(0, 3)) out.push({ title: `Fallo de sincronización ${j.moduleLabel}`, detail: j.error.slice(0, 160), level: 'ALTO', tag: 'SYNC', href: '/' });
  const pnrCases = ctx.data.cases.filter((c) => c.caseType.startsWith('CONTACTO')).length;
  if (pnrCases) out.push({ title: `${pnrCases} casos de contactos PNR`, detail: 'Teléfonos o correos compartidos detectados', level: 'MEDIO', tag: 'PNR', href: '/riesgo', queryParams: { tab: 'contactos' } });
  if (ctx.data.sim.length) out.push({ title: `${ctx.data.sim.length} anulaciones SIM cargadas`, detail: 'Disponibles en matriz de casos', level: 'BAJO', tag: 'SIM', href: '/riesgo', queryParams: { tab: 'sim' } });
  return { count: out.length, alerts: out.slice(0, 8) };
}

function casesList(ctx: MockCtx) {
  const tab = (['contactos', 'rutas', 'coincidentes', 'sim'].includes(ctx.q('tab')) ? ctx.q('tab') : 'rutas') as CaseTab;
  const q = fold(ctx.q('q'));
  const nivel = ctx.q('nivel');
  const today = ctx.today;
  const windowFrom = addDaysIso(today, -6);
  const types: Record<CaseTab, string[]> = {
    contactos: ['CONTACTO_TELEFONO', 'CONTACTO_CORREO'],
    rutas: ['RUTA_RECURRENTE'],
    coincidentes: ['VIAJES_COINCIDENTES'],
    sim: [],
  };
  const counts = {
    contactos: ctx.data.cases.filter((c) => types.contactos.includes(c.caseType)).length,
    rutas: ctx.data.cases.filter((c) => types.rutas.includes(c.caseType)).length,
    coincidentes: ctx.data.cases.filter((c) => types.coincidentes.includes(c.caseType) && (c.firstDate ?? '') >= windowFrom).length,
    sim: ctx.data.sim.length,
  };
  if (tab === 'sim') {
    let rows = [...ctx.data.sim];
    if (q) rows = rows.filter((s) => fold(`${s.passengerName} ${s.documentNumber} ${s.postName} ${s.reason}`).includes(q));
    const p = paginate(rows, ctx.int('page', 1), PAGE);
    return { tab, counts, window: { from: windowFrom, to: today }, total: p.total, page: p.page, pages: p.pages, pageSize: PAGE, cases: [] as RiskCase[], sim: p.items as SIMAnnulment[] };
  }
  let rows = ctx.data.cases.filter((c) => types[tab].includes(c.caseType) && (tab !== 'coincidentes' || (c.firstDate ?? '') >= windowFrom));
  if (nivel && nivel !== 'ALL') rows = rows.filter((c) => c.linkLevel === nivel);
  if (q) rows = rows.filter((c) => fold(`${c.sharedData} ${c.passengerName} ${c.passengerNamesRaw} ${c.route} ${c.caseKey} ${c.title}`).includes(q));
  rows.sort((a, b) => b.passengerCount - a.passengerCount || b.occurrences - a.occurrences || b.id - a.id);
  const p = paginate(rows, ctx.int('page', 1), PAGE);
  return { tab, counts, window: { from: windowFrom, to: today }, total: p.total, page: p.page, pages: p.pages, pageSize: PAGE, cases: p.items, sim: [] as SIMAnnulment[] };
}

function addDaysIso(iso: string, n: number): string {
  const d = new Date(iso + 'T12:00:00Z');
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

function caseDetail(ctx: MockCtx, id: number): CaseDetail {
  const c = ctx.data.cases.find((x) => x.id === id);
  if (!c) throw new HttpError(404, 'No se encontró el registro solicitado.');
  const flights = new Map(ctx.data.flights.map((f) => [f.id, f]));
  const mode = c.caseType === 'VIAJES_COINCIDENTES' ? 'vuelo' : 'caso';
  let rows: CaseDetail['rows'];
  if (mode === 'vuelo') {
    rows = ctx.data.passengers
      .filter((p) => c.passengerIds.includes(p.id))
      .map((p) => {
        const f = flights.get(c.flightId ?? -1);
        return { passengerId: p.id, passenger: p.fullName, document: p.documentNumber, nationality: p.nationality, pnr: p.pnr, seat: p.seat, flight: f?.flightCode ?? '', route: f ? `${f.originCode}-${f.destinationCode}` : '', date: f?.departureTime ?? null };
      });
  } else {
    rows = c.contactDetails.map((d) => ({
      passengerId: d.passengerId, passenger: d.passengerName, document: '', nationality: d.nationality, pnr: d.recordLocator,
      seat: '', flight: d.flightCode, route: `${d.origin}-${d.destination}`, date: d.operationalDate,
    }));
  }
  return {
    kind: 'caso', mode, id: c.id, title: c.title, level: c.linkLevel, levelCode: c.linkLevel, summary: c.description, shared: c.sharedData,
    route: c.route, occurrences: c.occurrences, passengers: c.passengerCount, pnr: c.pnrCount, flights: c.flightCount,
    first: c.firstDate, last: c.lastDate, names: c.passengerNamesRaw, key: c.caseKey, rows: rows.slice(0, 2500), rowsTotal: rows.length,
  };
}

function syncStart(ctx: MockCtx) {
  const u = ctx.requireUser();
  if (!ctx.data.users.find((x) => x.id === u.id) || u.role !== 'ADMINISTRADOR' && !u.isSuperuser) {
    throw new HttpError(403, 'Solo el Administrador puede disparar sincronizaciones.');
  }
  const b = ctx.body<{ module?: string; window?: string; label?: string }>();
  const aliases: Record<string, SyncModule> = { ATSG: 'VUELOS', VUELOS_PASAJEROS: 'VUELOS', SCORES: 'SCORE', RIESGO: 'SCORE' };
  const mod = (aliases[(b.module ?? '').toUpperCase()] ?? (b.module ?? '').toUpperCase()) as SyncModule;
  const allowed: SyncModule[] = ['SCORE', 'ENRICH', 'VUELOS', 'CASOS', 'PNR', 'SIM', 'FULL', 'SCORE_ATSG'];
  if (!allowed.includes(mod)) throw new HttpError(400, 'Módulo no permitido', { allowed });
  const existing = ctx.data.syncJobs.find((j) => j.module === mod && (j.status === 'QUEUED' || j.status === 'RUNNING'));
  if (existing) {
    return result({ ...existing, message: `Trabajo #${existing.id} ya estaba en ejecución (${mod}).` }, 202);
  }
  const label = b.label || mod;
  const job: SyncJob = {
    id: ctx.db.nextId('syncJobs'), module: mod, moduleLabel: label, status: 'QUEUED', records: 0, progressCurrent: 0, progressTotal: 1, progressPct: 0,
    error: '', window: b.window === 'hoy' ? 'hoy' : 'hoy_manana', label, queuedAt: new Date().toISOString(), startedAt: null, finishedAt: null,
  };
  ctx.data.syncJobs.push(job);
  ctx.db.touch('syncJobs');
  ctx.audit({ action: 'SINCRONIZACION', module: 'dashboard', summary: `Encoló sincronización ${mod}`, extra: { modulo: mod } });
  runSimulatedJob(ctx.db, job.id);
  return result({ ...job, message: `Trabajo #${job.id} encolado (${mod}, hoy + mañana).` }, 202);
}

/** Simula el worker: avanza el trabajo y aplica el efecto real sobre el seed al terminar. */
function runSimulatedJob(db: MockDb, id: number): void {
  const job = db.data.syncJobs.find((j) => j.id === id);
  if (!job) return;
  setTimeout(() => {
    job.status = 'RUNNING';
    job.startedAt = new Date().toISOString();
    job.progressTotal = Math.max(1, db.data.passengers.length);
    db.touch('syncJobs');
    let cur = 0;
    const timer = setInterval(() => {
      cur = Math.min(job.progressTotal, cur + Math.ceil(job.progressTotal / 6));
      job.progressCurrent = cur;
      job.progressPct = Math.round((cur * 100) / job.progressTotal);
      if (cur >= job.progressTotal) {
        clearInterval(timer);
        if (job.module === 'SCORE') job.records = rescorePassengers(db.data);
        else if (job.module === 'CASOS' || job.module === 'PNR') job.records = rebuildCases(db.data);
        else job.records = db.data.passengers.length;
        job.status = 'SUCCESS';
        job.finishedAt = new Date().toISOString();
        job.progressPct = 100;
        db.touch('syncJobs', 'passengers', 'flights', 'manifests', 'cases');
      }
      db.touch('syncJobs');
    }, 700);
  }, 900);
}

/** El worker real sigue vivo aunque se cierre la página: al arrancar el mock se reanudan los trabajos que quedaron activos. */
export function resumeSyncJobs(db: MockDb): void {
  for (const j of db.data.syncJobs) {
    if (j.status === 'QUEUED' || j.status === 'RUNNING') {
      j.status = 'QUEUED';
      j.progressCurrent = 0;
      j.progressPct = 0;
      runSimulatedJob(db, j.id);
    }
  }
}

function syncStatus(ctx: MockCtx) {
  const u = ctx.requireUser();
  const isAdmin = u.role === 'ADMINISTRADOR' || u.isSuperuser;
  const id = ctx.int('id', 0);
  if (id) {
    if (!isAdmin) throw new HttpError(403, 'No autorizado');
    const j = ctx.data.syncJobs.find((x) => x.id === id);
    if (!j) throw new HttpError(404, 'Trabajo no encontrado');
    return j;
  }
  if (!isAdmin) return { running: false, jobs: [] };
  const jobs = [...ctx.data.syncJobs].sort((a, b) => b.id - a.id).slice(0, 20);
  return { jobs, active: jobs.filter((j) => j.status === 'QUEUED' || j.status === 'RUNNING'), windowDefault: 'hoy_manana', windowLabel: 'Hoy + mañana' };
}

export const FLIGHT_ROUTES: RouteDef[] = [
  { method: 'GET', pattern: '/api/search', access: 'auth', handler: (ctx) => searchAll(ctx) },
  { method: 'GET', pattern: '/api/alerts', access: 'auth', handler: alerts },
  { method: 'GET', pattern: '/api/live-arrivals', access: ['dashboard'], handler: liveArrivals },
  { method: 'GET', pattern: '/api/dashboard', access: ['dashboard'], handler: dashboard },
  {
    method: 'GET', pattern: '/api/vuelos', access: 'vuelos', handler: (ctx) => {
      const q = ctx.q('q');
      const { from, to } = q ? { from: null, to: null } : periodOf(ctx);
      const origin = ctx.q('origin').toUpperCase(), destination = ctx.q('destination').toUpperCase(), airline = fold(ctx.q('airline'));
      const status = ctx.q('status'), operation = ctx.q('operation'), risk = ctx.q('risk');
      const fIdx = flightIndex(ctx);
      const idSet = new Set<number>();
      if (q) {
        const pidx = passengerIndex(ctx);
        const flightIds = new Set(ctx.data.flights.filter((f) => flightMatches({ id: f.id, code: f.flightCode, carrier: f.carrierCode, airline: f.airline, origin: f.originCode, destination: f.destinationCode, originCity: f.originCity, destinationCity: f.destinationCity, originCountry: f.originCountry, destinationCountry: f.destinationCountry, stamp: 0 }, q, new Set())).map((f) => f.id));
        for (const f of fIdx) if (flightMatches(f, q, new Set(pidx.filter((p) => passengerMatches(p, q, flightIds)).flatMap((p) => [...p.flightIds])))) idSet.add(f.id);
        for (const id of flightIds) idSet.add(id);
      }
      let rows = ctx.data.flights.filter((f) => !f.deleted);
      if (q) rows = rows.filter((f) => idSet.has(f.id));
      rows = rows.filter((f) => inPeriod(f, from, to));
      if (origin) rows = rows.filter((f) => f.originCode === origin);
      if (destination) rows = rows.filter((f) => f.destinationCode === destination);
      if (airline) rows = rows.filter((f) => fold(f.airline).includes(airline) || fold(f.carrierCode).includes(airline));
      if (status) rows = rows.filter((f) => f.status === status);
      if (operation) rows = rows.filter((f) => f.operationType === operation);
      if (risk) rows = rows.filter((f) => f.riskLevel === risk);
      rows.sort((a, b) => (q || !from ? (b.departureTime ?? '').localeCompare(a.departureTime ?? '') : (a.departureTime ?? '').localeCompare(b.departureTime ?? '')));
      const p = paginate(rows, ctx.int('page', 1), PAGE);
      return { ...p, items: p.items.map(fmtFlight) };
    },
  },
  {
    method: 'GET', pattern: '/api/vuelos/:id', access: 'vuelos', handler: (ctx) => {
      const id = +ctx.req.params['id'];
      const f = ctx.data.flights.find((x) => x.id === id);
      if (!f) throw new HttpError(404, 'No se pudo cargar el vuelo');
      const pax = ctx.data.passengers.filter((p) => p.flightId === f.id).sort((a, b) => b.score - a.score).map((p) => ({ id: p.id, fullName: p.fullName, documentType: p.documentType, documentNumber: p.documentNumber, nationality: p.nationality, riskLevel: p.riskLevel, score: p.score, seat: p.seat, pnr: p.pnr }));
      return { flight: fmtFlight(f), passengers: pax };
    },
  },
  {
    method: 'GET', pattern: '/api/pasajeros', access: 'pasajeros', handler: (ctx) => {
      const q = ctx.q('q');
      const risk = ctx.q('risk');
      const { from, to } = q ? { from: null, to: null } : periodOf(ctx);
      const flights = new Map(ctx.data.flights.map((f) => [f.id, f]));
      let rows = [...ctx.data.passengers];
      if (q) {
        const flightIds = new Set<number>();
        for (const f of ctx.data.flights) if (flightMatches({ id: f.id, code: f.flightCode, carrier: f.carrierCode, airline: f.airline, origin: f.originCode, destination: f.destinationCode, originCity: f.originCity, destinationCity: f.destinationCity, originCountry: f.originCountry, destinationCountry: f.destinationCountry, stamp: 0 }, q, new Set())) flightIds.add(f.id);
        const idx = passengerIndex(ctx);
        const ids = new Set(idx.filter((p) => passengerMatches(p, q, flightIds)).map((p) => p.id));
        rows = rows.filter((p) => ids.has(p.id));
      } else if (from || to) {
        rows = rows.filter((p) => {
          const f = p.flightId ? flights.get(p.flightId) : undefined;
          return f ? inPeriod(f, from, to) : false;
        });
      }
      if (risk === 'ALTO_EXTREMO') rows = rows.filter((p) => p.riskLevel === 'ALTO' || p.riskLevel === 'EXTREMO');
      else if (risk) rows = rows.filter((p) => p.riskLevel === risk);
      rows.sort((a, b) => b.score - a.score || b.id - a.id);
      const p = paginate(rows, ctx.int('page', 1), PAGE);
      return { ...p, items: p.items.map((x) => passengerRow(ctx, x)) };
    },
  },
  {
    method: 'GET', pattern: '/api/pasajeros/:id/resumen', access: 'pasajeros', handler: (ctx) => {
      const p = ctx.data.passengers.find((x) => x.id === +ctx.req.params['id']);
      if (!p) throw new HttpError(404, 'No se encontró el registro solicitado.');
      ctx.audit({ action: 'CONSULTA', module: 'pasajeros', summary: `Consultó la ficha de ${p.fullName} (${p.documentNumber})`, targetType: 'Pasajero', targetId: String(p.id), targetLabel: p.fullName, extra: { pnr: p.pnr, riesgo: p.riskLevel } });
      return summaryOf(ctx, p);
    },
  },
  {
    method: 'GET', pattern: '/api/pasajeros/:id/ficha', access: 'pasajeros', handler: (ctx) => {
      const p = ctx.data.passengers.find((x) => x.id === +ctx.req.params['id']);
      if (!p) throw new HttpError(404, 'No se encontró el registro solicitado.');
      return { passenger: p, flight: p.flightId ? ctx.data.flights.find((f) => f.id === p.flightId) ?? null : null, factors: p.scoreDetail.factors };
    },
  },
  { method: 'GET', pattern: '/api/riesgo/casos', access: 'casos_riesgo', handler: casesList },
  { method: 'GET', pattern: '/api/riesgo/casos/:id', access: 'casos_riesgo', handler: (ctx) => caseDetail(ctx, +ctx.req.params['id']) },
  {
    method: 'GET', pattern: '/api/riesgo/sim/:id', access: 'casos_riesgo', handler: (ctx) => {
      const s = ctx.data.sim.find((x) => x.id === +ctx.req.params['id']);
      if (!s) throw new HttpError(404, 'No se encontró el registro solicitado.');
      return s;
    },
  },
  { method: 'GET', pattern: '/api/sync/jobs', access: 'auth', handler: syncStatus },
  { method: 'POST', pattern: '/api/sync/jobs', access: 'auth', handler: syncStart },
];

