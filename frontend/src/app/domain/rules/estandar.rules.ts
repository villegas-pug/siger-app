// Perfilamiento Estándar por vuelo (réplica de apps/estandar/vuelo_precarga.py y formato_columns.py).
import legacy from '../data/legacy-columns.json';
import { compact } from '../../shared/utils/text';

export interface EstandarColumn {
  key: string;
  header: string;
  editor: 'text' | 'select';
  options?: readonly string[];
  group: 'identidad' | 'perfilamiento';
  placeholder?: string;
}

export const CONCLUSION_OPTIONS = ['RIESGO MEDIO', 'RIESGO ALTO', 'SIN RIESGO'] as const;
export const ACTION_OPTIONS = ['NO DERIVAR A PERFILAMIENTO SECUNDARIO', 'PERFILAMIENTO SECUNDARIO'] as const;
export const SEX_OPTIONS = ['FEMENINO', 'MASCULINO'] as const;
export const DOC_TYPE_OPTIONS = ['PASAPORTE', 'DNI', 'CE', 'PTP', 'CIP', 'CARNET', 'OTRO'] as const;
export const TIPO_PAX_OPTIONS = ['PASAJERO', 'TRIPULANTE'] as const;
export const ROW_LIMIT = 2500;

const MISSING_DOCS = new Set(['', 'S/N', 'SN', 'N/A', 'NA', '0', '-', '—', 'NONE', 'NULL']);
const DOC_TYPES = new Set(['PASAPORTE', 'DNI', 'CE', 'PTP', 'CARNET', 'CEDULA', 'CÉDULA', 'OTRO', 'CIP']);
const SEX_VALUES = new Set<string>(legacy.estandar.SEX_VALUES);
const ATSG_DOC_TYPE_MAP: Record<string, string> = { P: 'PASAPORTE', I: 'DNI', C: 'CE', L: 'PTP', V: 'OTRO', PASAPORTE: 'PASAPORTE', DNI: 'DNI', CE: 'CE' };
const RISK_FIELDS = new Set(['motivo_riesgo', 'conclusion_perfilamiento', 'acciones_perfilamiento']);

const SELECTS: Record<string, readonly string[]> = {
  tipo_pax: TIPO_PAX_OPTIONS,
  sexo: SEX_OPTIONS,
  tipo_documento: DOC_TYPE_OPTIONS,
  conclusion_perfilamiento: CONCLUSION_OPTIONS,
  acciones_perfilamiento: ACTION_OPTIONS,
};

export const ESTANDAR_COLUMNS: EstandarColumn[] = (legacy.estandar.FORMAT_COLUMNS as [string, string][]).map(([key, header]) => ({
  key,
  header,
  editor: SELECTS[key] ? 'select' : 'text',
  options: SELECTS[key],
  group: RISK_FIELDS.has(key) ? 'perfilamiento' : 'identidad',
  placeholder: key === 'numero_documento' ? 'Ingrese N° documento' : undefined,
}));
export const ESTANDAR_KEYS = ESTANDAR_COLUMNS.map((c) => c.key);

export function sexLabel(value: string): string {
  const t = (value || '').trim().toUpperCase();
  if (['F', 'FEMENINO', 'MUJER', 'FEMENINA'].includes(t)) return 'FEMENINO';
  if (['M', 'H', 'MASCULINO', 'HOMBRE', 'MASCULINA'].includes(t)) return 'MASCULINO';
  return (value || '').trim();
}

export function sexInvalid(value: string): boolean {
  const t = (value || '').trim().toUpperCase();
  if (!t || DOC_TYPES.has(t)) return true;
  return !(SEX_VALUES.has(t) || (SEX_OPTIONS as readonly string[]).includes(sexLabel(t)));
}

export function docInvalid(value: string): boolean {
  return MISSING_DOCS.has((value || '').trim().toUpperCase());
}

export function mapDocType(value: string): string {
  const t = String(value || '').trim().toUpperCase();
  if (!t) return 'PASAPORTE';
  return ATSG_DOC_TYPE_MAP[t] ?? (DOC_TYPES.has(t) ? t : 'PASAPORTE');
}

export function paxType(value: string): string {
  const t = (value || '').trim().toUpperCase();
  if (['PAX', 'PASAJERO', 'PASAJERA', 'PASSENGER'].includes(t)) return 'PASAJERO';
  if (['CREW', 'TRIP', 'TRIPULANTE', 'CREW MEMBER'].includes(t)) return 'TRIPULANTE';
  return t;
}

/** vuelo_precarga.py:128-146 — campos que impiden que la fila esté "lista". */
export function estandarFieldErrors(f: Record<string, string>): string[] {
  const errors: string[] = [];
  if (!(f['nombre_pax'] || '').trim()) errors.push('nombre_pax');
  if (!(f['apellidos_pax'] || '').trim()) errors.push('apellidos_pax');
  if (docInvalid(f['numero_documento'] || '')) errors.push('numero_documento');
  if (!(f['tipo_documento'] || '').trim()) errors.push('tipo_documento');
  if (sexInvalid(f['sexo'] || '')) errors.push('sexo');
  if (!(CONCLUSION_OPTIONS as readonly string[]).includes((f['conclusion_perfilamiento'] || '').trim().toUpperCase())) errors.push('conclusion_perfilamiento');
  if (!(ACTION_OPTIONS as readonly string[]).includes((f['acciones_perfilamiento'] || '').trim().toUpperCase())) errors.push('acciones_perfilamiento');
  return errors;
}

export function normalizeDocDisplay(value: string): string {
  const t = (value || '').trim();
  return docInvalid(t) ? '' : t;
}

/** Código compacto del vuelo (OB 126 → OB126); mínimo 3 caracteres. */
export function compactFlightCode(code: string): string {
  return compact(code);
}

export type EstandarState = 'SIN DATOS' | 'BORRADOR' | 'VALIDADA' | 'GUARDADA' | 'PARCIAL';

/** perfilamiento-estandar-vuelo.js:70-95 */
export function estandarState(rows: { errors: string[]; saved: boolean }[], dirty: boolean): EstandarState {
  if (!rows.length) return 'SIN DATOS';
  const ready = rows.filter((r) => r.errors.length === 0).length;
  const saved = rows.filter((r) => r.saved).length;
  if (ready === rows.length && saved === rows.length && !dirty) return 'GUARDADA';
  if (saved > 0 && !dirty) return 'PARCIAL';
  if (ready === rows.length) return 'VALIDADA';
  return 'BORRADOR';
}
