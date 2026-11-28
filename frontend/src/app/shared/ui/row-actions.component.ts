import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatMenuModule, MatMenuPanel } from '@angular/material/menu';

@Component({
  selector: 'app-row-actions',
  imports: [MatButtonModule, MatMenuModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <button mat-stroked-button type="button" class="row-actions"
      [matMenuTriggerFor]="menu()" [matMenuTriggerData]="context()"
      [attr.aria-label]="'Acciones de ' + rowLabel()">
      <span class="material-symbols-outlined" aria-hidden="true">settings</span>
      Acciones
    </button>
  `,
})
export class RowActionsComponent {
  readonly menu = input.required<MatMenuPanel>();
  readonly context = input.required<Record<string, unknown>>();
  readonly rowLabel = input.required<string>();
}
