// Paginador compartido: "Mostrando X–Y de N registros", Anterior / Página n de N / Siguiente (templates/includes/pager.html).
import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { nf } from '../utils/text';

@Component({
  selector: 'app-pager',
  imports: [MatButtonModule],
  template: `
    <nav class="pager" aria-label="Paginación">
      <span class="muted small">Mostrando {{ start() }}–{{ end() }} de {{ nfmt(total()) }} registros</span>
      <span class="spacer"></span>
      <button mat-stroked-button type="button" [disabled]="page() <= 1" (click)="pageChange.emit(page() - 1)">Anterior</button>
      <span class="small">Página {{ page() }} de {{ pages() }}</span>
      <button mat-stroked-button type="button" [disabled]="page() >= pages()" (click)="pageChange.emit(page() + 1)">Siguiente</button>
    </nav>
  `,
  styles: `
    .pager { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; padding: 12px 4px 0; }
    .spacer { flex: 1 1 auto; }
    @media (max-width: 599.98px) { .pager button { flex: 1 1 auto; } .pager .spacer { display: none; } }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PagerComponent {
  readonly page = input.required<number>();
  readonly pages = input.required<number>();
  readonly total = input.required<number>();
  readonly pageSize = input(50);
  readonly pageChange = output<number>();

  protected nfmt = nf;
  start(): string {
    return this.total() === 0 ? '0' : nf((this.page() - 1) * this.pageSize() + 1);
  }
  end(): string {
    return nf(Math.min(this.page() * this.pageSize(), this.total()));
  }
}
