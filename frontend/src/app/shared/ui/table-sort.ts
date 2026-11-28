// Ordenamiento de tablas (SHELL-12): clic alterna ascendente → descendente → orden original; Mayús+clic suma columnas.
// Tipos: número, fecha, riesgo (EXTREMO/PRIORITARIO 5 … BAJO 0) y texto sin acentos; los vacíos van al final.
import { Directive, HostListener, computed, input, signal } from '@angular/core';

export type SortType = 'text' | 'number' | 'date' | 'risk';
export interface SortColumn<T> {
  type: SortType;
  get: (row: T) => unknown;
}
interface SortKey {
  key: string;
  dir: 1 | -1;
}

const RISK_RANK: Record<string, number> = { EXTREMO: 5, PRIORITARIO: 5, ALTO: 4, RELEVANTE: 3, MEDIO: 2, INFORMATIVO: 1, BAJO: 0 };

const isEmpty = (v: unknown) => v === null || v === undefined || v === '' || (typeof v === 'number' && Number.isNaN(v));
const fold = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

function compare(a: unknown, b: unknown, type: SortType): number {
  switch (type) {
    case 'number':
      return Number(a) - Number(b);
    case 'date':
      return (Date.parse(String(a)) || 0) - (Date.parse(String(b)) || 0);
    case 'risk':
      return (RISK_RANK[String(a).toUpperCase()] ?? -1) - (RISK_RANK[String(b).toUpperCase()] ?? -1);
    default:
      return fold(String(a)).localeCompare(fold(String(b)), 'es', { numeric: true });
  }
}

export class TableSort {
  private readonly state = signal<SortKey[]>([]);
  readonly active = computed(() => this.state().length > 0);

  toggle(key: string, multi: boolean): void {
    const cur = this.state();
    const found = cur.find((k) => k.key === key);
    const others = multi ? cur.filter((k) => k.key !== key) : [];
    if (!found) this.state.set([...others, { key, dir: 1 }]);
    else if (found.dir === 1) this.state.set([...others, { key, dir: -1 }]);
    else this.state.set(others);
  }

  dirOf(key: string): 'ascending' | 'descending' | 'none' {
    const k = this.state().find((x) => x.key === key);
    return !k ? 'none' : k.dir === 1 ? 'ascending' : 'descending';
  }

  /** Devuelve una copia ordenada (o las filas tal cual si no hay orden activo). */
  apply<T>(rows: readonly T[], columns: Record<string, SortColumn<T>>): T[] {
    const keys = this.state().filter((k) => columns[k.key]);
    if (!keys.length) return [...rows];
    return rows
      .map((row, index) => ({ row, index }))
      .sort((x, y) => {
        for (const k of keys) {
          const col = columns[k.key];
          const a = col.get(x.row);
          const b = col.get(y.row);
          const ea = isEmpty(a);
          const eb = isEmpty(b);
          if (ea || eb) {
            if (ea && eb) continue;
            return ea ? 1 : -1; // vacíos siempre al final
          }
          const c = compare(a, b, col.type) * k.dir;
          if (c) return c;
        }
        return x.index - y.index;
      })
      .map((x) => x.row);
  }
}

/** `<th [appSort]="'score'" [sort]="sort">`: cabecera ordenable con teclado y `aria-sort`. */
@Directive({
  selector: 'th[appSort]',
  host: { class: 'sortable', tabindex: '0', '[attr.aria-sort]': 'sort().dirOf(appSort())', '[attr.data-dir]': 'sort().dirOf(appSort())' },
})
export class SortHeaderDirective {
  readonly appSort = input.required<string>();
  readonly sort = input.required<TableSort>();

  @HostListener('click', ['$event'])
  onClick(e: MouseEvent): void {
    this.sort().toggle(this.appSort(), e.shiftKey);
  }

  @HostListener('keydown.enter', ['$event'])
  @HostListener('keydown.space', ['$event'])
  onKey(e: Event): void {
    e.preventDefault();
    this.sort().toggle(this.appSort(), (e as KeyboardEvent).shiftKey);
  }
}
