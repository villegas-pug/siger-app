// Seed de vuelos, pasajeros, manifiestos, PNR, contactos y anulaciones SIM (datos ficticios).
import { RiskLevel } from '../../domain/models/common.model';
import { Flight, Passenger, PassengerManifest, PnrContact, PnrRecord, Sex } from '../../domain/models/flights.model';
import { SIMAnnulment } from '../../domain/models/risk.model';
import { addDays, limaDate, limaInstant } from '../../shared/utils/dates';
import { AIRLINES, NATIONALITIES, NatDef, ROUTES } from './catalogs';
import { AIRPORTS, distanceKm, isPeru } from './geo';
import { Rng } from './rng';

interface Person {
  key: number;
  nat: NatDef;
  first: string;
  middle: string;
  last: string;
  sex: Sex;
  birth: string;
  docType: string;
  doc: string;
  email: string;
  phone: string;
  frequent: boolean;
  sim: boolean;
}

export interface FlightSeed {
  flights: Flight[];
  passengers: Passenger[];
  manifests: PassengerManifest[];
  pnrs: PnrRecord[];
  contacts: PnrContact[];
  sim: SIMAnnulment[];
}

const AGENCIES = ['VIAJES ANDINOS SAC', 'TURISMO PACÍFICO EIRL', 'AGENCIA SOL DE ORO', 'DESTINOS DEL SUR SRL', 'ONLINE TRAVEL', 'MUNDO TOURS'];
const RULES = ['Coincidencia en lista de vigilancia ATSG', 'Alerta por documento reportado', 'Patrón de viaje observado por ATSG'];

function makePeople(rng: Rng, n: number, today: string): Person[] {
  const people: Person[] = [];
  const sharedPhones = Array.from({ length: 8 }, () => `+57 3${rng.digits(9)}`);
  const sharedEmails = Array.from({ length: 5 }, (_, i) => `contacto.grupo${i + 1}@correo-demo.test`);
  for (let i = 0; i < n; i++) {
    const nat = rng.weighted(NATIONALITIES);
    const female = rng.chance(0.47);
    const firstPool = nat.first;
    const first = rng.pick(firstPool.slice(female ? Math.floor(firstPool.length / 2) : 0, female ? firstPool.length : Math.ceil(firstPool.length / 2)));
    const middle = rng.chance(0.45) ? rng.pick(firstPool) : '';
    const last = `${rng.pick(nat.last)} ${rng.pick(nat.last)}`;
    const age = rng.int(19, 72) - (rng.chance(0.08) ? rng.int(5, 15) : 0);
    const birth = `${+today.slice(0, 4) - age}-${String(rng.int(1, 12)).padStart(2, '0')}-${String(rng.int(1, 28)).padStart(2, '0')}`;
    const docMissing = rng.chance(0.03);
    const doc = docMissing ? 'S/N' : nat.code === 'PE' && rng.chance(0.5) ? rng.digits(8) : `${rng.letters(2)}${rng.digits(7)}`;
    let phone = rng.chance(0.85) ? `+${nat.code === 'PE' ? '51 9' : '57 3'}${rng.digits(8)}` : '';
    let email = rng.chance(0.8) ? `${first.toLowerCase()}.${last.split(' ')[0].toLowerCase()}${rng.int(1, 99)}@correo-demo.test` : '';
    if (rng.chance(0.05)) phone = rng.pick(sharedPhones);
    if (rng.chance(0.03)) email = rng.pick(sharedEmails);
    people.push({
      key: i + 1, nat, first, middle, last, sex: female ? 'Femenino' : 'Masculino', birth,
      docType: nat.code === 'PE' && /^\d{8}$/.test(doc) ? 'DNI' : 'PASAPORTE', doc, email, phone,
      frequent: rng.chance(0.1), sim: rng.chance(0.025),
    });
  }
  return people;
}

function addHours(iso: string, h: number): string {
  return new Date(new Date(iso).getTime() + h * 3600000).toISOString();
}

export function seedFlights(rng: Rng, now: Date): FlightSeed {
  const today = limaDate(now);
  const people = makePeople(rng, 950, today);
  const frequent = people.filter((p) => p.frequent);
  const flights: Flight[] = [];
  const passengers: Passenger[] = [];
  const manifests: PassengerManifest[] = [];
  const pnrs: PnrRecord[] = [];
  const contacts: PnrContact[] = [];
  let fid = 0, pid = 0, mid = 0, pnrId = 0, cid = 0;

  const durationH = (from: string, to: string) => distanceKm(AIRPORTS[from], AIRPORTS[to]) / 780 + 0.6;

  function makeFlight(route: (typeof ROUTES)[number], departure: string, nowMs: number): Flight {
    const o = AIRPORTS[route.from];
    const d = AIRPORTS[route.to];
    const arrival = addHours(departure, durationH(route.from, route.to));
    const depMs = new Date(departure).getTime();
    const arrMs = new Date(arrival).getTime();
    const status = arrMs < nowMs ? 'COMPLETADO' : depMs <= nowMs ? 'EN OPERACIÓN' : 'PROGRAMADO';
    const oPe = isPeru(route.from), dPe = isPeru(route.to);
    const operationType = oPe && dPe ? 'TRANSITO' : dPe ? 'LLEGADA' : oPe ? 'SALIDA' : 'OTRO';
    fid++;
    return {
      id: fid, atsgId: 700000 + fid, flightCode: `${route.carrier}${route.num}`, airline: AIRLINES[route.carrier].name,
      carrierCode: route.carrier, originCode: o.code, originCity: o.city, originCountry: o.country, destinationCode: d.code,
      destinationCity: d.city, destinationCountry: d.country, flightDate: limaDate(new Date(departure)), departureTime: departure,
      arrivalTime: arrival, operationalDate: operationType === 'SALIDA' ? departure : arrival, operationType, status,
      passengerCount: 0, riskLevel: 'BAJO', deleted: false,
    };
  }

  const nowMs = now.getTime();
  // Histórico: 35 días hacia atrás.
  for (let day = -35; day <= -1; day++) {
    const date = addDays(today, day);
    const perDay = day >= -7 ? 7 : 3;
    for (const route of rng.sample(ROUTES, perDay)) {
      flights.push(makeFlight(route, limaInstant(date, rng.int(1, 22), rng.pick([0, 15, 30, 45])), nowMs));
    }
  }
  // Hoy y mañana: llegadas a LIM escalonadas alrededor de "ahora" (alimentan el Radar LIM) y salidas.
  const arrivals = ROUTES.filter((r) => r.to === 'LIM');
  const departures = ROUTES.filter((r) => r.from === 'LIM');
  for (let k = -6; k < 30; k++) {
    const route = arrivals[(k + 40) % arrivals.length];
    const arrivalMs = nowMs + k * 38 * 60000 + rng.int(-8, 8) * 60000;
    const dep = new Date(arrivalMs - durationH(route.from, route.to) * 3600000).toISOString();
    flights.push(makeFlight(route, dep, nowMs));
  }
  for (const [i, route] of departures.entries()) {
    flights.push(makeFlight(route, new Date(nowMs + (i * 2.5 + 1) * 3600000).toISOString(), nowMs));
    flights.push(makeFlight(route, new Date(nowMs + (i * 2.5 + 26) * 3600000).toISOString(), nowMs));
  }

  // Pasajeros por vuelo; los frecuentes repiten rutas (rutas recurrentes e ingresos a 30 días).
  for (const f of flights) {
    const isRecent = new Date(f.departureTime!).getTime() > nowMs - 2 * 86400000;
    const target = isRecent ? rng.int(9, 24) : rng.int(3, 9);
    const chosen = new Set<Person>();
    if (frequent.length && rng.chance(0.6)) chosen.add(frequent[(f.id * 7) % frequent.length]);
    while (chosen.size < target) chosen.add(rng.chance(0.12) ? rng.pick(frequent) : rng.pick(people));
    const list = [...chosen];
    let idx = 0;
    while (idx < list.length) {
      const groupSize = Math.min(list.length - idx, rng.chance(0.7) ? 1 : rng.int(2, 3));
      const group = list.slice(idx, idx + groupSize);
      idx += groupSize;
      const locator = rng.letters(6);
      const bookedDays = rng.chance(0.1) ? 0 : rng.chance(0.3) ? rng.int(1, 7) : rng.chance(0.5) ? rng.int(8, 30) : rng.int(31, 90);
      const bookedAt = addHours(f.departureTime!, -24 * bookedDays - rng.int(1, 6));
      const payment = rng.chance(0.12) ? 'CASH' : rng.chance(0.85) ? 'CC' : 'MISC';
      const oneWay = rng.chance(0.25);
      pnrId++;
      const pnr: PnrRecord = { id: pnrId, recordLocator: locator, bookedAt, departureDate: f.departureTime, formOfPayment: payment, passengerIds: [], flightIds: [f.id] };
      pnrs.push(pnr);
      for (const person of group) {
        pid++;
        const seat = `${rng.int(3, 38)}${rng.pick(['A', 'B', 'C', 'D', 'E', 'F'])}`;
        const bags = rng.int(0, 3);
        const sim = person.sim;
        const ruleTitle = sim ? rng.pick(RULES) : '';
        const p: Passenger = {
          id: pid, atsgId: 500000 + pid, firstName: person.first, middleName: person.middle, lastName: person.last,
          fullName: `${person.last} ${person.first}${person.middle ? ' ' + person.middle : ''}`,
          passengerType: rng.chance(0.03) ? 'CREW' : 'PAX', documentType: person.docType, documentNumber: person.doc,
          nationality: person.nat.name, nationalityCode: person.nat.code, birthDate: person.birth, birthCountry: person.nat.code,
          residencyCountry: person.nat.code, sex: person.sex, ageAtTravel: null, embarkation: f.originCode,
          debarkation: f.destinationCode, flightId: f.id, pnr: locator, seat, email: person.email, phone: person.phone,
          formOfPayment: payment, bookedAt, isOneWay: oneWay, ingresosPeru30d: 0, bagCount: bags, ticketCount: 1,
          reservation: {
            routeIata: `${f.originCode} → ${f.destinationCode}`, routeCountry: `${f.originCountry} → ${f.destinationCountry}`, seat,
            ticketNumbers: `${rng.digits(3)}-${rng.digits(10)}`, agencyNames: rng.pick(AGENCIES), agencyIata: rng.digits(8),
            agencyCities: f.originCity, agencyCountries: f.originCountry, agencyPhones: `+51 1 ${rng.digits(7)}`, bagCount: bags,
            bagTags: bags ? Array.from({ length: bags }, () => `${f.carrierCode}${rng.digits(6)}`).join(', ') : '',
            bagKilos: bags ? bags * rng.int(12, 23) : null, bagPounds: null, bagCities: f.destinationCity, bagCountries: f.destinationCountry,
          },
          riskLevel: 'BAJO', score: 0,
          scoreDetail: { factors: [], totalScore: 0, hitCount: sim ? 1 : 0, ruleTitle, atsgCaseTitle: sim && rng.chance(0.5) ? 'Caso abierto ATSG por patrón migratorio' : '' },
          simQuality: rng.pick(['Turista', 'Turista', 'Negocios', 'Residente', 'Trabajador']), simAlertState: sim,
          simAlertDetail: sim ? ruleTitle : '',
        };
        if (p.reservation.bagKilos) p.reservation.bagPounds = Math.round(p.reservation.bagKilos * 2.2046);
        passengers.push(p);
        pnr.passengerIds.push(p.id);
        mid++;
        manifests.push({ id: mid, passengerId: p.id, flightId: f.id, seat, pnr: locator, operationalDate: f.operationalDate, score: 0, riskLevel: 'BAJO' });
        if (person.phone) contacts.push({ id: ++cid, contactType: 'TELEFONO', contactValue: person.phone, passengerId: p.id, flightId: f.id, recordLocator: locator, operationalDate: f.operationalDate });
        if (person.email) contacts.push({ id: ++cid, contactType: 'CORREO', contactValue: person.email, passengerId: p.id, flightId: f.id, recordLocator: locator, operationalDate: f.operationalDate });
      }
    }
    f.passengerCount = list.length;
  }

  // Nivel oficial EXTREMO importado de ATSG para algunos pasajeros con hit (core/importers.py).
  passengers.filter((p) => p.simAlertState).slice(0, 4).forEach((p) => ((p.riskLevel as RiskLevel) = 'EXTREMO'));

  return { flights, passengers, manifests, pnrs, contacts, sim: seedSim(rng, people, today) };
}

const POSTS = ['AIJCH - LLEGADAS', 'AIJCH - SALIDAS', 'PCM TUMBES', 'PCM DESAGUADERO', 'PCM SANTA ROSA'];

function seedSim(rng: Rng, people: Person[], today: string): SIMAnnulment[] {
  const out: SIMAnnulment[] = [];
  const subjects = rng.sample(people, 22);
  subjects.push(subjects[0], subjects[0], subjects[3]);
  const perDoc = new Map<string, number>();
  for (const s of subjects) perDoc.set(s.doc, (perDoc.get(s.doc) ?? 0) + 1);
  subjects.forEach((s, i) => {
    const exit = rng.chance(0.45);
    const date = addDays(today, -rng.int(0, 24));
    const count = perDoc.get(s.doc) ?? 1;
    const peruvianExit = exit && s.nat.code === 'PE';
    const level = count >= 2 || peruvianExit ? 'PRIORITARIO' : exit ? 'RELEVANTE' : 'INFORMATIVO';
    const label = count >= 2 ? 'PERSONA CON ANULACIONES REITERADAS EN EL PERIODO' : peruvianExit ? 'PERUANO CON SALIDA ANULADA' : exit ? 'SALIDA ANULADA' : 'ENTRADA ANULADA';
    out.push({
      id: i + 1, movementId: `MOV${rng.digits(9)}`, personId: `P${rng.digits(7)}`, passengerName: `${s.last} ${s.first}`,
      nationalityCode: s.nat.iso3, nationality: s.nat.name, documentType: s.docType, documentNumber: s.doc,
      controlDatetime: limaInstant(date, rng.int(0, 23), rng.int(0, 59)), annulmentDate: limaInstant(date, rng.int(0, 23), rng.int(0, 59)),
      movementCode: exit ? 'S' : 'E', movementType: exit ? 'SALIDA' : 'ENTRADA', countryCode: s.nat.iso3, countryName: s.nat.name,
      postName: rng.pick(POSTS), inspectorLogin: `insp${rng.int(10, 99)}`, inspectorName: `INSPECTOR ${rng.int(1, 40)}`,
      transportCompany: rng.pick(Object.values(AIRLINES)).name.toUpperCase(), stayDays: exit ? null : rng.int(7, 183),
      destinationAddress: exit ? '' : `AV. EJEMPLO ${rng.int(100, 999)}, LIMA`, observations: rng.chance(0.5) ? 'Registro duplicado en el control.' : '',
      reason: rng.pick(['ERROR DE DIGITACIÓN', 'DUPLICIDAD DE REGISTRO', 'CAMBIO DE VUELO', 'DOCUMENTO INCORRECTO']),
      personAnnulmentsInPeriod: count, reviewLevel: level, riskCaseLabel: label,
    });
  });
  return out.sort((a, b) => b.annulmentDate.localeCompare(a.annulmentDate));
}
