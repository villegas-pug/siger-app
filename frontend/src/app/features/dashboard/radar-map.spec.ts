// Pruebas de la lógica pura del Radar LIM: niveles, flota, tramos, anillos y cartografía operativa.
import { describe, expect, it } from 'vitest';
import type { StyleSpecification } from 'maplibre-gl';
import { LiveArrival } from '../../domain/models/flights.model';
import { distanceKm, greatCircle } from '../../shared/utils/geo';
import {
  LIM, buildFleet, etaLabel, geodesicCircle, needsAttention, planeCollection, planeState, radarBounds, radarTone, splitRoute, toneCounts,
} from './radar-map';
import { operationalStyle, RELIEF_LAYER } from './radar-map-style';

const BOG = { lat: 4.7016, lng: -74.1469 };

function arrival(id: number, risk: string, progress = 0.5, minutes: number | null = 40): LiveArrival {
  const [lng, lat] = greatCircle(BOG, LIM, progress);
  return {
    id, flight: `AV${id}`, airline: 'Avianca', carrier: 'AV', origin: 'BOG', originName: 'El Dorado', originCountry: 'CO', destination: 'LIM',
    operation: 'LLEGADA', status: 'EN OPERACIÓN', risk: risk as LiveArrival['risk'], scope: 'internacional', passengers: 12,
    eta: null, etd: null, minutesToLanding: minutes, progress, lat, lng, heading: 180,
    originLat: BOG.lat, originLng: BOG.lng, destLat: LIM.lat, destLng: LIM.lng,
  };
}

describe('radar: niveles de riesgo', () => {
  it('mapea los 4 niveles y prioriza alto/extremo', () => {
    expect(['EXTREMO', 'ALTO', 'MEDIO', 'BAJO'].map(radarTone)).toEqual(['extreme', 'high', 'medium', 'low']);
    expect(needsAttention('EXTREMO')).toBe(true);
    expect(needsAttention('ALTO')).toBe(true);
    expect(needsAttention('MEDIO')).toBe(false);
    expect(toneCounts([arrival(1, 'ALTO'), arrival(2, 'ALTO'), arrival(3, 'BAJO')])).toEqual({ extreme: 0, high: 2, medium: 0, low: 1 });
  });

  it('conserva los textos de proximidad de la v1', () => {
    expect([null, 0, 25, 135].map(etaLabel)).toEqual(['Sin ETA', 'Aterrizando', 'En 25 min', 'En 2 h 15 min']);
  });
});

describe('radar: tramos y flota', () => {
  it('divide la ruta en recorrido y pendiente en la posición reportada', () => {
    const f = arrival(1, 'ALTO', 0.3);
    const { traveled, pending } = splitRoute(f);
    expect(traveled[0][1]).toBeCloseTo(BOG.lat, 4);
    expect(traveled.at(-1)).toEqual([f.lng, f.lat]);
    expect(pending[0]).toEqual([f.lng, f.lat]);
    expect(pending.at(-1)![0]).toBeCloseTo(LIM.lng, 4);
  });

  it('reutiliza t0 y duración al refrescar (sin saltos)', () => {
    const first = buildFleet([arrival(1, 'ALTO'), arrival(2, 'BAJO')], 1000);
    const next = buildFleet([arrival(2, 'BAJO', 0.6), arrival(3, 'MEDIO')], 99999, first);
    expect(next[0].t0).toBe(first[1].t0);
    expect(next[0].duration).toBe(first[1].duration);
    expect(next[1].t0).not.toBe(first[0].t0);
  });

  it('sin animación deja el avión en su posición y rumbo reportados', () => {
    const f = arrival(1, 'MEDIO');
    const [feature] = planeCollection(buildFleet([f], 0), 5000, false).features;
    expect(feature.geometry).toEqual({ type: 'Point', coordinates: [f.lng, f.lat] });
    expect(feature.properties).toMatchObject({ bearing: 180, fade: 1, level: 'MEDIO', tone: 'medium' });
  });

  it('marca selección, hover y atenuación por nivel', () => {
    expect(planeState(1, 'high', { selectedId: 1, hoveredId: null, focusTone: null })).toBe('selected');
    expect(planeState(2, 'high', { selectedId: 1, hoveredId: null, focusTone: null })).toBe('dimmed');
    expect(planeState(2, 'low', { selectedId: null, hoveredId: null, focusTone: 'high' })).toBe('dimmed');
    expect(planeState(2, 'low', { selectedId: null, hoveredId: 2, focusTone: 'high' })).toBe('hovered');
  });

  it('encuadra LIM y aviones; los orígenes solo con estelas (v1)', () => {
    const f = arrival(1, 'ALTO', 0.9);
    const [[, minLat]] = radarBounds([f]) as [[number, number], [number, number]];
    const [, [, maxLatWithOrigins]] = radarBounds([f], true) as [[number, number], [number, number]];
    expect(minLat).toBeCloseTo(LIM.lat, 4);
    expect(maxLatWithOrigins).toBeCloseTo(BOG.lat, 4);
  });
});

describe('radar: anillos de distancia', () => {
  it('el círculo geodésico queda al radio pedido', () => {
    for (const p of geodesicCircle(LIM, 500, 12)) expect(distanceKm(LIM, { lng: p[0], lat: p[1] })).toBeCloseTo(500, 0);
  });
});

describe('radar: cartografía operativa', () => {
  const base = {
    version: 8,
    sources: { openmaptiles: { type: 'vector', url: 'x' }, ne2_shaded: { type: 'raster', tiles: ['x'] } },
    layers: [
      { id: 'background', type: 'background', paint: { 'background-color': '#000' } },
      { id: 'water', type: 'fill', source: 'openmaptiles', 'source-layer': 'water' },
      { id: 'building', type: 'fill', source: 'openmaptiles', 'source-layer': 'building' },
      { id: 'highway_minor', type: 'line', source: 'openmaptiles', 'source-layer': 'transportation' },
      { id: 'place_village', type: 'symbol', source: 'openmaptiles', 'source-layer': 'place' },
      { id: 'place_city', type: 'symbol', source: 'openmaptiles', 'source-layer': 'place', layout: { 'text-field': '{name}' } },
    ],
  } as StyleSpecification;

  it('quita vías, edificios y localidades menores, y nombra en español', () => {
    const style = operationalStyle(base);
    const ids = style.layers.map((l) => l.id);
    expect(ids).not.toContain('building');
    expect(ids).not.toContain('highway_minor');
    expect(ids).not.toContain('place_village');
    const city = style.layers.find((l) => l.id === 'place_city') as { layout: Record<string, unknown> };
    expect(JSON.stringify(city.layout['text-field'])).toContain('name:es');
  });

  it('añade el relieve oculto bajo el agua y aplica el azul profundo', () => {
    const style = operationalStyle(base);
    const ids = style.layers.map((l) => l.id);
    expect(ids.indexOf(RELIEF_LAYER)).toBeLessThan(ids.indexOf('water'));
    expect((style.layers[0] as { paint: Record<string, unknown> }).paint['background-color']).not.toBe('#000');
  });
});
