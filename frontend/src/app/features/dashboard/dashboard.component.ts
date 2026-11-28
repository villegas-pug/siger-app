import { MetricIconComponent } from '../../shared/ui/metric-icon.component';
import { OperationalScoreComponent } from '../../shared/ui/operational-score.component';
import { OperationalBadgeComponent } from '../../shared/ui/operational-badge.component';
// Tablero principal (core/views.py:229-303, dashboard.html). KPIs y gráficos se calculan sobre el periodo operativo (DEV-03).
import { SortColumn, SortHeaderDirective, TableSort } from '../../shared/ui/table-sort';
import { ChangeDetectionStrategy, Component, ElementRef, afterRenderEffect, inject, resource, signal, computed, viewChild } from '@angular/core';
import { PRIMARY_OUTLET, Router, RouterLink } from '@angular/router';
import { NgxEchartsDirective } from 'ngx-echarts';
import { labeledBars, riskColor } from '../../core/charts/chart-options';
import { ViewportService } from '../../core/layout/viewport.service';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { firstValueFrom } from 'rxjs';
import { ApiService } from '../../core/api/api.service';
import { SessionService } from '../../core/auth/session.service';
import { DashboardResponse } from '../../domain/models/platform.model';
import { Flight } from '../../domain/models/flights.model';
import { riskTone } from '../../shared/ui/operational-appearance';
import { fmtDate, fmtDateTime } from '../../shared/utils/dates';
import { nf } from '../../shared/utils/text';
import { ToastService } from '../../core/ui/toast.service';
import { apiMessage } from '../../core/api/api.service';
import { PeriodService } from '../../core/period/period.service';
import { RadarLimComponent } from './radar-lim.component';

const DASH_FLIGHT_SORT = {
  code: { type: 'text', get: (f: Flight) => f.flightCode },
  airline: { type: 'text', get: (f: Flight) => f.airline },
  origin: { type: 'text', get: (f: Flight) => f.originCode },
  destination: { type: 'text', get: (f: Flight) => f.destinationCode },
  departure: { type: 'date', get: (f: Flight) => f.departureTime },
  pax: { type: 'number', get: (f: Flight) => f.passengerCount },
  risk: { type: 'risk', get: (f: Flight) => f.riskLevel },
} satisfies Record<string, SortColumn<Flight>>;

@Component({
  selector: 'app-dashboard',
  imports: [MetricIconComponent, OperationalScoreComponent, OperationalBadgeComponent, SortHeaderDirective, RouterLink, NgxEchartsDirective, MatButtonModule, MatIconModule, RadarLimComponent],
  templateUrl: './dashboard.component.html',
  styleUrl: './dashboard.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DashboardComponent {
  protected readonly sort = new TableSort();
  protected sortedFlights(flights: Flight[]): Flight[] {
    return this.sort.apply(flights, DASH_FLIGHT_SORT);
  }
  private readonly api = inject(ApiService);
  private readonly router = inject(Router);
  private readonly isMobile = inject(ViewportService).isMobile;
  private readonly radarSection = viewChild<unknown, ElementRef<HTMLElement>>('radarSection', { read: ElementRef });
  protected readonly session = inject(SessionService);
  protected readonly period = inject(PeriodService);
  private readonly toast = inject(ToastService);

  protected readonly fmtDateTime = fmtDateTime;
  protected readonly fmtDate = fmtDate;
  protected readonly nf = nf;
  protected readonly riskTone = riskTone;
  protected readonly calculating = signal(false);

  protected readonly data = resource({
    params: () => ({ from: this.period.from(), to: this.period.to() }),
    loader: async ({ params }) =>
      firstValueFrom(this.api.get<DashboardResponse>('/api/dashboard', { date_from: params.from, date_to: params.to })),
  });

  protected readonly dashboard = computed(() => this.data.hasValue() ? this.data.value() : undefined);

  protected readonly distributionBars = computed(() => {
    const rows = this.dashboard()?.distribution;
    return rows ? labeledBars(rows, { unit: 'Pasajeros', mobile: this.isMobile(), color: riskColor }) : null;
  });

  protected readonly natBars = computed(() => {
    const rows = this.dashboard()?.nationalities;
    return rows?.length ? labeledBars(
      rows.map((row) => ({ label: row.label, n: row.pct })),
      { unit: 'Pasajeros (%)', mobile: this.isMobile(), percent: true },
    ) : null;
  });

  protected readonly kpiCards = computed(() => {
    const k = this.dashboard()?.kpis;
    if (!k) return [];
    return [
      { label: 'Riesgo alto y extremo', display: nf(k.alto + k.extremo), caption: 'Pasajeros priorizados', tone: 'high', icon: 'warning' },
      { label: 'Cobertura score', display: `${k.coverage}%`, caption: 'Pasajeros con score', tone: 'teal', icon: 'fact_check' },
      { label: 'Riesgo medio', display: nf(k.medio), caption: 'Pasajeros en monitoreo', tone: 'medium', icon: 'visibility' },
      { label: 'Riesgo bajo', display: nf(k.bajo), caption: 'Sin incidencias', tone: 'low', icon: 'shield' },
      { label: 'Total pasajeros', display: nf(k.total), caption: 'Manifiestos procesados', tone: 'info', icon: 'groups' },
      { label: 'Total vuelos', display: nf(k.flights), caption: 'Vuelos registrados', tone: 'info', icon: 'flight' },
    ];
  });

  constructor() {
    afterRenderEffect((onCleanup) => {
      const url = this.router.lastSuccessfulNavigation()?.finalUrl;
      const radar = this.radarSection()?.nativeElement;
      if (!radar || this.data.isLoading() || url?.fragment !== 'radar' || url.root.children[PRIMARY_OUTLET]?.segments.length) return;
      const frame = requestAnimationFrame(() => radar.scrollIntoView({ block: 'start' }));
      onCleanup(() => cancelAnimationFrame(frame));
    });
  }

  async calculateScores(): Promise<void> {
    this.calculating.set(true);
    try {
      const job = await firstValueFrom(this.api.post<{ id: number; message?: string }>('/api/sync/jobs', { module: 'SCORE' }));
      this.toast.info(job.message ?? 'Cálculo de scores en segundo plano.');
      await this.pollJob(job.id);
      this.data.reload();
    } catch (err) {
      this.toast.error(apiMessage(err, 'No se pudo iniciar el cálculo de scores.'));
    } finally {
      this.calculating.set(false);
    }
  }

  private async pollJob(id: number): Promise<void> {
    for (let i = 0; i < 60; i++) {
      const job = await firstValueFrom(this.api.get<{ status: string; records: number; error: string }>('/api/sync/jobs', { id }));
      if (job.status === 'SUCCESS') {
        this.toast.ok(`Scores calculados: ${job.records} pasajeros.`);
        return;
      }
      if (job.status === 'ERROR') throw new Error(job.error || 'El cálculo de scores no se completó.');
      await new Promise((r) => setTimeout(r, 1000));
    }
  }

}
