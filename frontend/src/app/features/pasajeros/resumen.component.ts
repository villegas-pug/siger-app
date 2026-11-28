import { OperationalScoreComponent } from '../../shared/ui/operational-score.component';
import { MetricIconComponent } from '../../shared/ui/metric-icon.component';
import { OperationalBadgeComponent } from '../../shared/ui/operational-badge.component';
// Resumen operativo del pasajero (vuelos/views.py:256-302, resumen_pasajero.html): seis pestañas.
import { ChangeDetectionStrategy, Component, computed, inject, input, OnInit, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { firstValueFrom } from 'rxjs';
import { ApiService, apiMessage } from '../../core/api/api.service';
import { SessionService } from '../../core/auth/session.service';
import { PassengerSummary } from '../../domain/models/flights.model';
import { countryName, nationalityLabel } from '../../domain/rules/countries';
import { ageAt, fmtDate, fmtDateTime, todayLima } from '../../shared/utils/dates';
import { initials } from '../../shared/utils/text';

type Tab = 'personal' | 'vuelo' | 'riesgo' | 'itinerario' | 'pnr' | 'sim';

const TABS: { key: Tab; label: string }[] = [
  { key: 'personal', label: 'Información personal' },
  { key: 'vuelo', label: 'Información del vuelo' },
  { key: 'riesgo', label: 'Análisis de riesgo' },
  { key: 'itinerario', label: 'Itinerario completo' },
  { key: 'pnr', label: 'PNR / Reserva' },
  { key: 'sim', label: 'Alertas SIM' },
];

@Component({
  selector: 'app-resumen-pasajero',
  imports: [OperationalScoreComponent, MetricIconComponent, OperationalBadgeComponent, RouterLink, MatButtonModule],
  templateUrl: './resumen.component.html',
  styleUrl: './resumen.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ResumenPasajeroComponent implements OnInit {
  readonly id = input.required<string>();
  private readonly api = inject(ApiService);
  protected readonly session = inject(SessionService);
  protected readonly tabs = TABS;
  protected readonly tab = signal<Tab>('personal');
  protected readonly data = signal<PassengerSummary | null>(null);
  protected readonly error = signal('');
  protected readonly fmtDate = fmtDate;
  protected readonly fmtDateTime = fmtDateTime;
  protected readonly countryName = countryName;
  protected readonly nationalityLabel = nationalityLabel;
  protected readonly initials = initials;

  protected readonly age = computed(() => {
    const p = this.data()?.passenger;
    return p ? ageAt(p.birthDate, todayLima()) : null;
  });

  ngOnInit(): void {
    void this.load();
  }

  async load(): Promise<void> {
    this.error.set('');
    try {
      this.data.set(await firstValueFrom(this.api.get<PassengerSummary>(`/api/pasajeros/${this.id()}/resumen`)));
    } catch (err) {
      this.error.set(apiMessage(err, 'No se encontró el pasajero solicitado.'));
    }
  }

  setTab(t: Tab): void {
    this.tab.set(t);
  }

  print(): void {
    window.print();
  }

  dateOnly(v: string | null): string {
    return v ? fmtDate(v) : '—';
  }
}
