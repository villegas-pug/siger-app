import { OperationalBadgeComponent } from '../../shared/ui/operational-badge.component';
import { OperationalScoreComponent } from '../../shared/ui/operational-score.component';
// Modal "Detalle operativo del vuelo" (vuelos_list.html): datos del vuelo y pasajeros manifestados ordenados por score, con filtros del lado cliente.
import { ChangeDetectionStrategy, Component, OnInit, computed, inject, signal } from '@angular/core';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { toSignal } from '@angular/core/rxjs-interop';
import { MAT_DIALOG_DATA, MatDialogModule } from '@angular/material/dialog';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { ApiService } from '../../core/api/api.service';
import { SessionService } from '../../core/auth/session.service';
import { FlightDetail } from '../../domain/models/flights.model';
import { fmtDateTime } from '../../shared/utils/dates';
import { fold } from '../../shared/utils/text';
import { SortColumn, SortHeaderDirective, TableSort } from '../../shared/ui/table-sort';

type Pax = FlightDetail['passengers'][number];

const PAX_SORT = {
  name: { type: 'text', get: (p: Pax) => p.fullName },
  doc: { type: 'text', get: (p: Pax) => `${p.documentType} ${p.documentNumber}` },
  nationality: { type: 'text', get: (p: Pax) => p.nationality },
  seat: { type: 'text', get: (p: Pax) => p.seat },
  pnr: { type: 'text', get: (p: Pax) => p.pnr },
  risk: { type: 'risk', get: (p: Pax) => p.riskLevel },
  score: { type: 'number', get: (p: Pax) => p.score },
} satisfies Record<string, SortColumn<Pax>>;

@Component({
  selector: 'app-vuelo-detalle-dialog',
  imports: [OperationalBadgeComponent, OperationalScoreComponent, ReactiveFormsModule, RouterLink, MatDialogModule, MatButtonModule, MatFormFieldModule, MatInputModule, MatSelectModule, SortHeaderDirective],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <h2 mat-dialog-title>Detalle operativo del vuelo</h2>
    <mat-dialog-content>
      <p class="muted small">Lista de pasajeros · abra el resumen en otra pestaña.</p>
      @if (error()) {
        <div class="notice error" role="alert">{{ error() }} <button mat-button type="button" (click)="load()">Reintentar</button></div>
      } @else if (detail(); as d) {
        <dl class="facts">
          <div><dt>Origen → Destino</dt><dd>{{ d.flight.originCode }} → {{ d.flight.destinationCode }}</dd></div>
          <div><dt>Vuelo</dt><dd>{{ d.flight.flightCode }}</dd></div>
          <div><dt>Aerolínea</dt><dd>{{ d.flight.airline || '—' }}</dd></div>
          <div><dt>Salida</dt><dd>{{ fmtDateTime(d.flight.departureTime) }}</dd></div>
          <div><dt>Llegada</dt><dd>{{ fmtDateTime(d.flight.arrivalTime) }}</dd></div>
          <div><dt>Nivel de riesgo</dt><dd><app-operational-badge kind="risk" [value]="d.flight.riskLevel" /></dd></div>
        </dl>

        <h3>Pasajeros manifestados ({{ d.passengers.length }})</h3>
        <div class="filters">
          <mat-form-field appearance="outline"><mat-label>Nombre o documento</mat-label><input matInput [formControl]="text" /></mat-form-field>
          <mat-form-field appearance="outline">
            <mat-label>Riesgo</mat-label>
            <mat-select [formControl]="risk" aria-label="Filtrar por riesgo">
              <mat-option value="">Todos</mat-option>
              @for (r of levels; track r) { <mat-option [value]="r">{{ r }}</mat-option> }
            </mat-select>
          </mat-form-field>
        </div>
        @if (!rows().length) {
          <p class="empty">Sin pasajeros</p>
        } @else {
          <div class="table-wrap">
            <table class="data">
              <thead><tr>
                <th [appSort]="'name'" [sort]="sort">Nombre</th><th [appSort]="'doc'" [sort]="sort">Documento</th><th [appSort]="'nationality'" [sort]="sort">Nacionalidad</th>
                <th [appSort]="'seat'" [sort]="sort">Asiento</th><th [appSort]="'pnr'" [sort]="sort">PNR</th><th class="operational-column" [appSort]="'risk'" [sort]="sort">Riesgo</th>
                <th class="num operational-column" [appSort]="'score'" [sort]="sort">Score</th><th></th>
              </tr></thead>
              <tbody>
                @for (p of rows(); track p.id) {
                  <tr>
                    <td class="strong">{{ p.fullName }}</td>
                    <td><app-operational-badge kind="type" [value]="p.documentType" /> {{ p.documentNumber }}</td>
                    <td>{{ p.nationality }}</td>
                    <td>{{ p.seat || '—' }}</td>
                    <td>{{ p.pnr || '—' }}</td>
                    <td class="operational-column"><app-operational-badge kind="risk" [value]="p.riskLevel" /></td>
                    <td class="num operational-column"><app-operational-score [value]="p.score" /></td>
                    <td>@if (session.can('pasajeros')) { <a mat-button [routerLink]="['/vuelos/pasajeros', p.id]" target="_blank">Ver resumen ↗</a> }</td>
                  </tr>
                }
              </tbody>
            </table>
          </div>
        }
      } @else {
        <p class="muted">Cargando información del vuelo...</p>
        <div class="skeleton" style="height: 120px"></div>
      }
    </mat-dialog-content>
    <mat-dialog-actions align="end"><button mat-stroked-button type="button" mat-dialog-close>Cerrar</button></mat-dialog-actions>
  `,
  styles: [
    `
      .facts { display: grid; grid-template-columns: repeat(auto-fill, minmax(150px, 1fr)); gap: 8px 16px; margin: 0 0 8px; }
      .facts dt { font-size: 0.72rem; text-transform: uppercase; color: var(--muted); font-weight: 700; letter-spacing: 0.05em; }
      .facts dd { margin: 2px 0 0; font-weight: 600; }
      h3 { margin: 12px 0 6px; font-size: 1rem; }
      .filters { display: flex; flex-wrap: wrap; gap: 0 12px; }
      .filters mat-form-field { flex: 1 1 180px; }
      .table-wrap { max-height: 46vh; overflow: auto; }
      .empty { color: var(--muted); text-align: center; padding: 14px; }
    `,
  ],
})
export class VueloDetalleDialogComponent implements OnInit {
  protected readonly data = inject<{ flightId: number }>(MAT_DIALOG_DATA);
  private readonly api = inject(ApiService);
  protected readonly session = inject(SessionService);
  protected readonly fmtDateTime = fmtDateTime;
  protected readonly levels = ['EXTREMO', 'ALTO', 'MEDIO', 'BAJO'];
  protected readonly sort = new TableSort();

  protected readonly detail = signal<FlightDetail | null>(null);
  protected readonly error = signal('');
  protected readonly text = new FormControl('', { nonNullable: true });
  protected readonly risk = new FormControl('', { nonNullable: true });
  private readonly textValue = toSignal(this.text.valueChanges, { initialValue: '' });
  private readonly riskValue = toSignal(this.risk.valueChanges, { initialValue: '' });

  /** Pasajeros ya ordenados por -score desde el servidor; el orden de columnas es opcional y los filtros son del cliente. */
  protected readonly rows = computed(() => {
    const q = fold(this.textValue().trim());
    const r = this.riskValue();
    const filtered = (this.detail()?.passengers ?? []).filter(
      (p) => (!r || p.riskLevel === r) && (!q || fold(`${p.fullName} ${p.documentNumber}`).includes(q)),
    );
    return this.sort.apply(filtered, PAX_SORT);
  });

  ngOnInit(): void {
    void this.load();
  }

  async load(): Promise<void> {
    this.error.set('');
    try {
      this.detail.set(await firstValueFrom(this.api.get<FlightDetail>(`/api/vuelos/${this.data.flightId}`)));
    } catch {
      this.error.set('No se pudo cargar el vuelo');
    }
  }
}
