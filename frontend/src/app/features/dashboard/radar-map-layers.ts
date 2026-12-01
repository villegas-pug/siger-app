// Render del Radar LIM sobre MapLibre: carga diferida, imágenes (avión, hub, fondo de etiqueta), fuentes, capas y estados.
import type { ExpressionSpecification, FilterSpecification, GeoJSONSource, Map as MapLibreMap } from 'maplibre-gl';
import type { FeatureCollection } from 'geojson';
import { BaseLayer, PLACE_LAYERS, RELIEF_LAYER } from './radar-map-style';
import { Emphasis, RADAR_COLORS, emptyCollection } from './radar-map';

const FONT = ['Noto Sans Regular'];
const FONT_BOLD = ['Noto Sans Bold'];
const NAVY = '#05152c';
const SOURCES = ['rings', 'traveled', 'pending', 'origins', 'hub', 'planes'] as const;
export type RadarSource = (typeof SOURCES)[number];

/** Avión de reactor visto desde arriba (viewBox 64×64, nariz al norte): fuselaje, alas en flecha, motores y estabilizadores. */
export const JET_PATH =
  'M32 3C34.3 3 35.5 5.6 35.5 9.2V23.6L58.5 36.8V41.6L35.5 35.4L35 48.6L43.4 54.8V58.6L32 55.9L20.6 58.6V54.8L29 48.6L28.5 35.4L5.5 41.6V36.8L28.5 23.6V9.2C28.5 5.6 29.7 3 32 3Z' +
  'M19.6 29.6H24V37.2H19.6Z M40 29.6H44.4V37.2H40Z';

const toneColor: ExpressionSpecification = [
  'match', ['get', 'tone'],
  'extreme', RADAR_COLORS.extreme, 'high', RADAR_COLORS.high, 'medium', RADAR_COLORS.medium, 'low', RADAR_COLORS.low,
  RADAR_COLORS.neutral,
];

/**
 * Carga MapLibre bajo demanda (chunk perezoso) con su hoja de estilos y su worker.
 * Ambos se copian al build desde angular.json (bundle `maplibre.css` sin inyectar y asset `maplibre/maplibre-gl-worker.mjs`).
 */
export async function loadMapLibre(): Promise<typeof import('maplibre-gl')> {
  if (!document.querySelector('link[data-maplibre-css]')) {
    const link = document.createElement('link');
    link.rel = 'stylesheet';
    link.href = new URL('maplibre.css', document.baseURI).href;
    link.dataset['maplibreCss'] = '';
    document.head.appendChild(link);
  }
  const ml = await import('maplibre-gl');
  ml.setWorkerUrl(new URL('maplibre/maplibre-gl-worker.mjs', document.baseURI).href);
  return ml;
}

function canvas(size: number): CanvasRenderingContext2D | null {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  return c.getContext('2d');
}

/** Rasteriza imágenes nítidas (pixelRatio 2): avión por nivel, hub LIM y fondo estirable de etiqueta. */
function addImages(map: MapLibreMap): void {
  const jet = new Path2D(JET_PATH);
  for (const tone of ['extreme', 'high', 'medium', 'low', 'neutral'] as const) {
    const ctx = canvas(64);
    if (!ctx) return;
    ctx.lineJoin = 'round';
    ctx.lineWidth = 3.2;
    ctx.strokeStyle = NAVY;
    ctx.stroke(jet);
    ctx.fillStyle = RADAR_COLORS[tone];
    ctx.fill(jet);
    // Brillo sobre el fuselaje para dar volumen.
    ctx.fillStyle = 'rgba(255,255,255,.35)';
    ctx.fillRect(31, 7, 2, 40);
    map.addImage(`jet-${tone}`, ctx.getImageData(0, 0, 64, 64), { pixelRatio: 2 });
  }

  const hub = canvas(72);
  if (hub) {
    const g = hub.createRadialGradient(36, 36, 4, 36, 36, 34);
    g.addColorStop(0, 'rgba(45,212,191,.55)');
    g.addColorStop(1, 'rgba(45,212,191,0)');
    hub.fillStyle = g;
    hub.fillRect(0, 0, 72, 72);
    hub.beginPath();
    hub.arc(36, 36, 15, 0, Math.PI * 2);
    hub.fillStyle = '#0f766e';
    hub.fill();
    hub.lineWidth = 2.5;
    hub.strokeStyle = '#ccfbf1';
    hub.stroke();
    hub.save();
    hub.translate(36, 36);
    hub.rotate(Math.PI * 0.75);
    hub.scale(0.34, 0.34);
    hub.translate(-32, -32);
    hub.fillStyle = '#f0fdfa';
    hub.fill(jet);
    hub.restore();
    map.addImage('hub-lim', hub.getImageData(0, 0, 72, 72), { pixelRatio: 2 });
  }

  // Fondo de etiqueta: rectángulo redondeado semitransparente, estirable con icon-text-fit.
  const bg = document.createElement('canvas');
  bg.width = 48;
  bg.height = 32;
  const b = bg.getContext('2d');
  if (b) {
    b.fillStyle = 'rgba(6,26,51,.86)';
    b.strokeStyle = 'rgba(125,211,252,.35)';
    b.lineWidth = 2;
    b.beginPath();
    b.roundRect(1, 1, 46, 30, 9);
    b.fill();
    b.stroke();
    map.addImage('label-bg', b.getImageData(0, 0, 48, 32), { pixelRatio: 2, stretchX: [[12, 36]], stretchY: [[12, 20]], content: [8, 6, 40, 26] });
  }
}

/** Fuentes y capas del radar sobre el mapa base (de abajo hacia arriba). */
export function addRadarLayers(map: MapLibreMap, opts: { trails: boolean; labels: boolean }): void {
  addImages(map);
  for (const id of SOURCES) {
    map.addSource(id, { type: 'geojson', data: emptyCollection(), ...(id === 'traveled' ? { lineMetrics: true } : {}) });
  }
  const attention: FilterSpecification = ['>=', ['get', 'priority'], 3];

  map.addLayer({ id: 'rings', type: 'line', source: 'rings', filter: ['==', ['geometry-type'], 'LineString'],
    paint: { 'line-color': RADAR_COLORS.hub, 'line-opacity': 0.22, 'line-width': 1, 'line-dasharray': [2, 4] } });
  map.addLayer({ id: 'rings-label', type: 'symbol', source: 'rings', filter: ['==', ['geometry-type'], 'Point'],
    layout: { 'text-field': ['get', 'label'], 'text-font': FONT, 'text-size': 10, 'text-offset': [0, -0.7], 'text-allow-overlap': true },
    paint: { 'text-color': '#5eead4', 'text-opacity': 0.6, 'text-halo-color': NAVY, 'text-halo-width': 1.2 } });

  // Estela: tramo recorrido con degradado que se desvanece hacia el origen.
  map.addLayer({ id: 'traveled-line', type: 'line', source: 'traveled',
    layout: { visibility: opts.trails ? 'visible' : 'none', 'line-cap': 'round', 'line-join': 'round' },
    paint: {
      'line-width': 1.6,
      'line-gradient': ['interpolate', ['linear'], ['line-progress'], 0, 'rgba(56,189,248,0)', 0.6, 'rgba(56,189,248,.28)', 1, 'rgba(125,211,252,.75)'],
    } });

  // Tramo pendiente: color por nivel, patrón por nivel y resplandor para los vuelos que requieren atención.
  map.addLayer({ id: 'pending-glow', type: 'line', source: 'pending', filter: attention,
    layout: { 'line-cap': 'round', 'line-join': 'round' },
    paint: { 'line-color': toneColor, 'line-width': 7, 'line-blur': 6, 'line-opacity': 0.35 } });
  const patterns: [string, FilterSpecification, number[] | null][] = [
    ['pending-solid', ['<=', ['get', 'priority'], 2], null],
    ['pending-high', ['==', ['get', 'tone'], 'high'], [5, 2.5]],
    ['pending-extreme', ['==', ['get', 'tone'], 'extreme'], [1.6, 1.6]],
  ];
  for (const [id, filter, dash] of patterns) {
    map.addLayer({ id, type: 'line', source: 'pending', filter,
      layout: { 'line-cap': dash ? 'butt' : 'round', 'line-join': 'round' },
      paint: { 'line-color': toneColor, 'line-width': 1.6, 'line-opacity': 0.85, ...(dash ? { 'line-dasharray': dash } : {}) } });
  }

  // Aeropuertos de origen: círculo hueco (se distinguen del hub LIM).
  map.addLayer({ id: 'origins', type: 'circle', source: 'origins',
    paint: { 'circle-radius': 3.5, 'circle-color': 'rgba(5,21,44,.9)', 'circle-stroke-color': RADAR_COLORS.neutral, 'circle-stroke-width': 1.4, 'circle-stroke-opacity': 0.85 } });
  map.addLayer({ id: 'origins-label', type: 'symbol', source: 'origins', minzoom: 3.5,
    layout: { 'text-field': ['get', 'code'], 'text-font': FONT, 'text-size': 10, 'text-anchor': 'top', 'text-offset': [0, 0.6] },
    paint: { 'text-color': '#9cc7ea', 'text-halo-color': NAVY, 'text-halo-width': 1.2 } });

  // Hub LIM: pulso de radar, icono y etiqueta.
  for (const id of ['hub-pulse-a', 'hub-pulse-b']) {
    map.addLayer({ id, type: 'circle', source: 'hub',
      paint: { 'circle-radius': 12, 'circle-color': 'rgba(0,0,0,0)', 'circle-stroke-color': RADAR_COLORS.hub, 'circle-stroke-width': 1.4, 'circle-stroke-opacity': 0 } });
  }
  map.addLayer({ id: 'hub-icon', type: 'symbol', source: 'hub',
    layout: { 'icon-image': 'hub-lim', 'icon-allow-overlap': true, 'icon-ignore-placement': true } });
  // Aeronaves: resplandor (alto/extremo), anillo de selección, avión y etiquetas priorizadas.
  map.addLayer({ id: 'plane-glow', type: 'circle', source: 'planes', filter: attention,
    paint: {
      'circle-radius': ['case', ['==', ['get', 'tone'], 'extreme'], 17, 13],
      'circle-color': toneColor, 'circle-blur': 1, 'circle-opacity': ['*', ['get', 'fade'], ['case', ['==', ['get', 'state'], 'dimmed'], 0.12, 0.5]],
    } });
  map.addLayer({ id: 'plane-select', type: 'circle', source: 'planes', filter: ['in', ['get', 'state'], ['literal', ['selected', 'hovered']]],
    paint: {
      'circle-radius': 16, 'circle-color': 'rgba(125,211,252,.10)', 'circle-stroke-color': RADAR_COLORS.select,
      'circle-stroke-width': ['case', ['==', ['get', 'state'], 'selected'], 2, 1.2], 'circle-stroke-opacity': ['case', ['==', ['get', 'state'], 'selected'], 0.95, 0.6],
    } });
  map.addLayer({ id: 'planes', type: 'symbol', source: 'planes',
    layout: {
      'icon-image': ['concat', 'jet-', ['get', 'tone']],
      'icon-size': ['match', ['get', 'state'], 'selected', 1.05, 'hovered', 1, ['case', ['>=', ['get', 'priority'], 3], 0.9, 0.78]],
      'icon-rotate': ['get', 'bearing'],
      'icon-rotation-alignment': 'map',
      'icon-allow-overlap': true,
      'icon-ignore-placement': true,
      'symbol-sort-key': ['get', 'priority'],
    },
    paint: { 'icon-opacity': ['*', ['get', 'fade'], ['case', ['==', ['get', 'state'], 'dimmed'], 0.35, 1]] } });

  const label: ExpressionSpecification = ['format', ['get', 'flight'], { 'text-font': ['literal', FONT_BOLD] }, '  ', {}, ['get', 'level'], { 'text-color': toneColor, 'font-scale': 0.78 }];
  const labelLayout = {
    'icon-image': 'label-bg', 'icon-text-fit': 'both', 'icon-text-fit-padding': [2, 5, 2, 5],
    'text-field': label, 'text-font': FONT, 'text-size': 11,
    'text-variable-anchor': ['top', 'bottom', 'right', 'left'], 'text-radial-offset': 1.25, 'text-justify': 'auto',
    'symbol-sort-key': ['-', 10, ['get', 'priority']],
  } as const;
  const labelPaint = { 'text-color': '#e6f0fb', 'icon-opacity': ['get', 'fade'], 'text-opacity': ['get', 'fade'] } as const;
  // Alto/extremo siempre; el resto a partir del zoom 4. Sin solapamientos: gana el de mayor prioridad.
  map.addLayer({ id: 'plane-labels', type: 'symbol', source: 'planes',
    filter: ['all', ['!', ['in', ['get', 'state'], ['literal', ['selected', 'hovered', 'dimmed']]]], ['any', ['>=', ['get', 'priority'], 3], ['>=', ['zoom'], 4]]],
    layout: { ...labelLayout, visibility: opts.labels ? 'visible' : 'none' } as never, paint: labelPaint as never });
  // La etiqueta del hub se coloca antes que las de vuelos (orden de colocación de arriba abajo): nunca queda tapada.
  map.addLayer({ id: 'hub-label', type: 'symbol', source: 'hub',
    layout: {
      'text-field': ['format', ['get', 'code'], { 'text-font': ['literal', FONT_BOLD], 'font-scale': 1.15 }, '\n', {}, ['get', 'name'], { 'font-scale': 0.78 }],
      'text-font': FONT, 'text-size': 12, 'text-anchor': 'left', 'text-justify': 'left', 'text-offset': [1.5, 0], 'text-allow-overlap': true,
    },
    paint: { 'text-color': '#ccfbf1', 'text-halo-color': NAVY, 'text-halo-width': 1.6 } });

  // Etiqueta del vuelo seleccionado o bajo el cursor: siempre visible y por encima.
  map.addLayer({ id: 'plane-labels-focus', type: 'symbol', source: 'planes', filter: ['in', ['get', 'state'], ['literal', ['selected', 'hovered']]],
    layout: { ...labelLayout, 'text-allow-overlap': true, 'icon-allow-overlap': true } as never, paint: labelPaint as never });
}

export function setSource(map: MapLibreMap, id: RadarSource, data: FeatureCollection): void {
  void map.getSource<GeoJSONSource>(id)?.setData(data);
}

/** Resalta la ruta seleccionada y atenúa el resto (o los niveles distintos al enfocado desde la HUD). */
export function applyRouteEmphasis(map: MapLibreMap, e: Emphasis): void {
  const focusId = e.selectedId ?? e.hoveredId;
  const dim: ExpressionSpecification = e.selectedId !== null
    ? ['!=', ['get', 'id'], e.selectedId]
    : e.focusTone ? ['!=', ['get', 'tone'], e.focusTone] : ['literal', false];
  const isFocus: ExpressionSpecification = focusId !== null ? ['==', ['get', 'id'], focusId] : ['literal', false];
  for (const id of ['pending-solid', 'pending-high', 'pending-extreme']) {
    map.setPaintProperty(id, 'line-opacity', ['case', isFocus, 1, dim, 0.18, 0.85]);
    map.setPaintProperty(id, 'line-width', ['case', isFocus, 2.6, 1.6]);
  }
  map.setPaintProperty('pending-glow', 'line-opacity', ['case', isFocus, 0.55, dim, 0.06, 0.35]);
  map.setPaintProperty('traveled-line', 'line-opacity', e.selectedId !== null ? ['case', isFocus, 1, 0.15] : 1);
}

/** Pulso del hub LIM: dos ondas desfasadas que se expanden y desvanecen. `phase` en 0..1; `null` lo detiene. */
export function pulseHub(map: MapLibreMap, phase: number | null): void {
  for (const [id, offset] of [['hub-pulse-a', 0], ['hub-pulse-b', 0.5]] as const) {
    const p = phase === null ? 0 : (phase + offset) % 1;
    map.setPaintProperty(id, 'circle-radius', 12 + p * 26);
    map.setPaintProperty(id, 'circle-stroke-opacity', phase === null ? (offset ? 0 : 0.45) : 0.55 * (1 - p));
  }
}

export function setTrails(map: MapLibreMap, on: boolean): void {
  map.setLayoutProperty('traveled-line', 'visibility', on ? 'visible' : 'none');
}

export function setLabels(map: MapLibreMap, on: boolean): void {
  map.setLayoutProperty('plane-labels', 'visibility', on ? 'visible' : 'none');
}

export function setBaseLayer(map: MapLibreMap, base: BaseLayer): void {
  if (map.getLayer(RELIEF_LAYER)) map.setLayoutProperty(RELIEF_LAYER, 'visibility', base === 'relieve' ? 'visible' : 'none');
}

export function setPlaceNames(map: MapLibreMap, on: boolean): void {
  for (const layer of map.getStyle().layers) {
    if (PLACE_LAYERS.test(layer.id)) map.setLayoutProperty(layer.id, 'visibility', on ? 'visible' : 'none');
  }
}

