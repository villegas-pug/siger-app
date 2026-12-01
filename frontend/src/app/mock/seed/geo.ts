// Catálogo de aeropuertos (subconjunto de static/data/airports-iata.json). El cálculo de gran círculo vive en shared/utils/geo.
import airportsJson from '../data/airports.json';
import { Airport } from '../../domain/models/flights.model';
import { CITY_NAMES } from './catalogs';

export { bearing, distanceKm, greatCircle } from '../../shared/utils/geo';

const RAW = airportsJson as Record<string, { name: string; country: string; lat: number; lng: number }>;

export const AIRPORTS: Record<string, Airport> = Object.fromEntries(
  Object.entries(RAW).map(([code, a]) => [code, { code, name: a.name, city: CITY_NAMES[code] ?? a.name.toUpperCase(), country: a.country, lat: a.lat, lng: a.lng }]),
);

/** PERU_AIRPORTS de api/views.py:27-30 (subconjunto). */
export const PERU_AIRPORTS = new Set(['LIM', 'CUZ', 'AQP', 'PIU', 'TRU', 'IQT', 'CIX', 'JUL', 'TCQ', 'PCL', 'TPP', 'AYP', 'JAU', 'TBP']);

export function isPeru(code: string): boolean {
  return PERU_AIRPORTS.has(code) || AIRPORTS[code]?.country === 'PE';
}
