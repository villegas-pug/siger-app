// Catálogo de aeropuertos (subconjunto de static/data/airports-iata.json) y cálculo de gran círculo.
import airportsJson from '../data/airports.json';
import { Airport } from '../../domain/models/flights.model';
import { CITY_NAMES } from './catalogs';

const RAW = airportsJson as Record<string, { name: string; country: string; lat: number; lng: number }>;

export const AIRPORTS: Record<string, Airport> = Object.fromEntries(
  Object.entries(RAW).map(([code, a]) => [code, { code, name: a.name, city: CITY_NAMES[code] ?? a.name.toUpperCase(), country: a.country, lat: a.lat, lng: a.lng }]),
);

/** PERU_AIRPORTS de api/views.py:27-30 (subconjunto). */
export const PERU_AIRPORTS = new Set(['LIM', 'CUZ', 'AQP', 'PIU', 'TRU', 'IQT', 'CIX', 'JUL', 'TCQ', 'PCL', 'TPP', 'AYP', 'JAU', 'TBP']);

const toRad = (d: number) => (d * Math.PI) / 180;
const toDeg = (r: number) => (r * 180) / Math.PI;

export function distanceKm(a: Airport, b: Airport): number {
  const R = 6371;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

/** Interpolación sobre el gran círculo (fracción 0..1). */
export function greatCircle(a: Airport, b: Airport, f: number): [number, number] {
  const φ1 = toRad(a.lat), λ1 = toRad(a.lng), φ2 = toRad(b.lat), λ2 = toRad(b.lng);
  const d = 2 * Math.asin(Math.sqrt(Math.sin((φ2 - φ1) / 2) ** 2 + Math.cos(φ1) * Math.cos(φ2) * Math.sin((λ2 - λ1) / 2) ** 2));
  if (d === 0) return [a.lng, a.lat];
  const A = Math.sin((1 - f) * d) / Math.sin(d);
  const B = Math.sin(f * d) / Math.sin(d);
  const x = A * Math.cos(φ1) * Math.cos(λ1) + B * Math.cos(φ2) * Math.cos(λ2);
  const y = A * Math.cos(φ1) * Math.sin(λ1) + B * Math.cos(φ2) * Math.sin(λ2);
  const z = A * Math.sin(φ1) + B * Math.sin(φ2);
  return [toDeg(Math.atan2(y, x)), toDeg(Math.atan2(z, Math.sqrt(x * x + y * y)))];
}

export function bearing(from: [number, number], to: [number, number]): number {
  const [λ1, φ1] = [toRad(from[0]), toRad(from[1])];
  const [λ2, φ2] = [toRad(to[0]), toRad(to[1])];
  const y = Math.sin(λ2 - λ1) * Math.cos(φ2);
  const x = Math.cos(φ1) * Math.sin(φ2) - Math.sin(φ1) * Math.cos(φ2) * Math.cos(λ2 - λ1);
  return (toDeg(Math.atan2(y, x)) + 360) % 360;
}

export function isPeru(code: string): boolean {
  return PERU_AIRPORTS.has(code) || AIRPORTS[code]?.country === 'PE';
}
