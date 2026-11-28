// Genera public/geo/world-110m.json (GeoJSON) desde world-atlas (Natural Earth, dominio público).
// Uso: node scripts/build-geo.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { feature } from 'topojson-client';

const topo = JSON.parse(readFileSync(new URL('../node_modules/world-atlas/countries-110m.json', import.meta.url)));
const geo = feature(topo, topo.objects.countries);
// Redondeo de coordenadas para reducir el tamaño del recurso.
const round = (c) => (typeof c[0] === 'number' ? [Math.round(c[0] * 100) / 100, Math.round(c[1] * 100) / 100] : c.map(round));
for (const f of geo.features) {
  f.geometry.coordinates = round(f.geometry.coordinates);
  f.properties = { name: f.properties.name };
}
geo.features = geo.features.filter((f) => f.properties.name !== 'Antarctica');
writeFileSync(new URL('../public/geo/world-110m.json', import.meta.url), JSON.stringify(geo));
console.log(`world-110m.json: ${geo.features.length} países`);
