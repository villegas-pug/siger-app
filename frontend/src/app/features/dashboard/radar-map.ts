// Lógica pura del Radar LIM (sin Angular ni MapLibre): niveles de riesgo, flota animada, rutas y anillos de distancia.
// Réplica de la v1 (dashboard.html:318-349 animación, 594-606 tramo restante); el render vive en radar-map-layers.ts.
import type { Feature as GeoFeature, FeatureCollection, Geometry } from 'geojson';
import type { LngLatBoundsLike } from 'maplibre-gl';
import { LiveArrival } from '../../domain/models/flights.model';
import { riskTone } from '../../shared/ui/operational-appearance';
import { arcPath, bearing, GeoPoint, LngLat } from '../../shared/utils/geo';

/** Estilo oscuro vectorial de OpenFreeMap (OpenStreetMap + OpenMapTiles, sin API key); se adapta en radar-map-style.ts. */
export const OPENFREEMAP_STYLE = 'https://tiles.openfreemap.org/styles/dark';
export const LIM: GeoPoint = { lng: -77.1143, lat: -12.0219 };

export type RadarTone = 'extreme' | 'high' | 'medium' | 'low' | 'neutral';
export const RISK_TONES = ['extreme', 'high', 'medium', 'low'] as const;

/** Colores semánticos sobre fondo oscuro (variantes claras de --extreme/--high/--medium/--low de styles.scss). */
export const RADAR_COLORS: Record<RadarTone | 'hub' | 'select', string> = {
  extreme: '#fb7185',
  high: '#fb923c',
  medium: '#facc15',
  low: '#4ade80',
  neutral: '#38bdf8',
  select: '#7dd3fc',
  hub: '#2dd4bf',
};

/** Etiqueta textual del nivel: el riesgo se lee sin depender del color. */
export const TONE_LABEL: Record<RadarTone, string> = { extreme: 'EXTREMO', high: 'ALTO', medium: 'MEDIO', low: 'BAJO', neutral: 'SIN NIVEL' };
const PRIORITY: Record<RadarTone, number> = { extreme: 4, high: 3, medium: 2, low: 1, neutral: 0 };

export function radarTone(risk: string): RadarTone {
  const tone = riskTone(risk);
  return tone === 'extreme' || tone === 'high' || tone === 'medium' || tone === 'low' ? tone : 'neutral';
}

/** Vuelos que requieren atención del operador (mismo criterio que «Riesgo alto y extremo» del radar). */
export function needsAttention(risk: string): boolean {
  return PRIORITY[radarTone(risk)] >= PRIORITY.high;
}

export function toneCounts(flights: LiveArrival[]): Record<(typeof RISK_TONES)[number], number> {
  const counts = { extreme: 0, high: 0, medium: 0, low: 0 };
  for (const f of flights) {
    const t = radarTone(f.risk);
    if (t !== 'neutral') counts[t]++;
  }
  return counts;
}

/** Proximidad al aterrizaje con los textos de la v1 (DASH-05). */
export function etaLabel(min: number | null): string {
  if (min === null) return 'Sin ETA';
  if (min <= 0) return 'Aterrizando';
  if (min < 60) return `En ${min} min`;
  return `En ${Math.floor(min / 60)} h ${min % 60} min`;
}

type Feature = GeoFeature<Geometry, Record<string, unknown>>;
const collection = (features: Feature[]): FeatureCollection => ({ type: 'FeatureCollection', features });
const line = (coordinates: LngLat[], properties: Record<string, unknown>): Feature => ({ type: 'Feature', geometry: { type: 'LineString', coordinates }, properties });
const point = (coordinates: LngLat, properties: Record<string, unknown>): Feature => ({ type: 'Feature', geometry: { type: 'Point', coordinates }, properties });
export const emptyCollection = (): FeatureCollection => collection([]);

/** Ruta geodésica completa dividida en tramo recorrido (origen → posición reportada) y pendiente (posición → LIM). */
export function splitRoute(f: LiveArrival, steps = 64): { traveled: LngLat[]; pending: LngLat[] } {
  const full = arcPath({ lat: f.originLat, lng: f.originLng }, LIM, steps);
  const progress = Math.min(1, Math.max(0, f.progress));
  const k = Math.min(steps - 1, Math.floor(progress * steps));
  const here: LngLat = [f.lng, f.lat];
  return { traveled: [...full.slice(0, k + 1), here], pending: [here, ...full.slice(k + 1)] };
}

/** Avión animado: recorre `path` (posición reportada → LIM) en `duration` ms y vuelve a empezar (bucle de la v1). */
export interface FleetPlane {
  flight: LiveArrival;
  tone: RadarTone;
  path: LngLat[];
  duration: number;
  t0: number;
}

/** Flota animada; duración por ETA y desfase por posición como en la v1. Conserva `t0` de los vuelos ya presentes para no saltar al refrescar. */
export function buildFleet(flights: LiveArrival[], start: number, previous: FleetPlane[] = []): FleetPlane[] {
  const prev = new Map(previous.map((p) => [p.flight.id, p]));
  return flights.map((f, i) => {
    const old = prev.get(f.id);
    return {
      flight: f,
      tone: radarTone(f.risk),
      path: splitRoute(f, 48).pending,
      duration: old?.duration ?? Math.max(18000, Math.min(90000, Math.abs(f.minutesToLanding ?? 45) * 900 + (i % 5) * 1200)),
      t0: old?.t0 ?? start - i * 700,
    };
  });
}

export interface Emphasis {
  selectedId: number | null;
  hoveredId: number | null;
  /** Nivel resaltado desde la HUD; el resto se atenúa. */
  focusTone: RadarTone | null;
}

export const NO_EMPHASIS: Emphasis = { selectedId: null, hoveredId: null, focusTone: null };

export function planeState(id: number, tone: RadarTone, e: Emphasis): 'selected' | 'hovered' | 'dimmed' | 'normal' {
  if (e.selectedId === id) return 'selected';
  if (e.hoveredId === id) return 'hovered';
  if (e.selectedId !== null || (e.focusTone && e.focusTone !== tone)) return 'dimmed';
  return 'normal';
}

/** Posición, rumbo y estado visual de cada avión. Sin animación quedan en su posición reportada (movimiento reducido). */
export function planeCollection(fleet: FleetPlane[], now: number, animate: boolean, e: Emphasis = NO_EMPHASIS): FeatureCollection {
  return collection(fleet.map((p) => {
    const props = {
      id: p.flight.id, flight: p.flight.flight, tone: p.tone, level: TONE_LABEL[p.tone], priority: PRIORITY[p.tone],
      state: planeState(p.flight.id, p.tone, e),
    };
    if (!animate || p.path.length < 2) return point([p.flight.lng, p.flight.lat], { ...props, bearing: p.flight.heading, fade: 1 });
    const t = ((((now - p.t0) % p.duration) + p.duration) % p.duration) / p.duration;
    const eased = 1 - Math.pow(1 - t, 1.35);
    const idxFloat = eased * (p.path.length - 1);
    const idx = Math.min(p.path.length - 2, Math.floor(idxFloat));
    const local = idxFloat - idx;
    const [a, b] = [p.path[idx], p.path[idx + 1]];
    const pos: LngLat = [a[0] + (b[0] - a[0]) * local, a[1] + (b[1] - a[1]) * local];
    // Fundido al iniciar y al cerrar el bucle: el avión no «salta» de LIM a su posición reportada.
    const fade = Math.max(0, Math.min(1, t / 0.06, (1 - t) / 0.08));
    return point(pos, { ...props, bearing: bearing(a, b), fade });
  }));
}

/** Datos estáticos del radar: tramo recorrido (estela), tramo pendiente, orígenes y hub. */
export function routeCollections(flights: LiveArrival[]): { traveled: FeatureCollection; pending: FeatureCollection; origins: FeatureCollection; hub: FeatureCollection } {
  const traveled: Feature[] = [];
  const pending: Feature[] = [];
  for (const f of flights) {
    const route = splitRoute(f);
    const props = { id: f.id, tone: radarTone(f.risk), priority: PRIORITY[radarTone(f.risk)] };
    traveled.push(line(route.traveled, props));
    pending.push(line(route.pending, props));
  }
  return {
    traveled: collection(traveled),
    pending: collection(pending),
    origins: collection(flights.map((f) => point([f.originLng, f.originLat], { code: f.origin, id: f.id }))),
    hub: collection([point([LIM.lng, LIM.lat], { code: 'LIM', name: 'Jorge Chávez · Lima' })]),
  };
}

/** Círculo geodésico de radio `km` alrededor de `center` (anillos de distancia del hub). */
export function geodesicCircle(center: GeoPoint, km: number, steps = 96): LngLat[] {
  const R = 6371;
  const δ = km / R;
  const φ1 = (center.lat * Math.PI) / 180;
  const λ1 = (center.lng * Math.PI) / 180;
  return Array.from({ length: steps + 1 }, (_, i) => {
    const θ = (2 * Math.PI * i) / steps;
    const φ2 = Math.asin(Math.sin(φ1) * Math.cos(δ) + Math.cos(φ1) * Math.sin(δ) * Math.cos(θ));
    const λ2 = λ1 + Math.atan2(Math.sin(θ) * Math.sin(δ) * Math.cos(φ1), Math.cos(δ) - Math.sin(φ1) * Math.sin(φ2));
    return [(λ2 * 180) / Math.PI, (φ2 * 180) / Math.PI] as LngLat;
  });
}

export const RING_KM: Record<'internacional' | 'nacional', number[]> = { internacional: [500, 1000, 2000], nacional: [150, 300, 600] };

export function ringCollection(scope: 'internacional' | 'nacional'): FeatureCollection {
  const features: Feature[] = [];
  for (const km of RING_KM[scope]) {
    const ring = geodesicCircle(LIM, km);
    features.push(line(ring, { km }));
    // Etiqueta al norte del anillo.
    features.push(point(ring[0], { label: `${km.toLocaleString('es-PE')} km` }));
  }
  return collection(features);
}

/** Encuadre de LIM y los aviones; con estelas, también los orígenes (dashboard.html:554-568). */
export function radarBounds(flights: LiveArrival[], withOrigins = false): LngLatBoundsLike | null {
  if (!flights.length) return null;
  const pts: LngLat[] = [[LIM.lng, LIM.lat], ...flights.flatMap((f): LngLat[] => (withOrigins ? [[f.lng, f.lat], [f.originLng, f.originLat]] : [[f.lng, f.lat]]))];
  const lngs = pts.map((p) => p[0]);
  const lats = pts.map((p) => p[1]);
  return [[Math.min(...lngs), Math.min(...lats)], [Math.max(...lngs), Math.max(...lats)]];
}

/** Posición actual estimada de un avión de la flota (para centrar el mapa en la selección). */
export function planePosition(fleet: FleetPlane[], id: number, now: number, animate: boolean): LngLat | null {
  const f = planeCollection(fleet.filter((p) => p.flight.id === id), now, animate).features[0];
  return f?.geometry.type === 'Point' ? (f.geometry.coordinates as LngLat) : null;
}

