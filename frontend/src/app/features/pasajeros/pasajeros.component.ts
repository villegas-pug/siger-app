import { MatMenuModule } from '@angular/material/menu';
import { RowActionsComponent } from '../../shared/ui/row-actions.component';
import { OperationalScoreComponent } from '../../shared/ui/operational-score.component';
import { OperationalBadgeComponent } from '../../shared/ui/operational-badge.component';
// Padrón de pasajeros (vuelos/views.py:104-143, pasajeros_list.html). Filtros q y riesgo, orden por score y paginación.
import { MatDialog } from '@angular/material/dialog';
import { FichaDialogComponent } from './ficha-dialog.component';
import { SortColumn, SortHeaderDirective, TableSort } from '../../shared/ui/table-sort';
import { Latest } from '../../shared/utils/latest';
import { ChangeDetectionStrategy, Component, inject, signal, computed } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, ReactiveFormsModule } from '@angular/forms';
import { ActivatedRoute } from '@angular/router';
import { RouterLink } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { firstValueFrom } from 'rxjs';
import { ApiService, apiMessage } from '../../core/api/api.service';
import { SessionService } from '../../core/auth/session.service';
import { Page } from '../../domain/models/common.model';
import { PassengerRow } from '../../domain/models/flights.model';
import { fmtDate } from '../../shared/utils/dates';
import { PeriodService } from '../../core/period/period.service';
import { PagerComponent } from '../../shared/ui/pager.component';
import { nf } from '../../shared/utils/text';

const PASSENGER_SORT = {
  name: { type: 'text', get: (r: PassengerRow) => r.fullName },
  doc: { type: 'text', get: (r: PassengerRow) => `${r.documentType} ${r.documentNumber}` },
  nationality: { type: 'text', get: (r: PassengerRow) => r.nationality },
  flight: { type: 'text', get: (r: PassengerRow) => r.flightCode },
  pnr: { type: 'text', get: (r: PassengerRow) => r.pnr },
  seat: { type: 'text', get: (r: PassengerRow) => r.seat },
  risk: { type: 'risk', get: (r: PassengerRow) => r.riskLevel },
  score: { type: 'number', get: (r: PassengerRow) => r.score },
} satisfies Record<string, SortColumn<PassengerRow>>;

@Component({
  selector: 'app-pasajeros',
  imports: [MatMenuModule, RowActionsComponent, OperationalScoreComponent, OperationalBadgeComponent, SortHeaderDirective, ReactiveFormsModule, RouterLink, MatButtonModule, MatFormFieldModule, MatInputModule, MatSelectModule, PagerComponent],
  templateUrl: './pasajeros.component.html',
  styleUrl: './pasajeros.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PasajerosComponent {
  protected readonly sort = new TableSort();
  protected readonly rows = computed(() => this.sort.apply(this.result()?.items ?? [], PASSENGER_SORT));
  private readonly latest = new Latest();
  private readonly api = inject(ApiService);
  private readonly dialog = inject(MatDialog);
  private readonly route = inject(ActivatedRoute);
  private readonly period = inject(PeriodService);
  protected readonly session = inject(SessionService);
  protected readonly nf = nf;
  protected readonly fmtDate = fmtDate;

  protected readonly form = new FormGroup({
    q: new FormControl('', { nonNullable: true }),
    risk: new FormControl('', { nonNullable: true }),
  });
  protected readonly applied = signal<Record<string, string>>({});
  protected readonly page = signal(1);
  protected readonly result = signal<Page<PassengerRow> | null>(null);
  protected readonly error = signal('');

  openFicha(p: PassengerRow): void {
    this.dialog.open(FichaDialogComponent, { data: { passengerId: p.id }, width: '720px', maxWidth: '96vw' });
  }

  constructor() {
    this.route.queryParamMap.pipe(takeUntilDestroyed()).subscribe((params) => {
      this.form.reset({ q: params.get('q') ?? '', risk: params.get('risk') ?? '' });
      this.submit();
    });
  }

  submit(): void {
    this.applied.set({ ...this.form.getRawValue() });
    this.page.set(1);
    void this.load();
  }

  clear(): void {
    this.form.reset({ q: '', risk: '' });
    this.applied.set({});
    this.page.set(1);
    void this.load();
  }

  goPage(p: number): void {
    this.page.set(p);
    void this.load();
  }

  async load(): Promise<void> {
    this.error.set('');
    const ticket = this.latest.next();
    try {
      const res = await firstValueFrom(this.api.get<Page<PassengerRow>>('/api/pasajeros', { ...this.applied(), page: this.page(), date_from: this.period.from(), date_to: this.period.to() }));
      if (this.latest.isCurrent(ticket)) this.result.set(res);
    } catch (err) {
      if (!this.latest.isCurrent(ticket)) return;
      this.error.set(apiMessage(err, 'No se pudo cargar el padrón de pasajeros.'));
    }
  }
}
