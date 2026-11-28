// Fechas en America/Lima (UTC-5, sin horario de verano). Formatos de la v1 (es-PE).

export const LIMA_TZ = 'America/Lima';
const LIMA_OFFSET_MS = -5 * 60 * 60 * 1000;

function pad(n: number): string {
  return String(n).padStart(2, '0');
}

/** Componentes de fecha/hora en Lima para un instante. */
export function limaParts(d: Date): { y: number; m: number; d: number; hh: number; mm: number; ss: number; dow: number } {
  const shifted = new Date(d.getTime() + LIMA_OFFSET_MS);
  return {
    y: shifted.getUTCFullYear(),
    m: shifted.getUTCMonth() + 1,
    d: shifted.getUTCDate(),
    hh: shifted.getUTCHours(),
    mm: shifted.getUTCMinutes(),
    ss: shifted.getUTCSeconds(),
    dow: shifted.getUTCDay(),
  };
}

/** Fecha ISO (YYYY-MM-DD) del día en Lima. */
export function limaDate(d: Date = new Date()): string {
  const p = limaParts(d);
  return `${p.y}-${pad(p.m)}-${pad(p.d)}`;
}

export function todayLima(): string {
  return limaDate(new Date());
}

export function addDays(isoDate: string, days: number): string {
  const [y, m, d] = isoDate.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + days));
  return `${dt.getUTCFullYear()}-${pad(dt.getUTCMonth() + 1)}-${pad(dt.getUTCDate())}`;
}

export function diffDays(fromIso: string, toIso: string): number {
  const a = Date.UTC(+fromIso.slice(0, 4), +fromIso.slice(5, 7) - 1, +fromIso.slice(8, 10));
  const b = Date.UTC(+toIso.slice(0, 4), +toIso.slice(5, 7) - 1, +toIso.slice(8, 10));
  return Math.round((b - a) / 86400000);
}

/** Instante ISO (UTC) para una fecha y hora locales de Lima. */
export function limaInstant(isoDate: string, hh = 0, mm = 0): string {
  const [y, m, d] = isoDate.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d, hh + 5, mm)).toISOString();
}

export function isValidIsoDate(v: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(v)) return false;
  const [y, m, d] = v.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
}

/** Acepta YYYY-MM-DD o dd/mm/YYYY (vuelos/period.py:9-18). */
export function parseFlexibleDate(v: string | null | undefined): string | null {
  const s = (v ?? '').trim();
  if (!s) return null;
  if (isValidIsoDate(s)) return s;
  const m = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (m) {
    const iso = `${m[3]}-${pad(+m[2])}-${pad(+m[1])}`;
    return isValidIsoDate(iso) ? iso : null;
  }
  return null;
}

/** dd/mm/YYYY HH:MM en Lima. */
export function fmtDateTime(iso: string | null | undefined): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  const p = limaParts(d);
  return `${pad(p.d)}/${pad(p.m)}/${p.y} ${pad(p.hh)}:${pad(p.mm)}`;
}

export function fmtDateTimeSec(iso: string | null | undefined): string {
  if (!iso) return '—';
  const p = limaParts(new Date(iso));
  return `${pad(p.d)}/${pad(p.m)}/${p.y} ${pad(p.hh)}:${pad(p.mm)}:${pad(p.ss)}`;
}

/** dd/mm/YYYY para fecha ISO o instante. */
export function fmtDate(v: string | null | undefined): string {
  if (!v) return '—';
  if (/^\d{4}-\d{2}-\d{2}$/.test(v)) return `${v.slice(8, 10)}/${v.slice(5, 7)}/${v.slice(0, 4)}`;
  const d = new Date(v);
  if (Number.isNaN(d.getTime())) return v;
  const p = limaParts(d);
  return `${pad(p.d)}/${pad(p.m)}/${p.y}`;
}

/** dd/mm */
export function fmtShort(isoDate: string): string {
  return isoDate ? `${isoDate.slice(8, 10)}/${isoDate.slice(5, 7)}` : '';
}

export function fmtTime(iso: string | null | undefined): string {
  if (!iso) return '—';
  const p = limaParts(new Date(iso));
  return `${pad(p.hh)}:${pad(p.mm)}`;
}

/** Valor para <input type="datetime-local"> en hora de Lima. */
export function toLocalInput(iso: string | null | undefined): string {
  if (!iso) return '';
  const p = limaParts(new Date(iso));
  return `${p.y}-${pad(p.m)}-${pad(p.d)}T${pad(p.hh)}:${pad(p.mm)}`;
}

/** Fecha ISO de un instante en Lima, o null. */
export function dateOf(iso: string | null | undefined): string | null {
  if (!iso) return null;
  if (/^\d{4}-\d{2}-\d{2}$/.test(iso)) return iso;
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? null : limaDate(d);
}

export function nowTimeLima(): string {
  const p = limaParts(new Date());
  return `${pad(p.hh)}:${pad(p.mm)}`;
}

/** Edad en años completos a una fecha de referencia. */
export function ageAt(birthIso: string | null | undefined, refIso: string): number | null {
  if (!birthIso || !isValidIsoDate(birthIso.slice(0, 10))) return null;
  const b = birthIso.slice(0, 10);
  let age = +refIso.slice(0, 4) - +b.slice(0, 4);
  if (refIso.slice(5, 10) < b.slice(5, 10)) age--;
  return age;
}

export function compactDate(isoDate: string): string {
  return isoDate.replace(/-/g, '');
}
