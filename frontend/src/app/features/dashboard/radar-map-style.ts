// Cartografía operativa del Radar LIM: adapta el estilo «dark» de OpenFreeMap a un mapa base en azules institucionales,
// sin vías ni edificios, con nombres en español y fronteras jerarquizadas. Función pura sobre el JSON del estilo.
import type { ExpressionSpecification, LayerSpecification, StyleSpecification } from 'maplibre-gl';

export type BaseLayer = 'operativo' | 'relieve';

/** Paleta del mapa base (azul profundo; sin negro absoluto). */
export const BASEMAP = {
  land: '#0b2547',
  water: '#061731',
  ice: '#12305a',
  border: '#5b8cc2',
  borderState: '#2f5788',
  country: '#b6cbe4',
  place: '#8fa9c8',
  state: '#6684a8',
  halo: '#05152c',
} as const;

/** Capas del estilo base que no aportan al radar (vías, edificios, usos del suelo, aeropuertos a detalle, ríos). */
const DROP = /^(building|landuse_|landcover_wood|aeroway|road_|highway_|railway|waterway|place_other|place_suburb|place_village)/;
/** Capas de nombres geográficos (interruptor «Nombres geográficos»). */
export const PLACE_LAYERS = /^(place_|water_name)/;
export const RELIEF_LAYER = 'radar-relief';

const NAME_ES: ExpressionSpecification = ['coalesce', ['get', 'name:es'], ['get', 'name:latin'], ['get', 'name']];

function paint(layer: LayerSpecification, values: Record<string, unknown>): LayerSpecification {
  return { ...layer, paint: { ...(layer as { paint?: object }).paint, ...values } } as LayerSpecification;
}

function layout(layer: LayerSpecification, values: Record<string, unknown>): LayerSpecification {
  return { ...layer, layout: { ...(layer as { layout?: object }).layout, ...values } } as LayerSpecification;
}

function restyle(layer: LayerSpecification): LayerSpecification {
  const id = layer.id;
  if (id === 'background') return paint(layer, { 'background-color': BASEMAP.land });
  if (id === 'water') return paint(layer, { 'fill-color': BASEMAP.water });
  if (id.startsWith('landcover_')) return paint(layer, { 'fill-color': BASEMAP.ice, 'fill-opacity': 0.45 });
  if (id === 'boundary_state') {
    return { ...paint(layer, { 'line-color': BASEMAP.borderState, 'line-opacity': ['interpolate', ['linear'], ['zoom'], 3, 0, 4, 0.55], 'line-width': 0.7, 'line-blur': 0, 'line-dasharray': [3, 3] }), minzoom: 3 } as LayerSpecification;
  }
  if (id.startsWith('boundary_country')) {
    return paint(layer, { 'line-color': BASEMAP.border, 'line-opacity': 0.75, 'line-blur': 0.2, 'line-width': ['interpolate', ['linear'], ['zoom'], 1, 0.6, 6, 1.4] });
  }
  if (layer.type !== 'symbol') return layer;
  const text = { 'text-halo-color': BASEMAP.halo, 'text-halo-width': 1.3, 'text-halo-blur': 0.4 };
  if (id.startsWith('place_country')) {
    return paint(layout(layer, { 'text-field': NAME_ES, 'text-transform': 'uppercase', 'text-letter-spacing': 0.12, 'text-size': ['interpolate', ['linear'], ['zoom'], 1, 9, 5, 12] }), { ...text, 'text-color': BASEMAP.country, 'text-opacity': 0.85 });
  }
  if (id === 'place_state') {
    return { ...paint(layout(layer, { 'text-field': NAME_ES, 'text-transform': 'uppercase', 'text-letter-spacing': 0.08, 'text-size': 9 }), { ...text, 'text-color': BASEMAP.state }), minzoom: 4.5 } as LayerSpecification;
  }
  if (id.startsWith('place_city') || id === 'place_town') {
    // Sin el punto del sprite: las ciudades quedan como texto discreto a partir del zoom 4.
    const min = id === 'place_town' ? 7 : id === 'place_city' ? 5 : 3.5;
    return { ...paint(layout(layer, { 'text-field': NAME_ES, 'icon-image': '', 'text-anchor': 'center', 'text-size': 11 }), { ...text, 'text-color': BASEMAP.place }), minzoom: min } as LayerSpecification;
  }
  if (id === 'water_name') return paint(layout(layer, { 'text-field': NAME_ES }), { ...text, 'text-color': '#3f6390' });
  return layer;
}

/** Convierte el estilo base en la cartografía operativa del radar. Añade el relieve sombreado (oculto) para el selector de capas. */
export function operationalStyle(base: StyleSpecification): StyleSpecification {
  const layers = base.layers.filter((l) => !DROP.test(l.id)).map(restyle);
  const reliefAt = layers.findIndex((l) => l.id === 'water');
  if (base.sources['ne2_shaded']) {
    layers.splice(Math.max(1, reliefAt), 0, {
      id: RELIEF_LAYER, type: 'raster', source: 'ne2_shaded', layout: { visibility: 'none' },
      paint: { 'raster-opacity': 0.55, 'raster-saturation': -0.5, 'raster-brightness-max': 0.6, 'raster-hue-rotate': 190 },
    });
  }
  return { ...base, layers };
}
