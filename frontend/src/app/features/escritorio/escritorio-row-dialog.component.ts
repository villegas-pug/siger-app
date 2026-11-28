// Edición de una fila del consolidado en diálogo (tablet y móvil): expone los 53 campos con las mismas reglas del importador.
import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { EscritorioRow } from '../../domain/models/operaciones.model';
import { ColumnMeta, RESULTADOS_ESCRITORIO, validateEscritorioEdit } from '../../domain/rules/escritorio-import.rules';

interface RowDialogData {
  row: EscritorioRow;
  edits: Record<string, string>;
  columns: ColumnMeta[];
}

@Component({
  selector: 'app-escritorio-row-dialog',
  imports: [MatDialogModule, MatButtonModule, MatFormFieldModule, MatInputModule, MatSelectModule],
  template: `
    <h2 mat-dialog-title>Fila {{ data.row.rowIndex }} · {{ current('apellido1') }} {{ current('nombres') }}</h2>
    <mat-dialog-content>
      @if (error()) { <div class="notice error" role="alert">{{ error() }}</div> }
      <div class="grid">
        @for (c of data.columns; track c.key) {
          @if (c.key === 'resultado_escritorio') {
            <mat-form-field appearance="outline">
              <mat-label>{{ c.header }}</mat-label>
              <mat-select [value]="current(c.key)" (selectionChange)="set(c.key, $event.value)">
                @for (r of resultados; track r) { <mat-option [value]="r">{{ r }}</mat-option> }
              </mat-select>
            </mat-form-field>
          } @else {
            <mat-form-field appearance="outline">
              <mat-label>{{ c.header }}</mat-label>
              <input matInput [value]="current(c.key)" (input)="set(c.key, $any($event.target).value)" />
              @if (c.subheader) { <mat-hint>{{ c.subheader.split('\\n')[0] }}</mat-hint> }
            </mat-form-field>
          }
        }
      </div>
    </mat-dialog-content>
    <mat-dialog-actions align="end">
      <button mat-stroked-button type="button" (click)="ref.close(undefined)">Cancelar</button>
      <button mat-flat-button color="primary" type="button" (click)="apply()">Aplicar cambios</button>
    </mat-dialog-actions>
  `,
  styles: `
    .grid { display: grid; gap: 4px 12px; grid-template-columns: repeat(auto-fill, minmax(220px, 1fr)); }
    mat-form-field { width: 100%; }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class EscritorioRowDialogComponent {
  protected readonly data = inject<RowDialogData>(MAT_DIALOG_DATA);
  protected readonly ref = inject<MatDialogRef<EscritorioRowDialogComponent, Record<string, string> | undefined>>(MatDialogRef);
  protected readonly resultados = RESULTADOS_ESCRITORIO;
  protected readonly error = signal('');
  private readonly working: Record<string, string> = { ...this.data.edits };

  protected current(key: string): string {
    return this.working[key] ?? this.data.row.fields[key] ?? '';
  }

  protected set(key: string, value: string): void {
    this.working[key] = value;
  }

  protected apply(): void {
    const changes: Record<string, string> = {};
    for (const [k, v] of Object.entries(this.working)) {
      const val = v.trim();
      const err = validateEscritorioEdit(k, val);
      if (err) {
        this.error.set(err);
        return;
      }
      if (val !== (this.data.row.fields[k] ?? '')) changes[k] = val;
    }
    this.ref.close(changes);
  }
}
