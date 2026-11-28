// Edición de una fila de Estándar en diálogo (tablet y móvil): los 16 campos con selects de la v1.
import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { EstandarColumn } from '../../domain/rules/estandar.rules';

interface RowData {
  fields: Record<string, string>;
  columns: EstandarColumn[];
  title: string;
}

@Component({
  selector: 'app-estandar-row-dialog',
  imports: [MatDialogModule, MatButtonModule, MatFormFieldModule, MatInputModule, MatSelectModule],
  template: `
    <h2 mat-dialog-title>{{ data.title }}</h2>
    <mat-dialog-content>
      <div class="grid">
        @for (c of data.columns; track c.key) {
          @if (c.editor === 'select') {
            <mat-form-field appearance="outline">
              <mat-label>{{ c.header }}</mat-label>
              <mat-select [value]="fields[c.key]" (selectionChange)="fields[c.key] = $event.value">
                <mat-option value="">Seleccione</mat-option>
                @for (o of c.options ?? []; track o) { <mat-option [value]="o">{{ o }}</mat-option> }
                @if (fields[c.key] && !(c.options ?? []).includes(fields[c.key])) { <mat-option [value]="fields[c.key]">{{ fields[c.key] }}</mat-option> }
              </mat-select>
            </mat-form-field>
          } @else {
            <mat-form-field appearance="outline">
              <mat-label>{{ c.header }}</mat-label>
              <input matInput [value]="fields[c.key]" [placeholder]="c.placeholder ?? ''" (input)="fields[c.key] = $any($event.target).value" />
            </mat-form-field>
          }
        }
      </div>
    </mat-dialog-content>
    <mat-dialog-actions align="end">
      <button mat-stroked-button type="button" (click)="ref.close(undefined)">Cancelar</button>
      <button mat-flat-button color="primary" type="button" (click)="ref.close(fields)">Aplicar cambios</button>
    </mat-dialog-actions>
  `,
  styles: `
    .grid { display: grid; gap: 4px 12px; grid-template-columns: repeat(auto-fill, minmax(220px, 1fr)); }
    mat-form-field { width: 100%; }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class EstandarRowDialogComponent {
  protected readonly data = inject<RowData>(MAT_DIALOG_DATA);
  protected readonly ref = inject<MatDialogRef<EstandarRowDialogComponent, Record<string, string> | undefined>>(MatDialogRef);
  protected readonly fields: Record<string, string> = { ...this.data.fields };
}
