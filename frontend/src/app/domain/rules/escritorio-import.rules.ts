// Importador del consolidado de Perfilamiento de Escritorio (réplica de apps/escritorio/importer.py).
import legacy from '../data/legacy-columns.json';

export type Cell = string | number | boolean | Date | null | undefined;
export interface SheetInput {
  sheet: string;
  data: Cell[][];
}

export interface ColumnMeta {
  key: string;
  header: string;
  subheader: string;
}

export const ESCRITORIO_COLUMNS: ColumnMeta[] = legacy.escritorio.columns;
export const ESCRITORIO_KEYS: string[] = ESCRITORIO_COLUMNS.map((c) => c.key);
const HEADER_ALIASES: Record<string, string> = legacy.escritorio.aliases;
const FIELD_BY_LABEL: Record<string, string> = Object.fromEntries(ESCRITORIO_COLUMNS.map((c) => [c.header.toUpperCase(), c.key]));
export const RESULTADOS_ESCRITORIO = ['ALTO', 'RIESGO MEDIO', 'SIN RIESGO'] as const;
/** Columnas resaltadas en verde (resultado) en la grilla. */
export const RESULT_KEYS = new Set(['fecha_analisis', 'resultado_escritorio', 'accion_recomendada']);

const FORMATO_HINTS = ['APELLIDO 1', 'RESULTADO DEL PERFILAMIENTO DE ESCRITORIO', 'NUMERO DE DOCUMENTO', 'NÚMERO DE DOCUMENTO', 'PROCEDENCIA/DESTINO', 'PERFILAMIENTO DE ESCRITORIO'];
const LONG_TEXT = new Set(['descripcion_alerta_migratoria', 'detalle_fuentes_abiertas', 'accion_recomendada', 'respuesta', 'detalle_errores', 'pasajero_vinculado_atsg']);
const DATE_FIELDS = ['fecha_nacimiento', 'fecha_perfilamiento_sala', 'fecha_compra_pasaje', 'fecha_siguiente_viaje_atsg', 'fecha_movimiento_migratorio', 'fecha_vigencia_permanencia'];
const TIME_IN_TEXT = /\d{1,2}\s*:\s*\d{2}|T\d{2}/;

export class ConsolidadoValidationError extends Error {
  constructor(message: string, public readonly details: string[] = []) {
    super(message);
  }
}

const pad = (n: number) => String(n).padStart(2, '0');

function isDate(v: Cell): v is Date {
  return v instanceof Date && !Number.isNaN(v.getTime());
}
function hasTime(d: Date): boolean {
  return d.getUTCHours() !== 0 || d.getUTCMinutes() !== 0 || d.getUTCSeconds() !== 0;
}
function fmtD(d: Date): string {
  return `${pad(d.getUTCDate())}/${pad(d.getUTCMonth() + 1)}/${d.getUTCFullYear()}`;
}
function fmtDT(d: Date): string {
  return `${fmtD(d)} ${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}`;
}

export function cleanCell(value: Cell, maxLen?: number): string {
  if (value === null || value === undefined) return '';
  let text: string;
  if (isDate(value)) text = hasTime(value) ? fmtDT(value) : fmtD(value);
  else text = String(value).replace(/\n/g, ' ').replace(/\s+/g, ' ').trim();
  return maxLen && text.length > maxLen ? text.slice(0, maxLen) : text;
}

function parseTextDate(text: string): Date | null {
  const t = text.slice(0, 10);
  let m = t.match(/^(\d{4})[-/](\d{2})[-/](\d{2})$/);
  if (m) return mk(+m[1], +m[2], +m[3]);
  m = t.match(/^(\d{2})[-/](\d{2})[-/](\d{4})$/);
  if (m) return mk(+m[3], +m[2], +m[1]);
  return null;
}
function mk(y: number, mo: number, d: number): Date | null {
  const dt = new Date(Date.UTC(y, mo - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === mo - 1 && dt.getUTCDate() === d ? dt : null;
}
function asDate(value: Cell): Date | null {
  if (isDate(value)) return value;
  const text = cleanCell(value);
  return text ? parseTextDate(text) : null;
}

export function normalizeHeader(value: string): string {
  let text = String(value ?? '').replace(/\n/g, ' ').replace(/\s+/g, ' ').trim().toUpperCase();
  const repl: Record<string, string> = { Á: 'A', É: 'E', Í: 'I', Ó: 'O', Ú: 'U', Ü: 'U', Ñ: 'N', º: 'O', '°': '' };
  for (const [s, d] of Object.entries(repl)) text = text.split(s).join(d);
  return text;
}

/** consolidado_columns.py:328-344 */
export function resolveEscritorioField(header: string): string | null {
  const raw = String(header ?? '').replace(/\n/g, ' ').replace(/\s+/g, ' ').trim();
  if (!raw) return null;
  const upper = raw.toUpperCase();
  if (HEADER_ALIASES[upper]) return HEADER_ALIASES[upper];
  if (FIELD_BY_LABEL[upper]) return FIELD_BY_LABEL[upper];
  const norm = normalizeHeader(raw);
  for (const [alias, field] of Object.entries(HEADER_ALIASES)) if (normalizeHeader(alias) === norm) return field;
  for (const [label, field] of Object.entries(FIELD_BY_LABEL)) if (normalizeHeader(label) === norm) return field;
  return null;
}

const cell = (s: SheetInput, r: number, c: number): Cell => s.data[r - 1]?.[c - 1] ?? null;
const maxRow = (s: SheetInput) => s.data.length;
const maxCol = (s: SheetInput) => s.data.reduce((m, row) => Math.max(m, row.length), 0);

interface HeaderHit { col: number; label: string; field: string | null }

function sheetScore(s: SheetInput): { score: number; row: number; headers: HeaderHit[] } {
  let best = { score: 0, row: -1, headers: [] as HeaderHit[] };
  const rows = Math.min(maxRow(s), 40);
  const cols = Math.min(maxCol(s), 80);
  for (let r = 1; r <= rows; r++) {
    const headers: HeaderHit[] = [];
    let mapped = 0;
    for (let c = 1; c <= cols; c++) {
      const raw = cell(s, r, c);
      if (raw === null || raw === undefined || String(raw).trim() === '') continue;
      const label = cleanCell(raw);
      const field = resolveEscritorioField(label);
      headers.push({ col: c, label, field });
      if (field) mapped++;
    }
    let score = mapped;
    const joined = headers.map((h) => h.label.toUpperCase()).join(' | ');
    if (FORMATO_HINTS.some((h) => joined.includes(h))) score += 3;
    if (joined.includes('APELLIDO') && joined.includes('NACIONALIDAD')) score += 2;
    if (score > best.score) best = { score, row: r, headers };
  }
  return best;
}

export interface EscritorioMeta {
  remitente: string;
  servidor: string;
  groupLabel: string;
  sendDate: string | null;
}

function readMeta(s: SheetInput): EscritorioMeta {
  const meta = { remitente: '', servidor: '', groupLabel: '', sendDate: null as Date | null };
  const rows = Math.min(maxRow(s), 15);
  const cols = Math.min(maxCol(s), 12);
  for (let r = 1; r <= rows; r++) {
    for (let c = 1; c <= cols; c++) {
      const label = cleanCell(cell(s, r, c)).toUpperCase();
      if (!label) continue;
      let val = cell(s, r, c + 1);
      if (val === null || val === undefined) val = cell(s, r, c + 2);
      if (val === null || val === undefined) val = cell(s, r, c + 3);
      if (label.includes('REMITENTE')) meta.remitente = cleanCell(val, 200);
      else if (label.includes('NOMBRE DEL SERVIDOR') || label === 'SERVIDOR') {
        const text = cleanCell(val, 200);
        meta.servidor = text;
        if (text.toUpperCase().includes('GRUPO')) meta.groupLabel = text;
      } else if (label.includes('FECHA DE ENV')) meta.sendDate = asDate(val);
      else if (label.startsWith('GRUPO') && !meta.groupLabel) meta.groupLabel = cleanCell(val ?? cell(s, r, c), 80);
    }
  }
  if (!meta.groupLabel) {
    for (const [r, c] of [[7, 5], [7, 4], [6, 5]]) {
      const cand = cleanCell(cell(s, r, c), 80);
      if (cand.toUpperCase().includes('GRUPO')) { meta.groupLabel = cand; break; }
    }
  }
  if (!meta.servidor && meta.groupLabel) meta.servidor = meta.groupLabel;
  if (!meta.sendDate) {
    for (const [r, c] of [[8, 5], [8, 4], [9, 5]]) {
      const d = asDate(cell(s, r, c));
      if (d) { meta.sendDate = d; break; }
    }
  }
  const sd = meta.sendDate;
  return { ...meta, sendDate: sd ? `${sd.getUTCFullYear()}-${pad(sd.getUTCMonth() + 1)}-${pad(sd.getUTCDate())}` : null };
}

export function groupCodeOf(label: string): '' | 'A' | 'B' | 'C' | 'D' {
  const text = (label || '').toUpperCase();
  const m = text.match(/\b([A-D])\b/) || text.match(/GRUPO\s*([A-D])/);
  return (m ? m[1] : '') as '' | 'A' | 'B' | 'C' | 'D';
}

export function fechaAnalisisValue(value: Cell): { value: string; error: string } {
  if (value === null || value === undefined || (typeof value === 'string' && !value.trim())) return { value: '', error: 'está vacía. Indique una fecha, sin hora.' };
  if (isDate(value)) {
    if (hasTime(value)) return { value: '', error: `incluye hora («${fmtDT(value)}»). Solo se admite una fecha, sin hora.` };
    return { value: fmtD(value), error: '' };
  }
  const text = String(value).replace(/\n/g, ' ').replace(/\s+/g, ' ').trim();
  if (!text) return { value: '', error: 'está vacía. Indique una fecha, sin hora.' };
  if (TIME_IN_TEXT.test(text)) return { value: '', error: `incluye hora («${text}»). Solo se admite una fecha, sin hora.` };
  const parsed = text.length === 10 ? parseTextDate(text) : null;
  if (!parsed) return { value: '', error: `«${text}» no es una fecha. Use una celda de tipo fecha, sin hora.` };
  return { value: fmtD(parsed), error: '' };
}

export function resultadoEscritorioValue(value: Cell): { value: string; error: string } {
  if (value === null || value === undefined || (typeof value === 'string' && !value.trim())) {
    return { value: '', error: 'está vacío. Solo se admite ALTO, RIESGO MEDIO o SIN RIESGO.' };
  }
  const text = String(value).replace(/\n/g, ' ').replace(/\s+/g, ' ').trim().toUpperCase();
  if (!(RESULTADOS_ESCRITORIO as readonly string[]).includes(text)) {
    return { value: '', error: `«${text.slice(0, 80)}» no es válido. Solo se admite ALTO, RIESGO MEDIO o SIN RIESGO.` };
  }
  return { value: text, error: '' };
}

export interface ParsedConsolidado {
  fileName: string;
  sheetName: string;
  headerRow: number;
  headersDetected: string[];
  mappedFields: string[];
  meta: EscritorioMeta;
  groupCode: '' | 'A' | 'B' | 'C' | 'D';
  groupLabel: string;
  rows: { rowIndex: number; fields: Record<string, string> }[];
  totalRows: number;
  skippedRows: number;
  errorRows: number;
  warnings: string[];
}

/** importer.py:parse_consolidado_workbook */
export function parseConsolidado(sheets: SheetInput[], fileName: string): ParsedConsolidado {
  const ranked = sheets.map((s) => ({ s, ...sheetScore(s) })).sort((a, b) => b.score - a.score);
  if (!ranked.length || ranked[0].score < 3) {
    throw new Error('No se encontró una hoja con cabeceras reconocibles del consolidado (Apellido, Documento, Resultado, etc.).');
  }
  const { s, score, row: headerRow, headers } = ranked[0];
  const meta = readMeta(s);
  const warnings: string[] = [];
  if (score < 6) warnings.push('Se detectaron pocas columnas canónicas; se importarán las disponibles y el resto quedará en datos originales.');

  const seen = new Set<string>();
  const colMap: { col: number; field: string; label: string }[] = [];
  for (const h of headers) {
    if (!h.field || seen.has(h.field)) continue;
    seen.add(h.field);
    colMap.push({ col: h.col, field: h.field, label: h.label });
  }

  const missing: string[] = [];
  if (!seen.has('fecha_analisis')) missing.push('No se encontró la columna «Fecha de análisis».');
  if (!seen.has('resultado_escritorio')) missing.push('No se encontró la columna «Resultado del perfilamiento de escritorio».');
  if (missing.length) throw new ConsolidadoValidationError('El archivo no se cargó. Faltan columnas obligatorias.', missing);

  let start = headerRow + 1;
  const firstVals = colMap.map((m) => cleanCell(cell(s, start, m.col))).filter(Boolean);
  if (firstVals.some((v) => v.toUpperCase().startsWith('COLOCAR') || v.toUpperCase().includes('DEBE INDICARSE'))) start++;

  const rows: ParsedConsolidado['rows'] = [];
  const problems: string[] = [];
  let skipped = 0;
  let errors = 0;
  for (let r = start; r <= maxRow(s); r++) {
    const mapped: Record<string, string> = Object.fromEntries(ESCRITORIO_KEYS.map((k) => [k, '']));
    const raw: string[] = [];
    const rawCells: Record<string, Cell> = {};
    for (const m of colMap) {
      const val = cell(s, r, m.col);
      rawCells[m.field] = val;
      raw.push(cleanCell(val));
      mapped[m.field] = cleanCell(val, LONG_TEXT.has(m.field) ? undefined : 500);
    }
    const sample = raw.slice(0, 8).join(' ').toUpperCase();
    const hasData = !(sample.startsWith('COLOCAR') || sample.includes('DEBE INDICARSE')) && ['apellido1', 'nombres', 'numero_documento'].some((k) => mapped[k]);
    if (!hasData) { skipped++; continue; }

    const fa = fechaAnalisisValue(rawCells['fecha_analisis']);
    if (fa.error) problems.push(`Fila ${r} · Fecha de análisis: ${fa.error}`);
    else mapped['fecha_analisis'] = fa.value;
    const re = resultadoEscritorioValue(rawCells['resultado_escritorio']);
    if (re.error) problems.push(`Fila ${r} · Resultado del perfilamiento de escritorio: ${re.error}`);
    else mapped['resultado_escritorio'] = re.value;

    for (const k of DATE_FIELDS) {
      const d = asDate(mapped[k]);
      if (d) mapped[k] = fmtD(d);
    }
    if (!mapped['nro']) mapped['nro'] = String(rows.length + 1);
    if (!(mapped['apellido1'] || mapped['nombres'] || mapped['numero_documento'])) {
      errors++;
      warnings.push(`Fila ${r}: registro incompleto (sin nombre/documento).`);
    }
    rows.push({ rowIndex: rows.length + 1, fields: mapped });
  }

  if (problems.length) {
    const shown = problems.slice(0, 25);
    if (problems.length > 25) shown.push(`Hay ${problems.length - 25} incidencias más. No se guardó ninguna fila.`);
    throw new ConsolidadoValidationError('El archivo no se cargó. Corrija Fecha de análisis y Resultado del perfilamiento de escritorio.', shown);
  }

  return {
    fileName: fileName || 'consolidado.xlsx',
    sheetName: s.sheet,
    headerRow,
    headersDetected: headers.map((h) => h.label),
    mappedFields: [...seen].sort(),
    meta,
    groupCode: groupCodeOf(meta.groupLabel),
    groupLabel: meta.groupLabel,
    rows,
    totalRows: rows.length + skipped,
    skippedRows: skipped,
    errorRows: errors,
    warnings,
  };
}

/** views.py:21-27 */
export function normalizeShift(raw: string): '' | 'MAÑANA' | 'TARDE' {
  const v = (raw || '').trim().toUpperCase();
  if (v === 'MANANA' || v === 'MAÑANA') return 'MAÑANA';
  if (v === 'TARDE') return 'TARDE';
  return '';
}

/** Validación de celda en la edición en línea (DEV-21). */
export function validateEscritorioEdit(key: string, value: string): string | null {
  if (key === 'resultado_escritorio') {
    const r = resultadoEscritorioValue(value);
    return r.error ? `Resultado del perfilamiento de escritorio: ${r.error}` : null;
  }
  if (key === 'fecha_analisis') {
    const r = fechaAnalisisValue(value);
    return r.error ? `Fecha de análisis: ${r.error}` : null;
  }
  return null;
}
