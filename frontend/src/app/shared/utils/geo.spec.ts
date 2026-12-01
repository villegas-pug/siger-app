// Pruebas de los cálculos de gran círculo usados por el backend simulado y el Radar LIM.
import { describe, expect, it } from 'vitest';
import { arcPath, bearing, distanceKm, greatCircle } from './geo';

const LIM = { lat: -12.0219, lng: -77.1143 };
const BOG = { lat: 4.7016, lng: -74.1469 };

describe('geo', () => {
  it('greatCircle devuelve los extremos en 0 y 1', () => {
    const [lng0, lat0] = greatCircle(BOG, LIM, 0);
    const [lng1, lat1] = greatCircle(BOG, LIM, 1);
    expect(lng0).toBeCloseTo(BOG.lng, 6);
    expect(lat0).toBeCloseTo(BOG.lat, 6);
    expect(lng1).toBeCloseTo(LIM.lng, 6);
    expect(lat1).toBeCloseTo(LIM.lat, 6);
  });

  it('bearing mide desde el norte en sentido horario', () => {
    expect(bearing([0, 0], [0, 10])).toBeCloseTo(0, 6);
    expect(bearing([0, 0], [10, 0])).toBeCloseTo(90, 6);
    expect(bearing([0, 0], [0, -10])).toBeCloseTo(180, 6);
  });

  it('arcPath muestrea steps + 1 puntos entre los extremos', () => {
    const path = arcPath(BOG, LIM, 16);
    expect(path).toHaveLength(17);
    expect(path[16][0]).toBeCloseTo(LIM.lng, 6);
  });

  it('distanceKm BOG–LIM ronda 1 880 km', () => {
    expect(distanceKm(BOG, LIM)).toBeGreaterThan(1800);
    expect(distanceKm(BOG, LIM)).toBeLessThan(1950);
  });
});
