// Adaptación a pantallas pequeñas (<600 px) sin tocar cada pantalla: las tablas de datos pasan a tarjetas (cada celda lleva su
// etiqueta de columna) y los formularios de filtros de las listas se pliegan tras un botón «Filtros». Los estilos viven en styles.scss.
import { Injectable } from '@angular/core';

const TABLE = 'table.data:not(.grid):not(.matrix):not(.review)';
const FILTERS = 'form.panel.filters';

@Injectable({ providedIn: 'root' })
export class ResponsiveUiService {
  private started = false;
  private scheduled = false;
  private seq = 0;
  private mobile?: MediaQueryList;

  start(): void {
    if (this.started || typeof document === 'undefined') return;
    this.started = true;
    this.mobile = matchMedia('(max-width: 599.98px)');
    this.mobile.addEventListener('change', () => this.schedule());
    new MutationObserver(() => this.schedule()).observe(document.body, { childList: true, subtree: true });
    this.schedule();
  }

  private schedule(): void {
    if (this.scheduled || !this.mobile?.matches) return;
    this.scheduled = true;
    requestAnimationFrame(() => {
      this.scheduled = false;
      document.querySelectorAll<HTMLTableElement>(TABLE).forEach((t) => this.labelCells(t));
      this.syncFilterToggles();
    });
  }

  /** Copia el texto de cada cabecera como `data-label` de las celdas de su columna (para mostrarlo en la tarjeta). */
  private labelCells(table: HTMLTableElement): void {
    const headRow = table.tHead?.rows[0];
    if (!headRow) return;
    const labels: string[] = [];
    for (const th of Array.from(headRow.cells)) {
      const text = (th.textContent ?? '').replace(/[↕▲▼]/g, '').trim();
      for (let i = 0; i < Math.max(1, th.colSpan); i++) labels.push(text);
    }
    for (const body of Array.from(table.tBodies)) {
      for (const row of Array.from(body.rows)) {
        if (row.cells.length === 1 && row.cells[0].colSpan > 1) {
          row.cells[0].setAttribute('data-label', '');
          continue;
        }
        let col = 0;
        for (const cell of Array.from(row.cells)) {
          const label = labels[col] ?? '';
          if (cell.getAttribute('data-label') !== label) cell.setAttribute('data-label', label);
          col += Math.max(1, cell.colSpan);
        }
      }
    }
  }

  /** Un botón «Filtros» antes de cada formulario de filtros (solo visible en móvil por CSS) y limpieza de los que quedaron huérfanos. */
  private syncFilterToggles(): void {
    document.querySelectorAll<HTMLButtonElement>('button.filters-toggle').forEach((b) => {
      const next = b.nextElementSibling;
      if (!next || !next.matches(FILTERS)) b.remove();
    });
    document.querySelectorAll<HTMLFormElement>(FILTERS).forEach((form) => {
      const prev = form.previousElementSibling;
      if (prev?.classList.contains('filters-toggle')) return;
      if (!form.id) form.id = `filters-${++this.seq}`;
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'filters-toggle';
      btn.setAttribute('aria-controls', form.id);
      const sync = () => {
        const open = form.classList.contains('filters-open');
        btn.setAttribute('aria-expanded', String(open));
        btn.textContent = open ? 'Ocultar filtros ▴' : 'Mostrar filtros ▾';
      };
      btn.addEventListener('click', () => {
        form.classList.toggle('filters-open');
        sync();
      });
      // Al filtrar, el formulario se pliega para dejar a la vista los resultados.
      form.addEventListener('submit', () => {
        if (!this.mobile?.matches) return;
        const restoreFocus = form.contains(document.activeElement);
        setTimeout(() => {
          form.classList.remove('filters-open');
          sync();
          if (restoreFocus) btn.focus();
        }, 0);
      });
      sync();
      form.before(btn);
    });
  }
}
