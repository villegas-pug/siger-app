import { OperationalBadgeComponent } from '../../shared/ui/operational-badge.component';
import { OperationalScoreComponent } from '../../shared/ui/operational-score.component';
// "Ficha rápida" del padrón (pasajeros_list.html): ficha integral con consolidación ATSG, SIM-CALIDAD y SIM-ALERTA.
import { ChangeDetectionStrategy, Component, OnInit, computed, inject, signal } from '@angular/core';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatButtonModule } from '@angular/material/button';
import { RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { ApiService } from '../../core/api/api.service';
import { SessionService } from '../../core/auth/session.service';
import { PassengerFicha } from '../../domain/models/flights.model';
import { fmtDate, fmtDateTime } from '../../shared/utils/dates';

@Component({
  selector: 'app-ficha-dialog',
  imports: [OperationalBadgeComponent, OperationalScoreComponent, RouterLink, MatDialogModule, MatButtonModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <h2 mat-dialog-title>Ficha integral del pasajero</h2>
    <mat-dialog-content>
      <p class="muted small">Consolidación ATSG, SIM-CALIDAD y SIM-ALERTA.</p>
      @if (error()) {
        <div class="notice error" role="alert">{{ error() }} <button mat-button type="button" (click)="load()">Reintentar</button></div>
      } @else if (ficha(); as f) {
        <header class="hero">
          <span class="avatar" aria-hidden="true">{{ initials() }}</span>
          <div>
            <strong>{{ f.passenger.fullName }}</strong>
            <div class="small muted">{{ f.passenger.nationality }} · <app-operational-badge kind="type" [value]="f.passenger.documentType" /> {{ f.passenger.documentNumber }}</div>
            <div class="small muted">Nacimiento: {{ fmtDate(f.passenger.birthDate) }}</div>
          </div>
          <div class="final"><span class="small muted">Riesgo final</span><app-operational-badge kind="risk" [value]="f.passenger.riskLevel" /></div>
        </header>

        <section>
          <h3>Datos personales</h3>
          <dl class="kv">
            <div><dt>Sexo</dt><dd>{{ f.passenger.sex || '—' }}</dd></div>
            <div><dt>Edad</dt><dd>{{ f.passenger.ageAtTravel ?? '—' }}</dd></div>
            <div><dt>País de nacimiento</dt><dd>{{ f.passenger.birthCountry || '—' }}</dd></div>
            <div><dt>Correo</dt><dd>{{ f.passenger.email || '—' }}</dd></div>
            <div><dt>Teléfono</dt><dd>{{ f.passenger.phone || '—' }}</dd></div>
          </dl>
        </section>

        <section>
          <h3>Vuelo y manifiesto</h3>
          <dl class="kv">
            <div><dt>Vuelo</dt><dd>{{ f.flight?.flightCode || '—' }}</dd></div>
            <div><dt>Ruta</dt><dd>{{ f.flight ? f.flight.originCode + ' → ' + f.flight.destinationCode : '—' }}</dd></div>
            <div><dt>Salida</dt><dd>{{ fmtDateTime(f.flight?.departureTime) }}</dd></div>
            <div><dt>Asiento</dt><dd>{{ f.passenger.seat || '—' }}</dd></div>
            <div><dt>PNR</dt><dd>{{ f.passenger.pnr || '—' }}</dd></div>
          </dl>
        </section>

        <section>
          <h3>Evaluación ATSG / SIM</h3>
          <dl class="kv">
            <div><dt>Score Total</dt><dd><app-operational-score [value]="f.passenger.score || f.passenger.scoreDetail.totalScore" /></dd></div>
            <div><dt>SIM Calidad</dt><dd>{{ f.passenger.simQuality || '—' }}</dd></div>
            <div><dt>SIM Alerta</dt><dd>{{ f.passenger.simAlertState ? 'SÍ' : 'NO' }}</dd></div>
          </dl>
          @if (f.factors.length) {
            <div class="chips">@for (x of f.factors; track x) { <span class="pill gray">{{ x }}</span> }</div>
          } @else {
            <p class="muted small">Sin factores adicionales.</p>
          }
        </section>
      } @else {
        <div class="skeleton" style="height: 160px"></div>
      }
    </mat-dialog-content>
    <mat-dialog-actions align="end">
      <button mat-stroked-button type="button" mat-dialog-close>Cerrar</button>
      @if (ficha(); as f) {
        <a mat-stroked-button [routerLink]="['/vuelos/pasajeros', f.passenger.id]" (click)="ref.close()">Abrir resumen ↗</a>
        @if (session.can('secundario')) {
          <a mat-flat-button color="primary" routerLink="/actas/nueva" [queryParams]="{ passenger_id: f.passenger.id }" (click)="ref.close()">Generar Acta Digital del Perfilamiento Secundario</a>
        }
      }
    </mat-dialog-actions>
  `,
  styles: [
    `
      .hero { display: flex; gap: 12px; align-items: center; flex-wrap: wrap; margin-bottom: 8px; }
      .hero .final { margin-left: auto; display: flex; flex-direction: column; align-items: flex-end; gap: 2px; }
      .avatar { width: 44px; height: 44px; border-radius: 50%; background: var(--navy2); color: #fff; display: grid; place-items: center; font-weight: 700; }
      h3 { margin: 12px 0 4px; font-size: 0.95rem; }
      .kv { display: grid; grid-template-columns: repeat(auto-fill, minmax(150px, 1fr)); gap: 8px 16px; margin: 0; }
      .kv dt { font-size: 0.72rem; text-transform: uppercase; color: var(--muted); font-weight: 700; letter-spacing: 0.05em; }
      .kv dd { margin: 2px 0 0; font-weight: 600; overflow-wrap: anywhere; }
      .chips { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 8px; }
    `,
  ],
})
export class FichaDialogComponent implements OnInit {
  protected readonly data = inject<{ passengerId: number }>(MAT_DIALOG_DATA);
  protected readonly ref = inject<MatDialogRef<FichaDialogComponent>>(MatDialogRef);
  private readonly api = inject(ApiService);
  protected readonly session = inject(SessionService);
  protected readonly fmtDate = fmtDate;
  protected readonly fmtDateTime = fmtDateTime;

  protected readonly ficha = signal<PassengerFicha | null>(null);
  protected readonly error = signal('');
  protected readonly initials = computed(() => {
    const n = this.ficha()?.passenger.fullName ?? '';
    return n.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w.charAt(0)).join('').toUpperCase();
  });

  ngOnInit(): void {
    void this.load();
  }

  async load(): Promise<void> {
    this.error.set('');
    try {
      this.ficha.set(await firstValueFrom(this.api.get<PassengerFicha>(`/api/pasajeros/${this.data.passengerId}/ficha`)));
    } catch {
      this.error.set('No se pudo cargar la ficha del pasajero.');
    }
  }
}
