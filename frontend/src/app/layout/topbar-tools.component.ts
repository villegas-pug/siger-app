// Herramientas de la barra superior (base.html): periodo operativo, búsqueda global y alertas. Mismas reglas y textos que la v1.
import { ChangeDetectionStrategy, Component, ElementRef, HostListener, computed, effect, inject, signal, viewChild } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { firstValueFrom } from 'rxjs';
import { ApiService, apiMessage } from '../core/api/api.service';
import { PeriodService } from '../core/period/period.service';
import { ToastService } from '../core/ui/toast.service';
import { SessionService } from '../core/auth/session.service';
import { SyncService } from '../core/sync/sync.service';
import { Alert, AlertsResponse } from '../domain/models/platform.model';
import { SearchResponse } from '../domain/models/flights.model';
import { looksLikeFlightQuery } from '../domain/rules/search.rules';
import { addDays, fmtShort, todayLima } from '../shared/utils/dates';
import { riskClass } from '../domain/rules/score.rules';

@Component({
  selector: 'app-topbar-tools',
  imports: [ReactiveFormsModule, RouterLink, MatButtonModule, MatFormFieldModule, MatInputModule],
  templateUrl: './topbar-tools.component.html',
  styleUrl: './topbar-tools.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TopbarToolsComponent {
  private readonly api = inject(ApiService);
  private readonly router = inject(Router);
  private readonly toast = inject(ToastService);
  private readonly el = inject(ElementRef<HTMLElement>);
  protected readonly period = inject(PeriodService);
  protected readonly session = inject(SessionService);
  protected readonly sync = inject(SyncService);
  protected readonly riskClass = riskClass;
  protected readonly fmtShort = fmtShort;

  // ----- Periodo -----
  protected readonly periodOpen = signal(false);
  protected readonly periodForm = new FormGroup({
    from: new FormControl('', { nonNullable: true }),
    to: new FormControl('', { nonNullable: true }),
  });
  protected readonly periodLabel = computed(() => `${fmtShort(this.period.from())} — ${fmtShort(this.period.to())}`);

  openPeriod(): void {
    this.periodForm.setValue({ from: this.period.from(), to: this.period.to() });
    this.periodOpen.update((v) => !v);
  }

  quickPeriod(): void {
    this.periodForm.setValue({ from: todayLima(), to: addDays(todayLima(), 1) });
  }

  applyPeriod(): void {
    const { from, to } = this.periodForm.getRawValue();
    const error = this.period.apply(from, to);
    if (error) {
      this.toast.error(error);
      return;
    }
    this.periodOpen.set(false);
    this.toast.info(`Periodo aplicado: ${fmtShort(from)} — ${fmtShort(to)}`);
  }

  // ----- Filtros rápidos -----
  protected readonly filtersOpen = signal(false);

  toggleFilters(): void {
    this.filtersOpen.update((v) => !v);
  }

  /** "Aplicar periodo" del panel de filtros: reaplica el periodo vigente (recarga las vistas que lo usan). */
  applyCurrentPeriod(): void {
    const error = this.period.apply(this.period.from(), this.period.to());
    if (error) {
      this.toast.error(error);
      return;
    }
    this.filtersOpen.set(false);
    this.toast.info(`Periodo aplicado: ${fmtShort(this.period.from())} — ${fmtShort(this.period.to())}`);
  }

  // ----- Búsqueda global -----
  protected readonly query = signal('');
  protected readonly searchOpen = signal(false);
  protected readonly searchBusy = signal(false);
  protected readonly searchError = signal('');
  protected readonly results = signal<SearchResponse | null>(null);
  private searchTimer: ReturnType<typeof setTimeout> | null = null;
  private searchSeq = 0;

  // En móvil (<600 px) la búsqueda se abre como capa a pantalla completa.
  protected readonly mobileSearch = signal(false);
  private readonly searchInput = viewChild<ElementRef<HTMLInputElement>>('searchInput');

  openMobileSearch(): void {
    this.mobileSearch.set(true);
    setTimeout(() => this.searchInput()?.nativeElement.focus(), 0);
  }

  closeMobileSearch(): void {
    this.mobileSearch.set(false);
    this.searchOpen.set(false);
  }

  onQuery(value: string): void {
    this.query.set(value);
    this.activeHit.set(-1);
    if (this.searchTimer) clearTimeout(this.searchTimer);
    if (value.trim().length < 2) {
      this.searchOpen.set(false);
      this.results.set(null);
      return;
    }
    this.searchTimer = setTimeout(() => void this.search(value), 180);
  }

  private async search(value: string): Promise<void> {
    const seq = ++this.searchSeq;
    this.searchBusy.set(true);
    this.searchError.set('');
    this.searchOpen.set(true);
    try {
      const res = await firstValueFrom(this.api.get<SearchResponse>('/api/search', { q: value.trim() }));
      if (seq === this.searchSeq) this.results.set(res);
    } catch (err) {
      if (seq === this.searchSeq) this.searchError.set(apiMessage(err, 'No se pudo completar la búsqueda. Pulse Enter para abrir el padrón.'));
    } finally {
      if (seq === this.searchSeq) this.searchBusy.set(false);
    }
  }

  /** Resultado activo con ↑/↓ (índice sobre pasajeros y luego vuelos); -1 = ninguno. */
  protected readonly activeHit = signal(-1);

  protected moveHit(delta: number, e: Event): void {
    const r = this.results();
    if (!this.searchOpen() || !r) return;
    e.preventDefault();
    const total = r.passengers.length + r.flights.length;
    if (!total) return;
    this.activeHit.update((i) => (i + delta + total + (i < 0 && delta < 0 ? 1 : 0)) % total);
  }

  protected onEnter(e: Event): void {
    const r = this.results();
    const i = this.activeHit();
    if (this.searchOpen() && r && i >= 0) {
      e.preventDefault();
      if (i < r.passengers.length) this.openPassenger(r.passengers[i].id);
      else this.openFlight(r.flights[i - r.passengers.length].flightCode);
      return;
    }
    this.submitSearch();
  }

  submitSearch(): void {
    const q = this.query().trim();
    if (!q) {
      this.toast.info('Ingrese un nombre, documento, PNR, vuelo o ruta.');
      return;
    }
    this.closeMobileSearch();
    const target = looksLikeFlightQuery(q) ? '/vuelos' : '/vuelos/pasajeros';
    void this.router.navigate([target], { queryParams: { q } });
  }

  openPassenger(id: number): void {
    this.closeMobileSearch();
    void this.router.navigate(['/vuelos/pasajeros', id]);
  }

  openFlight(code: string): void {
    this.closeMobileSearch();
    void this.router.navigate(['/vuelos'], { queryParams: { q: code } });
  }

  // ----- Sincronización (solo administrador) -----
  protected readonly syncOpen = signal(false);

  toggleSync(): void {
    this.syncOpen.update((v) => !v);
  }

  constructor() {
    // Reanuda trabajos que sigan activos al entrar (v1: fetchJobs al cargar).
    effect(() => {
      if (this.session.isAdmin()) void this.sync.resume();
    });
  }

  // ----- Alertas -----
  protected readonly alertsOpen = signal(false);
  protected readonly alerts = signal<AlertsResponse | null>(null);
  protected readonly alertsError = signal('');

  async toggleAlerts(): Promise<void> {
    this.alertsOpen.update((v) => !v);
    if (this.alertsOpen()) await this.loadAlerts();
  }

  async loadAlerts(): Promise<void> {
    this.alertsError.set('');
    try {
      this.alerts.set(await firstValueFrom(this.api.get<AlertsResponse>('/api/alerts')));
    } catch (err) {
      this.alertsError.set(apiMessage(err, 'No se pudieron cargar alertas.'));
    }
  }

  openAlert(a: Alert): void {
    this.alertsOpen.set(false);
    // DEV-14: las alertas SYNC abren el panel de sincronización (la v1 enlazaba al JSON de /api/sync/jobs/).
    if (a.tag === 'SYNC') {
      this.syncOpen.set(true);
      return;
    }
    void this.router.navigate([a.href], { queryParams: a.queryParams ?? {} });
  }

  alertClass(level: Alert['level']): string {
    return riskClass(level);
  }

  @HostListener('document:click', ['$event.target'])
  onDocClick(target: EventTarget | null): void {
    if (!(target instanceof Node) || this.el.nativeElement.contains(target)) return;
    this.periodOpen.set(false);
    this.searchOpen.set(false);
    this.syncOpen.set(false);
    this.filtersOpen.set(false);
    this.alertsOpen.set(false);
  }

  @HostListener('document:keydown.escape')
  onEsc(): void {
    this.mobileSearch.set(false);
    this.periodOpen.set(false);
    this.searchOpen.set(false);
    this.syncOpen.set(false);
    this.filtersOpen.set(false);
    this.alertsOpen.set(false);
  }
}
