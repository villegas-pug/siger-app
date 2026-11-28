// Motor de riesgo del backend simulado: score de pasajeros y generación de casos (riesgo/services.py, core/importers.py, sql/casos_rutas.sql).
import { Flight, Passenger } from '../../domain/models/flights.model';
import { LinkLevel } from '../../domain/models/common.model';
import { CaseContactDetail, RiskCase } from '../../domain/models/risk.model';
import { riskLevelForScore, scorePassenger } from '../../domain/rules/score.rules';
import { ageAt, dateOf, limaDate } from '../../shared/utils/dates';
import { MockData } from '../db/mock-db';
import { isPeru } from '../seed/geo';

export function personKey(p: Passenger): string {
  if (p.documentNumber && !['S/N', 'SN', 'ND', '-'].includes(p.documentNumber.toUpperCase())) return `doc:${p.documentNumber.toUpperCase()}`;
  if (p.atsgId) return `atsg:${p.atsgId}`;
  return `id:${p.id}`;
}

function flightMoment(f: Flight): string | null {
  return f.operationalDate || f.departureTime || f.arrivalTime;
}

/** services.py:142-220 — vuelos distintos con llegada a Perú en los últimos 29 días. */
export function computeIngresos(data: MockData, now = new Date()): Map<string, number> {
  const since = now.getTime() - 29 * 86400000;
  const flights = new Map(data.flights.map((f) => [f.id, f]));
  const byPerson = new Map<string, Set<number>>();
  for (const p of data.passengers) {
    const f = p.flightId ? flights.get(p.flightId) : undefined;
    if (!f || f.deleted) continue;
    if (!(f.destinationCountry === 'PE' || f.destinationCode === 'LIM')) continue;
    const m = flightMoment(f);
    if (!m) continue;
    const t = new Date(m).getTime();
    if (t < since || t > now.getTime()) continue;
    const k = personKey(p);
    if (!byPerson.has(k)) byPerson.set(k, new Set());
    byPerson.get(k)!.add(f.id);
  }
  return new Map([...byPerson].map(([k, s]) => [k, s.size]));
}

/** Calcula el score de todos (o solo los pendientes) y promueve vuelos a ALTO. Devuelve los registros procesados. */
export function rescorePassengers(data: MockData, opts: { onlyMissing?: boolean } = {}): number {
  const flights = new Map(data.flights.map((f) => [f.id, f]));
  const ingresos = computeIngresos(data);
  let count = 0;
  for (const p of data.passengers) {
    if (opts.onlyMissing && p.score > 0) continue;
    const f = p.flightId ? flights.get(p.flightId) ?? null : null;
    const age = p.ageAtTravel ?? ageAt(p.birthDate, dateOf(f ? flightMoment(f) : null) ?? limaDate());
    const res = scorePassenger({
      ingresos30d: ingresos.get(personKey(p)) ?? 0,
      nationalityCode: p.nationalityCode,
      nationality: p.nationality,
      flightPassengerCount: f ? f.passengerCount : null,
      formOfPayment: p.formOfPayment,
      pnr: p.pnr,
      operationalDate: f ? flightMoment(f) : null,
      bookedAt: p.bookedAt,
      age,
      isOneWay: p.isOneWay,
      hasAtsgHit: false,
      simAlertState: p.simAlertState,
      carrier: f ? f.carrierCode || f.airline : null,
    });
    p.ingresosPeru30d = ingresos.get(personKey(p)) ?? 0;
    p.score = res.total;
    // EXTREMO solo proviene del nivel oficial ATSG importado; el motor local no lo rebaja.
    p.riskLevel = p.riskLevel === 'EXTREMO' ? 'EXTREMO' : res.level;
    p.scoreDetail = { ...p.scoreDetail, factors: res.factors, totalScore: res.total, hitCount: p.simAlertState ? 1 : 0 };
    count++;
  }
  const byId = new Map(data.passengers.map((p) => [p.id, p]));
  const levelsByFlight = new Map<number, string[]>();
  for (const p of data.passengers) {
    if (!p.flightId) continue;
    if (!levelsByFlight.has(p.flightId)) levelsByFlight.set(p.flightId, []);
    levelsByFlight.get(p.flightId)!.push(p.riskLevel);
  }
  for (const m of data.manifests) {
    const p = byId.get(m.passengerId);
    if (p) {
      m.score = p.score;
      m.riskLevel = p.riskLevel;
    }
  }
  for (const f of data.flights) {
    const levels = levelsByFlight.get(f.id) ?? [];
    if (f.riskLevel === 'EXTREMO') continue;
    if (levels.includes('EXTREMO')) f.riskLevel = 'EXTREMO';
    else if (levels.includes('ALTO')) f.riskLevel = 'ALTO';
    else if (f.riskLevel !== 'ALTO') f.riskLevel = levels.includes('MEDIO') ? 'MEDIO' : 'BAJO';
  }
  return count;
}

function detail(p: Passenger, f: Flight | undefined): CaseContactDetail {
  return {
    passengerId: p.id,
    passengerName: p.fullName,
    nationality: p.nationality,
    recordLocator: p.pnr,
    flightId: f?.id ?? 0,
    flightCode: f?.flightCode ?? '',
    origin: f?.originCode ?? '',
    destination: f?.destinationCode ?? '',
    operationalDate: f ? flightMoment(f) : null,
  };
}

function minMax(dates: (string | null)[]): [string | null, string | null] {
  const ds = dates.filter((d): d is string => !!d).sort();
  return [ds[0] ?? null, ds[ds.length - 1] ?? null];
}

/** Regenera los casos de contactos, rutas recurrentes y viajes coincidentes. Devuelve la cantidad de casos. */
export function rebuildCases(data: MockData): number {
  const flights = new Map(data.flights.map((f) => [f.id, f]));
  const passengers = new Map(data.passengers.map((p) => [p.id, p]));
  const cases: RiskCase[] = [];
  let id = 1;
  const base = (): Omit<RiskCase, 'caseType' | 'caseKey' | 'title' | 'sharedData' | 'linkLevel'> => ({
    id: id++, description: '', occurrences: 0, passengerCount: 0, pnrCount: 0, flightCount: 0, route: '', firstDate: null,
    lastDate: null, passengerName: '', passengerNamesRaw: '', passengerIds: [], flightId: null, contactDetails: [], source: 'ATSG',
  });

  // Contactos compartidos por ≥2 pasajeros distintos → ALTO (importers.py:502-581).
  const byContact = new Map<string, { type: 'TELEFONO' | 'CORREO'; value: string; rows: { p: Passenger; f?: Flight; pnr: string }[] }>();
  for (const c of data.contacts) {
    const p = passengers.get(c.passengerId);
    if (!p) continue;
    const key = `${c.contactType}:${c.contactValue.toUpperCase()}`;
    if (!byContact.has(key)) byContact.set(key, { type: c.contactType, value: c.contactValue, rows: [] });
    byContact.get(key)!.rows.push({ p, f: flights.get(c.flightId), pnr: c.recordLocator });
  }
  for (const [key, g] of byContact) {
    const persons = new Set(g.rows.map((r) => personKey(r.p)));
    if (persons.size < 2) continue;
    const combos = new Set(g.rows.map((r) => `${r.p.id}|${r.pnr}|${r.f?.id}`));
    const names = [...new Set(g.rows.map((r) => r.p.fullName))];
    const routes = [...new Set(g.rows.map((r) => (r.f ? `${r.f.originCode}-${r.f.destinationCode}` : '')).filter(Boolean))];
    const [first, last] = minMax(g.rows.map((r) => (r.f ? flightMoment(r.f) : null)));
    cases.push({
      ...base(),
      caseType: g.type === 'TELEFONO' ? 'CONTACTO_TELEFONO' : 'CONTACTO_CORREO',
      caseKey: key,
      title: g.type === 'TELEFONO' ? 'Teléfono PNR compartido' : 'Correo PNR compartido',
      sharedData: g.value,
      linkLevel: 'ALTO',
      occurrences: combos.size,
      passengerCount: persons.size,
      pnrCount: new Set(g.rows.map((r) => r.pnr)).size,
      flightCount: new Set(g.rows.map((r) => r.f?.id)).size,
      route: routes.join(', '),
      firstDate: first,
      lastDate: last,
      passengerName: names[0],
      passengerNamesRaw: names.join(' | '),
      passengerIds: [...new Set(g.rows.map((r) => r.p.id))],
      contactDetails: g.rows.map((r) => detail(r.p, r.f)),
      description: `Dato compartido por ${persons.size} pasajeros en ${combos.size} registros.`,
    });
  }

  // Rutas recurrentes: misma persona y mismo O-D con ≥2 vuelos distintos (casos_rutas.sql).
  const byRoute = new Map<string, { p: Passenger; f: Flight }[]>();
  for (const p of data.passengers) {
    if (p.passengerType !== 'PAX' || !p.flightId) continue;
    const f = flights.get(p.flightId);
    if (!f) continue;
    const key = `${personKey(p)}|${f.originCode}|${f.destinationCode}`;
    if (!byRoute.has(key)) byRoute.set(key, []);
    byRoute.get(key)!.push({ p, f });
  }
  for (const rows of byRoute.values()) {
    const fl = new Set(rows.map((r) => r.f.id));
    if (fl.size < 2) continue;
    const n = fl.size;
    const level: LinkLevel = n >= 7 ? 'PRIORITARIO' : n >= 4 ? 'RELEVANTE' : 'INFORMATIVO';
    const p = rows[0].p;
    const od = `${rows[0].f.originCode}-${rows[0].f.destinationCode}`;
    const [first, last] = minMax(rows.map((r) => flightMoment(r.f)));
    cases.push({
      ...base(),
      caseType: 'RUTA_RECURRENTE',
      caseKey: `RUTA:${p.atsgId}:${rows[0].f.originCode}:${rows[0].f.destinationCode}`,
      title: 'Ruta recurrente (30 días)',
      sharedData: od,
      linkLevel: level,
      occurrences: n,
      passengerCount: 1,
      pnrCount: new Set(rows.map((r) => r.p.pnr)).size,
      flightCount: n,
      route: od,
      firstDate: first,
      lastDate: last,
      passengerName: p.fullName,
      passengerNamesRaw: p.fullName,
      passengerIds: [...new Set(rows.map((r) => r.p.id))],
      contactDetails: rows.map((r) => detail(r.p, r.f)),
    });
  }

  // Viajes coincidentes: vuelos con ≥2 manifiestos → INFORMATIVO (importers.py:584-638).
  const byFlight = new Map<number, Passenger[]>();
  for (const m of data.manifests) {
    const p = passengers.get(m.passengerId);
    if (!p) continue;
    if (!byFlight.has(m.flightId)) byFlight.set(m.flightId, []);
    byFlight.get(m.flightId)!.push(p);
  }
  for (const [fid, pax] of byFlight) {
    const f = flights.get(fid);
    if (!f || pax.length < 2) continue;
    const date = dateOf(flightMoment(f)) ?? '';
    cases.push({
      ...base(),
      caseType: 'VIAJES_COINCIDENTES',
      caseKey: `VUELO:${f.atsgId}:${date}`,
      title: 'Viajes coincidentes',
      sharedData: `${f.flightCode} | ${f.originCode}-${f.destinationCode}`,
      linkLevel: 'INFORMATIVO',
      occurrences: pax.length,
      passengerCount: pax.length,
      pnrCount: new Set(pax.map((p) => p.pnr)).size,
      flightCount: 1,
      route: `${f.originCode}-${f.destinationCode}`,
      firstDate: f.departureTime,
      lastDate: f.arrivalTime,
      passengerName: pax[0].fullName,
      passengerNamesRaw: pax.map((p) => p.fullName).join(' | '),
      passengerIds: pax.map((p) => p.id),
      flightId: f.id,
      contactDetails: [],
    });
  }
  data.cases = cases;
  return cases.length;
}

export function levelForScore(n: number) {
  return riskLevelForScore(n);
}

export function isPeruFlightArrival(f: Flight): boolean {
  return isPeru(f.destinationCode);
}
