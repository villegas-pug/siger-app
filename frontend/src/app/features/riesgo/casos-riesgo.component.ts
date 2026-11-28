import { OperationalBadgeComponent } from '../../shared/ui/operational-badge.component';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
// Matriz de casos de riesgo migratorio (riesgo/views.py, templates/riesgo/casos_riesgo.html): 4 pestañas y detalle.
import { SortColumn, SortHeaderDirective, TableSort } from '../../shared/ui/table-sort';
import { Latest } from '../../shared/utils/latest';
import { ChangeDetectionStrategy, Component, inject, signal, computed } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { firstValueFrom } from 'rxjs';
import { ApiService, apiMessage } from '../../core/api/api.service';
import { CaseDetail, CasesResponse, CaseTab, RiskCase, SIMAnnulment } from '../../domain/models/risk.model';
import { fmtDate, fmtDateTime } from '../../shared/utils/dates';
import { PagerComponent } from '../../shared/ui/pager.component';
import { nf } from '../../shared/utils/text';

const TABS: { key: CaseTab; label: string }[] = [
  { key: 'contactos', label: 'Contactos PNR' },
  { key: 'rutas', label: 'Rutas recurrentes' },
  { key: 'coincidentes', label: 'Viajes coincidentes' },
  { key: 'sim', label: 'Anulaciones SIM' },
];

const LEVELS = [
  { v: '', l: 'Todos los niveles' },
  { v: 'PRIORITARIO', l: 'Prioritario' },
  { v: 'ALTO', l: 'Alto' },
  { v: 'RELEVANTE', l: 'Relevante' },
  { v: 'MEDIO', l: 'Medio' },
  { v: 'INFORMATIVO', l: 'Informativo' },
];

const SIM_SORT = {
  level: { type: 'risk', get: (s: SIMAnnulment) => s.reviewLevel },
  name: { type: 'text', get: (s: SIMAnnulment) => s.passengerName },
  doc: { type: 'text', get: (s: SIMAnnulment) => `${s.documentType} ${s.documentNumber}` },
  nationality: { type: 'text', get: (s: SIMAnnulment) => s.nationality },
  movement: { type: 'text', get: (s: SIMAnnulment) => s.movementType },
  post: { type: 'text', get: (s: SIMAnnulment) => s.postName },
  reason: { type: 'text', get: (s: SIMAnnulment) => s.riskCaseLabel || s.reason },
} satisfies Record<string, SortColumn<SIMAnnulment>>;

const CASE_SORT = {
  level: { type: 'risk', get: (c: RiskCase) => c.linkLevel },
  kind: { type: 'text', get: (c: RiskCase) => c.caseType },
  shared: { type: 'text', get: (c: RiskCase) => c.sharedData },
  occurrences: { type: 'number', get: (c: RiskCase) => c.occurrences },
  passengers: { type: 'number', get: (c: RiskCase) => c.passengerCount },
  name: { type: 'text', get: (c: RiskCase) => c.passengerName || c.title },
  route: { type: 'text', get: (c: RiskCase) => c.route },
  flights: { type: 'number', get: (c: RiskCase) => c.flightCount },
  period: { type: 'date', get: (c: RiskCase) => c.firstDate },
} satisfies Record<string, SortColumn<RiskCase>>;

@Component({
  selector: 'app-casos-riesgo',
  imports: [OperationalBadgeComponent, SortHeaderDirective, ReactiveFormsModule, MatButtonModule, MatFormFieldModule, MatInputModule, MatSelectModule, PagerComponent],
  templateUrl: './casos-riesgo.component.html',
  styleUrl: './casos-riesgo.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CasosRiesgoComponent {
  protected readonly sort = new TableSort();
  protected readonly simRows = computed(() => this.sort.apply(this.data()?.sim ?? [], SIM_SORT));
  protected readonly caseRows = computed(() => this.sort.apply(this.data()?.cases ?? [], CASE_SORT));
  private readonly latest = new Latest();
  private readonly api = inject(ApiService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  protected readonly tabs = TABS;
  protected readonly levels = LEVELS;
  protected readonly nf = nf;
  protected readonly fmtDate = fmtDate;
  protected readonly fmtDateTime = fmtDateTime;

  protected readonly tab = signal<CaseTab>(this.initialTab());
  protected readonly page = signal(1);
  protected readonly data = signal<CasesResponse | null>(null);
  protected readonly error = signal('');
  protected readonly detail = signal<CaseDetail | SIMAnnulment | null>(null);
  protected readonly detailError = signal('');

  protected readonly form = new FormGroup({
    q: new FormControl('', { nonNullable: true }),
    nivel: new FormControl('', { nonNullable: true }),
  });
  protected readonly applied = signal<Record<string, string>>({});

  constructor() {
    void this.load();
    this.route.queryParamMap.pipe(takeUntilDestroyed()).subscribe(() => {
      const tab = this.initialTab();
      if (tab === this.tab()) return;
      this.tab.set(tab);
      this.page.set(1);
      this.detail.set(null);
      void this.load();
    });
  }

  private initialTab(): CaseTab {
    const t = this.route.snapshot.queryParamMap.get('tab') as CaseTab | null;
    return t && TABS.some((x) => x.key === t) ? t : 'rutas';
  }

  setTab(t: CaseTab): void {
    this.tab.set(t);
    this.page.set(1);
    this.detail.set(null);
    void this.router.navigate([], { queryParams: { tab: t }, replaceUrl: true });
    void this.load();
  }

  submit(): void {
    this.applied.set({ ...this.form.getRawValue() });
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
      const res = await firstValueFrom(this.api.get<CasesResponse>('/api/riesgo/casos', { tab: this.tab(), page: this.page(), ...this.applied() }));
      if (this.latest.isCurrent(ticket)) this.data.set(res);
    } catch (err) {
      if (!this.latest.isCurrent(ticket)) return;
      this.error.set(apiMessage(err, 'No se pudo cargar la matriz de casos.'));
    }
  }

  async open(row: RiskCase | SIMAnnulment): Promise<void> {
    this.detailError.set('');
    try {
      if (this.tab() === 'sim') {
        this.detail.set(await firstValueFrom(this.api.get<SIMAnnulment>(`/api/riesgo/sim/${row.id}`)));
      } else {
        this.detail.set(await firstValueFrom(this.api.get<CaseDetail>(`/api/riesgo/casos/${row.id}`)));
      }
    } catch (err) {
      this.detailError.set(apiMessage(err, 'No se pudo abrir el detalle.'));
    }
  }

  isSim(d: CaseDetail | SIMAnnulment): d is SIMAnnulment {
    return 'movementId' in d;
  }

  asCase(d: CaseDetail | SIMAnnulment): CaseDetail {
    return d as CaseDetail;
  }

  asSim(d: CaseDetail | SIMAnnulment): SIMAnnulment {
    return d as SIMAnnulment;
  }

  asCaseRow(r: RiskCase | SIMAnnulment): RiskCase {
    return r as RiskCase;
  }

  asSimRow(r: RiskCase | SIMAnnulment): SIMAnnulment {
    return r as SIMAnnulment;
  }

  closeDetail(): void {
    this.detail.set(null);
  }

}
