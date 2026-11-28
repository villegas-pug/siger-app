// Normalización de texto idéntica a apps/vuelos/search.py (fold / compact).

/** Quita acentos, pasa a mayúsculas y colapsa espacios. */
export function fold(value: unknown): string {
  return String(value ?? '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toUpperCase()
    .replace(/\s+/g, ' ')
    .trim();
}

/** Solo [A-Z0-9]. */
export function compact(value: unknown): string {
  return fold(value).replace(/[^A-Z0-9]/g, '');
}

export function collapse(value: unknown): string {
  return String(value ?? '').replace(/\s+/g, ' ').trim();
}

/** Mayúsculas + trim; un "-" aislado se vuelve vacío (atenas/models.py:169-190). */
export function upperClean(value: unknown): string {
  const v = String(value ?? '').trim().toUpperCase();
  return v === '-' ? '' : v;
}

export function initials(first: string, last: string, fallback = 'P'): string {
  const a = (first || '').trim().charAt(0);
  const b = (last || '').trim().charAt(0);
  return (a + b).toUpperCase() || fallback;
}

export function nf(n: number | null | undefined, digits = 0): string {
  if (n === null || n === undefined || Number.isNaN(n)) return '—';
  return n.toLocaleString('es-PE', { minimumFractionDigits: digits, maximumFractionDigits: digits });
}

export function containsAll(haystack: string, tokens: string[]): boolean {
  const h = fold(haystack);
  return tokens.every((t) => h.includes(t));
}

export function tokens(q: string): string[] {
  return fold(q).split(' ').filter((t) => t.length > 0);
}

export function hex(len: number, rnd: () => number = Math.random): string {
  let out = '';
  for (let i = 0; i < len; i++) out += Math.floor(rnd() * 16).toString(16);
  return out.toUpperCase();
}

export function uuid(): string {
  return crypto.randomUUID();
}
