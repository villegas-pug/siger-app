// Genera libros .xlsx de prueba para Perfilamiento Escritorio (válido, con resultado inválido, sin columnas obligatorias)
// y los copia a e2e/fixtures y public/samples. Uso: node scripts/make-fixtures.mjs
import { mkdirSync, readFileSync } from 'node:fs';
import writeXlsxFile from 'write-excel-file/node';

const legacy = JSON.parse(readFileSync(new URL('../src/app/domain/data/legacy-columns.json', import.meta.url), 'utf-8'));
const headers = legacy.escritorio.columns.map((c) => c.header);
const keys = legacy.escritorio.columns.map((c) => c.key);

const meta = [
  ['REMITENTE', 'COORDINACIÓN SALA API'],
  ['NOMBRE DEL SERVIDOR', 'GRUPO B'],
  ['FECHA DE ENVÍO', new Date(Date.UTC(2026, 10, 26))],
];

const people = [
  ['PEREZ', 'GOMEZ', 'JUAN CARLOS', '45871236', 'PERUANA', 'SIN RIESGO'],
  ['RAMIREZ', 'TORRES', 'MARIA ELENA', 'AB1234567', 'COLOMBIANA', 'RIESGO MEDIO'],
  ['SOTO', 'VEGA', 'LUIS ALBERTO', 'XC7654321', 'VENEZOLANA', 'ALTO'],
  ['QUISPE', 'MAMANI', 'ROSA', '70123456', 'PERUANA', 'sin riesgo'],
];

/** Fila de datos con las 53 columnas; solo se rellenan las relevantes. */
function row(i, [ap1, ap2, nombres, doc, nac, resultado], overrides = {}) {
  const values = Object.fromEntries(keys.map((k) => [k, '']));
  Object.assign(values, {
    nro: i + 1, perfilamiento_escritorio: 'PERFILAMIENTO AÉREO', apellido1: ap1, apellido2: ap2, nombres, tipo_documento: 'PASAPORTE',
    numero_documento: doc, nacionalidad1: nac, tipo_viajero: 'PASAJERO', fecha_analisis: new Date(Date.UTC(2026, 10, 25)),
    resultado_escritorio: resultado, servidor_perfilamiento: 'RQH', ...overrides,
  });
  return keys.map((k) => values[k]);
}

const instruction = keys.map((k, i) => (i === 0 ? 'Colocar ítem' : ''));
const sheet = (rows, extraHeaderFilter = () => true) => {
  const cols = headers.map((h, i) => ({ h, i })).filter(({ h }) => extraHeaderFilter(h));
  const pick = (r) => cols.map(({ i }) => r[i]);
  return [
    ...meta.map((m) => [...m]),
    [],
    cols.map(({ h }) => ({ value: h, fontWeight: 'bold' })),
    pick(instruction),
    ...rows.map(pick),
  ];
};

const toCells = (data) => data.map((r) => r.map((v) => (v instanceof Date ? { value: v, type: Date, format: 'dd/mm/yyyy' } : v === '' || v === undefined ? null : typeof v === 'object' && v !== null && 'value' in v ? v : typeof v === 'number' ? { value: v, type: Number } : { value: String(v), type: String })));

const out = async (name, data) => {
  for (const dir of ['e2e/fixtures', 'public/samples']) {
    mkdirSync(new URL(`../${dir}/`, import.meta.url), { recursive: true });
    await writeXlsxFile(toCells(data), { sheet: 'formato' }).toFile(new URL(`../${dir}/${name}`, import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1'));
  }
  console.log('generado', name);
};

await out('consolidado-valido.xlsx', sheet(people.map((p, i) => row(i, p))));
await out('consolidado-resultado-invalido.xlsx', sheet([row(0, people[0]), row(1, people[1], { resultado_escritorio: 'RIESGO ALTISIMO' }), row(2, people[2], { fecha_analisis: '2026-11-25 10:30' })]));
await out('consolidado-sin-columnas.xlsx', sheet(people.map((p, i) => row(i, p)), (h) => !/FECHA DE AN[ÁA]LISIS/i.test(h)));
