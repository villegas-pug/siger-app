// Motor de búsqueda de pasajeros y vuelos (réplica de apps/vuelos/search.py).
import { compact, fold } from '../../shared/utils/text';

export type QueryKind = 'flight' | 'route' | 'contact' | 'document' | 'pnr' | 'airport' | 'name';

const SPLIT = /[\s,;/|]+/;
const ROUTE = /^([A-Z]{3})\s*(?:-|–|—|\/|>|→| A )\s*([A-Z]{3})$/;
export const FLIGHT_CODE = /^([A-Z]{1,3})(\d{2,5}[A-Z]?)$/;

export function queryTokens(query: string): string[] {
  return fold(query).split(SPLIT).filter(Boolean);
}

export function usableQuery(query: string): boolean {
  const text = fold(query);
  return compact(text).length >= 2 || text.length >= 2;
}

export function routePair(query: string): [string, string] | null {
  const text = fold(query).replace(/→/g, ' ').replace(/>/g, ' ').replace(/\s+/g, ' ').trim();
  const raw = fold(query);
  const m = raw.match(ROUTE) || text.match(ROUTE);
  if (m) return [m[1], m[2]];
  const toks = queryTokens(query);
  if (toks.length === 2 && toks.every((t) => /^[A-Z]{3}$/.test(t))) return [toks[0], toks[1]];
  return null;
}

export function anyRoute(query: string): [string, string] | null {
  const pair = routePair(query);
  if (pair) return pair;
  const packed = compact(query);
  if (/^[A-Z]{6}$/.test(packed) && !FLIGHT_CODE.test(packed)) return [packed.slice(0, 3), packed.slice(3)];
  return null;
}

/** search.py:118-133 */
export function queryKind(query: string): QueryKind {
  const text = fold(query);
  const packed = compact(query);
  if (FLIGHT_CODE.test(packed)) return 'flight';
  if (routePair(query)) return 'route';
  if (String(query ?? '').includes('@')) return 'contact';
  if (packed && /\d/.test(packed) && packed.length >= 5) return 'document';
  if (packed && /^[A-Z0-9]+$/.test(packed) && packed.length >= 5 && packed.length <= 8 && queryTokens(query).length === 1) return 'pnr';
  if (text.length === 3 && /^[A-Z]+$/.test(text) && queryTokens(query).length === 1) return 'airport';
  return 'name';
}

/** Coincidencia de vuelo en la barra global para saltar a Vuelos con Enter (base.html). */
export function looksLikeFlightQuery(q: string): boolean {
  const t = fold(q);
  return /^[A-Z]{1,3}\d{2,5}[A-Z]?$/.test(t.replace(/\s/g, '')) || /^[A-Z]{3}-[A-Z]{3}$/.test(t) || /^[A-Z]{6}$/.test(t) || /^[A-Z]{3} [A-Z]{3}$/.test(t);
}

export interface PassengerIndexEntry {
  id: number;
  fullName: string;
  firstName: string;
  lastName: string;
  nationality: string;
  nationalityCode: string;
  documents: Set<string>;
  pnrs: Set<string>;
  flights: Set<string>;
  flightIds: Set<number>;
  routes: [string, string][];
  emails: string[];
  phones: string[];
  score: number;
}

export interface FlightIndexEntry {
  id: number;
  code: string;
  carrier: string;
  airline: string;
  origin: string;
  destination: string;
  originCity: string;
  destinationCity: string;
  originCountry: string;
  destinationCountry: string;
  stamp: number;
}

export function passengerMatches(p: PassengerIndexEntry, query: string, flightIdsForQuery: Set<number>): boolean {
  const kind = queryKind(query);
  const packed = compact(query);
  const text = fold(query);
  const name = fold(p.fullName);
  const byName = () => {
    const toks = queryTokens(query).filter((t) => t.length >= 2);
    const hay = `${name} ${fold(p.firstName)} ${fold(p.lastName)} ${fold(p.nationality)}`;
    return toks.length > 0 && toks.every((t) => hay.includes(t));
  };
  switch (kind) {
    case 'flight':
    case 'route':
      return [...p.flightIds].some((id) => flightIdsForQuery.has(id));
    case 'airport':
      return [...p.flightIds].some((id) => flightIdsForQuery.has(id)) || fold(p.nationalityCode) === text;
    case 'document':
      return [...p.documents].some((d) => d === packed || d.startsWith(packed)) || p.pnrs.has(packed);
    case 'contact':
      return p.emails.some((e) => fold(e).includes(text));
    case 'pnr':
      return p.pnrs.has(packed) || [...p.documents].some((d) => d === packed || d.startsWith(packed)) || byName();
    default:
      return byName() || name.includes(text);
  }
}

export function flightMatches(f: FlightIndexEntry, query: string, flightIdsFromPassengers: Set<number>): boolean {
  const kind = queryKind(query);
  const packed = compact(query);
  const code = compact(f.code);
  const text = fold(query);
  switch (kind) {
    case 'flight': {
      const m = packed.match(FLIGHT_CODE);
      return code === packed || code.startsWith(packed) || code.includes(packed) || (!!m && compact(f.carrier) === m[1] && code.endsWith(m[2]));
    }
    case 'route': {
      const r = routePair(query)!;
      return fold(f.origin) === r[0] && fold(f.destination) === r[1];
    }
    case 'airport':
      return [f.origin, f.destination, f.carrier].some((v) => fold(v) === text) || fold(f.originCity).includes(text) || fold(f.destinationCity).includes(text);
    case 'document':
    case 'contact':
      return flightIdsFromPassengers.has(f.id);
    case 'pnr': {
      const r = anyRoute(query);
      return flightIdsFromPassengers.has(f.id) || (!!r && fold(f.origin) === r[0] && fold(f.destination) === r[1]);
    }
    default: {
      const hay = fold(`${f.airline} ${f.originCity} ${f.destinationCity} ${f.originCountry} ${f.destinationCountry} ${f.code}`);
      const toks = queryTokens(query);
      return toks.length > 0 && toks.every((t) => hay.includes(t));
    }
  }
}

/** search.py:358-382 */
export function passengerRank(p: PassengerIndexEntry, query: string): { rank: number; kind: string } {
  const packed = compact(query);
  const text = fold(query);
  const name = fold(p.fullName);
  const route = anyRoute(query);
  if (packed && p.documents.has(packed)) return { rank: 100, kind: 'Documento' };
  if (packed && packed.length >= 4 && [...p.documents].some((d) => d.startsWith(packed))) return { rank: 92, kind: 'Documento' };
  if (packed && p.pnrs.has(packed)) return { rank: 90, kind: 'PNR' };
  if (text && name === text) return { rank: 80, kind: 'Nombre' };
  if (text && name.startsWith(text)) return { rank: 70, kind: 'Nombre' };
  if (packed && p.flights.has(packed)) return { rank: 60, kind: 'Vuelo' };
  if (route && p.routes.some(([o, d]) => o === route[0] && d === route[1])) return { rank: 55, kind: 'Ruta' };
  if (text && name.includes(text)) return { rank: 50, kind: 'Nombre' };
  return { rank: 10, kind: 'Pasajero' };
}

/** search.py:411-427 (+ 495-500 para documento/PNR). */
export function flightRank(f: FlightIndexEntry, query: string): { rank: number; kind: string } {
  const kind = queryKind(query);
  if (kind === 'document') return { rank: 96, kind: 'Documento' };
  if (kind === 'pnr') return { rank: 94, kind: 'PNR' };
  const packed = compact(query);
  const code = compact(f.code);
  const route = anyRoute(query);
  if (packed && code === packed) return { rank: 100, kind: 'Vuelo' };
  if (route && fold(f.origin) === route[0] && fold(f.destination) === route[1]) return { rank: 95, kind: 'Ruta' };
  if (packed && code.includes(packed)) return { rank: 70, kind: 'Vuelo' };
  if (fold(query) && fold(f.airline).includes(fold(query))) return { rank: 40, kind: 'Aerolínea' };
  return { rank: 20, kind: 'Vuelo' };
}
