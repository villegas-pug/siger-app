// Tablero principal (core/views.py:229-303, dashboard.html). KPIs y gráficos se calculan sobre el periodo operativo (DEV-03).
import { SortColumn, SortHeaderDirective, TableSort } from '../../shared/ui/table-sort';
import { ChangeDetectionStrategy, Component, inject, resource, signal, computed } from '@angular/core';
import { RouterLink } from '@angular/router';
import { NgxEchartsDirective } from 'ngx-echarts';
import type { EChartsCoreOption } from 'echarts/core';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { firstValueFrom } from 'rxjs';
import { ApiService } from '../../core/api/api.service';
import { SessionService } from '../../core/auth/session.service';
import { DashboardResponse } from '../../domain/models/platform.model';
import { Flight } from '../../domain/models/flights.model';
import { riskClass } from '../../domain/rules/score.rules';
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
  imports: [SortHeaderDirective, RouterLink, NgxEchartsDirective, MatButtonModule, MatIconModule, RadarLimComponent],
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
  protected readonly session = inject(SessionService);
  protected readonly period = inject(PeriodService);
  private readonly toast = inject(ToastService);

  protected readonly fmtDateTime = fmtDateTime;
  protected readonly fmtDate = fmtDate;
  protected readonly nf = nf;
  protected readonly riskClass = riskClass;
  protected readonly calculating = signal(false);

  protected readonly data = resource({
    params: () => ({ from: this.period.from(), to: this.period.to() }),
    loader: async ({ params }) =>
      firstValueFrom(this.api.get<DashboardResponse>('/api/dashboard', { date_from: params.from, date_to: params.to })),
  });

  protected readonly donut = computed<EChartsCoreOption | null>(() => {
    const d = this.data.value();
    if (!d) return null;
    const total = d.distribution.reduce((s, x) => s + x.n, 0);
    return {
      tooltip: { trigger: 'item' },
      legend: { bottom: 0, icon: 'circle' },
      series: [{
        type: 'pie', radius: ['55%', '78%'], center: ['50%', '45%'], avoidLabelOverlap: true,
        label: { show: true, position: 'center', formatter: `{a|${nf(total)}}\n{b|Registros}`, rich: { a: { fontSize: 22, fontWeight: 700, color: '#062a55' }, b: { fontSize: 12, color: '#5f6f85' } } },
        data: d.distribution.map((x, i) => ({ name: x.label, value: x.n, itemStyle: { color: ['#f97316', '#f4b400', '#16a34a'][i] } })),
      }],
      aria: { enabled: true },
    };
  });

  protected readonly natBars = computed<EChartsCoreOption | null>(() => {
    const d = this.data.value();
    if (!d || !d.nationalities.length) return null;
    return {
      grid: { left: 8, right: 36, top: 8, bottom: 8, containLabel: true },
      tooltip: { trigger: 'axis', axisPointer: { type: 'shadow' } },
      xAxis: { type: 'value', axisLabel: { formatter: '{value}%' }, splitLine: { lineStyle: { color: '#eef2f7' } } },
      yAxis: { type: 'category', inverse: true, data: d.nationalities.map((x) => x.label) },
      series: [{ type: 'bar', data: d.nationalities.map((x) => x.pct), itemStyle: { color: '#2563eb', borderRadius: [0, 6, 6, 0] }, label: { show: true, position: 'right', formatter: '{c}%' } }],
    };
  });

  protected readonly kpiCards = computed(() => {
    const k = this.data.value()?.kpis;
    if (!k) return [];
    return [
      { label: 'Riesgo alto', display: nf(k.alto + k.extremo), caption: 'Pasajeros priorizados', tone: 'high' },
      { label: 'Riesgo medio', display: nf(k.medio), caption: 'Pasajeros en monitoreo', tone: 'medium' },
      { label: 'Riesgo bajo', display: nf(k.bajo), caption: 'Sin incidencias', tone: 'low' },
      { label: 'Total pasajeros', display: nf(k.total), caption: 'Manifiestos procesados', tone: '' },
      { label: 'Total vuelos', display: nf(k.flights), caption: 'Vuelos registrados', tone: '' },
      { label: 'Cobertura score', display: `${k.coverage}%`, caption: 'Evaluación ATSG activa', tone: '' },
    ];
  });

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
