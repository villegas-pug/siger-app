import { OperationalBadgeComponent } from '../../shared/ui/operational-badge.component';
// Centro de Control de Vuelos (vuelos/views.py:37-101, vuelos_list.html). Filtros del GET, orden según q/periodo y paginación de 50.
import { SortColumn, SortHeaderDirective, TableSort } from '../../shared/ui/table-sort';
import { Latest } from '../../shared/utils/latest';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule } from '@angular/forms';
import { ActivatedRoute } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { MatIconModule } from '@angular/material/icon';
import { firstValueFrom } from 'rxjs';
import { ApiService } from '../../core/api/api.service';
import { MatDialog } from '@angular/material/dialog';
import { VueloDetalleDialogComponent } from './vuelo-detalle-dialog.component';
import { PeriodService } from '../../core/period/period.service';
import { Flight } from '../../domain/models/flights.model';
import { Page } from '../../domain/models/common.model';
import { fmtDate, fmtDateTime } from '../../shared/utils/dates';
import { nf } from '../../shared/utils/text';
import { PagerComponent } from '../../shared/ui/pager.component';

const FLIGHT_SORT = {
  code: { type: 'text', get: (f: Flight) => f.flightCode },
  airline: { type: 'text', get: (f: Flight) => f.airline },
  origin: { type: 'text', get: (f: Flight) => f.originCode },
  destination: { type: 'text', get: (f: Flight) => f.destinationCode },
  departure: { type: 'date', get: (f: Flight) => f.departureTime },
  arrival: { type: 'date', get: (f: Flight) => f.arrivalTime },
  operation: { type: 'text', get: (f: Flight) => f.operationType },
  pax: { type: 'number', get: (f: Flight) => f.passengerCount },
  risk: { type: 'risk', get: (f: Flight) => f.riskLevel },
} satisfies Record<string, SortColumn<Flight>>;

@Component({
  selector: 'app-vuelos',
  imports: [OperationalBadgeComponent, SortHeaderDirective, ReactiveFormsModule, MatButtonModule, MatFormFieldModule, MatInputModule, MatSelectModule, MatIconModule, PagerComponent],
  templateUrl: './vuelos.component.html',
  styleUrl: './vuelos.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class VuelosComponent {
  protected readonly sort = new TableSort();
  protected readonly rows = computed(() => this.sort.apply(this.result()?.items ?? [], FLIGHT_SORT));
  private readonly latest = new Latest();
  private readonly api = inject(ApiService);
  private readonly dialog = inject(MatDialog);
  private readonly route = inject(ActivatedRoute);
  protected readonly period = inject(PeriodService);
  protected readonly fmtDateTime = fmtDateTime;
  protected readonly fmtDate = fmtDate;
  protected readonly nf = nf;

  protected readonly form = new FormGroup({
    q: new FormControl('', { nonNullable: true }),
    origin: new FormControl('', { nonNullable: true }),
    destination: new FormControl('', { nonNullable: true }),
    airline: new FormControl('', { nonNullable: true }),
    status: new FormControl('', { nonNullable: true }),
    operation: new FormControl('', { nonNullable: true }),
    risk: new FormControl('', { nonNullable: true }),
  });

  /** Filtros aplicados (se actualizan al pulsar Filtrar). */
  protected readonly applied = signal<Record<string, string>>({});
  protected readonly page = signal(1);
  protected readonly result = signal<Page<Flight> | null>(null);
  protected readonly loading = signal(false);
  protected readonly error = signal('');
  protected readonly activeFilters = computed(() => Object.values(this.applied()).filter(Boolean).length);

  openDetail(f: Flight): void {
    this.dialog.open(VueloDetalleDialogComponent, { data: { flightId: f.id }, width: '980px', maxWidth: '96vw' });
  }

  constructor() {
    const q = this.route.snapshot.queryParamMap.get('q') ?? '';
    if (q) {
      this.form.patchValue({ q });
      this.applied.set({ q });
    }
    void this.load();
  }

  submit(): void {
    const v = this.form.getRawValue();
    this.applied.set({ ...v, origin: v.origin.toUpperCase(), destination: v.destination.toUpperCase() });
    this.page.set(1);
    void this.load();
  }

  clear(): void {
    this.form.reset({ q: '', origin: '', destination: '', airline: '', status: '', operation: '', risk: '' });
    this.applied.set({});
    this.page.set(1);
    void this.load();
  }

  goPage(p: number): void {
    this.page.set(p);
    void this.load();
  }

  async load(): Promise<void> {
    this.loading.set(true);
    this.error.set('');
    const f = this.applied();
    const ticket = this.latest.next();
    try {
      const res = await firstValueFrom(
        this.api.get<Page<Flight>>('/api/vuelos', {
          ...f,
          page: this.page(),
          date_from: this.period.from(),
          date_to: this.period.to(),
        }),
      );
      if (this.latest.isCurrent(ticket)) this.result.set(res);
    } catch {
      if (!this.latest.isCurrent(ticket)) return;
      this.error.set('No se pudo cargar el listado de vuelos.');
    } finally {
      if (this.latest.isCurrent(ticket)) this.loading.set(false);
    }
  }

  rowIndex(i: number): number {
    const r = this.result();
    return r ? (r.page - 1) * r.pageSize + i + 1 : i + 1;
  }
}
