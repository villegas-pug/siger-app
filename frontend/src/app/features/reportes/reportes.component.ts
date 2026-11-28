import { MetricIconComponent } from '../../shared/ui/metric-icon.component';
import { OperationalBadgeComponent } from '../../shared/ui/operational-badge.component';
import { OperationalScoreComponent } from '../../shared/ui/operational-score.component';
// Reportes y Estadísticas (reportes/views.py, dashboards.py, reportes.js) con ECharts y filtros cruzados coherentes.
import { Latest } from '../../shared/utils/latest';
import { ChangeDetectionStrategy, Component, computed, effect, inject, input, linkedSignal, signal } from '@angular/core';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { toSignal } from '@angular/core/rxjs-interop';
import { NgxEchartsDirective } from 'ngx-echarts';
import type { EChartsCoreOption } from 'echarts/core';
import { MatButtonModule } from '@angular/material/button';
import { firstValueFrom } from 'rxjs';
import { ApiService, apiMessage } from '../../core/api/api.service';
import { PeriodService } from '../../core/period/period.service';
import { SessionService } from '../../core/auth/session.service';
import { ViewportService } from '../../core/layout/viewport.service';
import { CHART_COLORS as COLORS, labeledBars, resultColor, riskColor } from '../../core/charts/chart-options';
import { LabelN } from '../../domain/models/common.model';
import {
  EscritorioItem, EstandarItem, ReportDataset, SecundarioItem, daysOf, escritorioDashboard, estadisticas, estandarDashboard,
  estandarLevel, escRisk, riesgoAtsg, secRisk, secundarioDashboard, volumenes, ageBand,
} from '../../domain/rules/reportes.rules';
import { addDays, fmtDate, fmtShort, todayLima } from '../../shared/utils/dates';

type Tab = 'escritorio' | 'estandar' | 'secundario' | 'riesgo' | 'volumenes' | 'graficos';
type Dim = 'nacionalidad' | 'sexo' | 'ciudad' | 'aerolinea' | 'riesgo' | 'origen' | 'movimiento' | 'nivel' | 'edad';
interface Filter { dim: Dim; value: string }
interface TrendSeries { name: string; data: number[]; color: string; dashed?: boolean }

const TITLES: Record<Tab, string> = {
  graficos: 'Estadísticas de la plataforma',
  escritorio: 'Dashboard · Perfilamiento de Escritorio',
  estandar: 'Dashboard · Perfilamiento Estándar',
  secundario: 'Dashboard · Perfilamiento Secundario',
  riesgo: 'Reportes · Riesgo ATSG',
  volumenes: 'Reportes · Volúmenes operativos',
};
const DIM_LABEL: Record<Dim, string> = { nacionalidad: 'Nacionalidad', sexo: 'Sexo', ciudad: 'Ciudad', aerolinea: 'Aerolínea', riesgo: 'Riesgo', origen: 'Origen', movimiento: 'Movimiento', nivel: 'Nivel', edad: 'Edad' };

const METRICS: Record<string, readonly [icon: string, tone?: string]> = {
  'ESC-01': ['fact_check'], 'ESC-02': ['gpp_maybe', 'high'], 'ESC-03': ['percent', 'high'],
  'ESC-04': ['forward', 'teal'], 'ESC-05': ['verified', 'teal'], 'ESC-06': ['notifications_active', 'medium'],
  'ESC-07': ['groups'], 'ESC-08': ['show_chart'],
  'EST-01': ['fact_check'], 'EST-02': ['swap_horiz'], 'EST-03': ['shield', 'low'],
  'EST-04': ['warning', 'high'], 'EST-05': ['forward', 'teal'], 'EST-06': ['percent', 'teal'],
  'EST-07': ['verified', 'teal'], 'EST-08': ['forum'],
  'SEC-01': ['fact_check'], 'SEC-02': ['gpp_maybe', 'high'], 'SEC-03': ['percent', 'high'],
  'SEC-04': ['place'], 'SEC-05': ['leaderboard'], 'SEC-06': ['category'],
  'SEC-07': ['schedule'], 'SEC-08': ['notifications_active', 'medium'],
  'R-1': ['crisis_alert', 'extreme'], 'R-2': ['warning', 'high'], 'R-3': ['visibility', 'medium'],
  'R-4': ['shield', 'low'], 'R-5': ['flag', 'medium'], 'R-6': ['folder_open'],
  'V-1': ['desktop_windows'], 'V-2': ['flight'], 'V-3': ['fact_check', 'teal'],
  'V-4': ['description', 'teal'], 'V-5': ['warning', 'high'], 'V-6': ['groups'],
  'G-1': ['groups'], 'G-2': ['flight'], 'G-3': ['fact_check'],
  'G-4': ['description', 'teal'], 'G-5': ['folder_open', 'high'], 'G-6': ['event_busy'],
};

@Component({
  selector: 'app-reportes',
  imports: [MetricIconComponent, OperationalBadgeComponent, OperationalScoreComponent, NgxEchartsDirective, MatButtonModule, RouterLink],
  templateUrl: './reportes.component.html',
  styleUrl: './reportes.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ReportesComponent {
  private readonly latest = new Latest();
  /** Pestaña inicial según la ruta: /reportes → escritorio, /reportes/estadisticas → graficos. */
  readonly initialTab = input<Tab>('escritorio');
  private readonly api = inject(ApiService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly fragment = toSignal(this.route.fragment, { initialValue: this.route.snapshot.fragment });
  protected readonly period = inject(PeriodService);
  protected readonly session = inject(SessionService);
  private readonly viewport = inject(ViewportService);
  protected readonly titles = TITLES;
  protected readonly dimLabel = DIM_LABEL;
  protected readonly fmtDate = fmtDate;
  protected metric(code: string) {
    const [icon, tone = 'info'] = METRICS[code] ?? ['analytics'];
    return { icon, tone };
  }
  /** SVG: gráficos nítidos, accesibles y con elementos clicables (filtros cruzados). */
  protected readonly svg = { renderer: 'svg' as const };

  protected readonly tab = computed<Tab>(() => {
    if (this.initialTab() === 'graficos') return this.session.can('estadisticas') ? 'graficos' : 'escritorio';
    const fragment = this.fragment();
    switch (fragment) {
      case 'estandar': case 'secundario': case 'riesgo': case 'volumenes': return fragment;
      default: return 'escritorio';
    }
  });
  protected readonly data = signal<ReportDataset | null>(null);
  protected readonly loading = signal(false);
  protected readonly error = signal('');
  protected readonly filters = linkedSignal<Tab, Filter[]>({ source: this.tab, computation: () => [] });

  protected readonly tabs = computed(() => {
    const all: { key: Tab; label: string }[] = [
      { key: 'escritorio', label: 'Escritorio' }, { key: 'estandar', label: 'Estándar' }, { key: 'secundario', label: 'Secundario' },
      { key: 'riesgo', label: 'Riesgo ATSG' }, { key: 'volumenes', label: 'Volúmenes' }, { key: 'graficos', label: 'Estadísticas' },
    ];
    // DEV-11: la pestaña Estadísticas solo se muestra con el permiso `estadisticas`.
    return all.filter((t) => this.session.can(t.key === 'graficos' ? 'estadisticas' : 'reportes'));
  });

  constructor() {
    // DEV-08: carga inicial siempre, con el periodo vigente (por defecto hoy y mañana del periodo operativo).
    effect(() => {
      const from = this.period.from();
      const to = this.period.to();
      void this.load(from, to);
    });
  }

  async load(from: string, to: string): Promise<void> {
    this.loading.set(true);
    this.error.set('');
    const ticket = this.latest.next();
    try {
      const res = await firstValueFrom(this.api.get<ReportDataset>('/api/reportes/datos', { from, to }));
      if (this.latest.isCurrent(ticket)) this.data.set(res);
    } catch (err) {
      if (!this.latest.isCurrent(ticket)) return;
      this.error.set(apiMessage(err, 'No se pudo cargar el reporte.'));
    } finally {
      if (this.latest.isCurrent(ticket)) this.loading.set(false);
    }
  }

  setTab(t: Tab): void {
    if (this.tab() === t) return;
    const url = t === 'graficos' ? '/reportes/estadisticas' : '/reportes';
    void this.router.navigate([url], { fragment: t === 'graficos' || t === 'escritorio' ? undefined : t });
  }

  selectTab(event: KeyboardEvent): void {
    const button = event.currentTarget as HTMLButtonElement;
    const buttons = Array.from(button.parentElement?.querySelectorAll('button') ?? []);
    const current = buttons.indexOf(button);
    if (current < 0) return;
    const last = buttons.length - 1;
    const targets: Record<string, number> = {
      Home: 0, End: last,
      ArrowRight: current === last ? 0 : current + 1,
      ArrowLeft: current === 0 ? last : current - 1,
    };
    if (!Object.hasOwn(targets, event.key)) return;
    event.preventDefault();
    buttons[targets[event.key]].focus();
    buttons[targets[event.key]].click();
  }

  retry(): void {
    void this.load(this.period.from(), this.period.to());
  }

  quickActive(days: number): boolean {
    const today = todayLima();
    return this.period.to() === today && this.period.from() === addDays(today, -(days - 1));
  }

  quick(days: number): void {
    const to = todayLima();
    this.period.apply(addDays(to, -(days - 1)), to);
  }

  // ---------- Filtros cruzados ----------
  toggleFilter(dim: Dim, value: string): void {
    if (!value || value === 'Otros') return;
    this.filters.update((fs) => {
      const exists = fs.some((f) => f.dim === dim && f.value === value);
      const rest = fs.filter((f) => f.dim !== dim);
      return exists ? rest : [...rest, { dim, value }];
    });
  }

  setFilter(dim: Dim, event: Event): void {
    const value = (event.target as HTMLSelectElement).value;
    this.filters.update((filters) => {
      const rest = filters.filter((filter) => filter.dim !== dim);
      return value ? [...rest, { dim, value }] : rest;
    });
  }

  selected(dim: Dim): string {
    return this.filters().find((filter) => filter.dim === dim)?.value ?? '';
  }

  removeFilter(f: Filter): void {
    this.filters.update((fs) => fs.filter((x) => x !== f));
  }

  private match<T>(items: T[], get: Record<Dim, (t: T) => string>): T[] {
    const fs = this.filters();
    return fs.length ? items.filter((it) => fs.every((f) => (get[f.dim]?.(it) || 'Sin dato') === f.value)) : items;
  }

  private readonly escGet: Record<Dim, (r: EscritorioItem) => string> = {
    nacionalidad: (r) => r.nacionalidad, sexo: (r) => r.sexo, ciudad: (r) => r.ciudad, aerolinea: (r) => r.aerolinea,
    riesgo: (r) => (escRisk(r) ? 'Con riesgo' : 'Sin riesgo'), origen: () => '', movimiento: () => '', nivel: () => '', edad: (r) => ageBand(r.edad),
  };
  private readonly estGet: Record<Dim, (r: EstandarItem) => string> = {
    nacionalidad: (r) => r.nacionalidad, sexo: (r) => r.sexo, ciudad: () => '', aerolinea: () => '', riesgo: () => '', origen: () => '',
    movimiento: (r) => r.movimiento, nivel: (r) => estandarLevel(r.conclusion), edad: () => '',
  };
  private readonly secGet: Record<Dim, (r: SecundarioItem) => string> = {
    nacionalidad: (r) => r.nacionalidad, sexo: (r) => r.sexo, ciudad: (r) => r.ciudad, aerolinea: (r) => r.aerolinea,
    riesgo: (r) => (secRisk(r) ? 'Con riesgo' : 'Sin riesgo'), origen: (r) => r.origen, movimiento: () => '', nivel: () => '', edad: (r) => ageBand(r.edad),
  };

  protected readonly days = computed(() => {
    const d = this.data();
    return d ? daysOf(d.period.from, d.period.to) : [];
  });

  protected readonly esc = computed(() => {
    const d = this.data();
    return d ? escritorioDashboard(this.match(d.escritorio, this.escGet), d.secundario, this.days()) : null;
  });
  protected readonly est = computed(() => {
    const d = this.data();
    return d ? estandarDashboard(this.match(d.estandar, this.estGet), d.secundario) : null;
  });
  protected readonly sec = computed(() => {
    const d = this.data();
    return d ? secundarioDashboard(this.match(d.secundario, this.secGet), this.days()) : null;
  });
  protected readonly rsk = computed(() => (this.data() ? riesgoAtsg(this.data()!) : null));
  protected readonly vol = computed(() => (this.data() ? volumenes(this.data()!, this.days()) : null));
  protected readonly gra = computed(() => (this.data() ? estadisticas(this.data()!, this.days()) : null));

  // Los selectores usan las mismas categorías que las barras antes de aplicar filtros cruzados.
  protected readonly filterGroups = computed(() => {
    const dataset = this.data();
    if (!dataset) return [];
    const days = this.days();
    let groups: [Dim, { label: string }[]][];
    switch (this.tab()) {
      case 'escritorio': {
        const report = escritorioDashboard(dataset.escritorio, dataset.secundario, days);
        groups = [['riesgo', report.riesgoVsNo], ['sexo', report.sexo], ['ciudad', report.ciudad],
          ['nacionalidad', report.nacionalidad], ['edad', report.edad], ['aerolinea', report.aerolinea]];
        break;
      }
      case 'estandar': {
        const report = estandarDashboard(dataset.estandar, dataset.secundario);
        groups = [['movimiento', report.movimiento], ['nivel', report.nivel], ['sexo', report.derivSexo],
          ['nacionalidad', report.derivNacionalidad]];
        break;
      }
      case 'secundario': {
        const report = secundarioDashboard(dataset.secundario, days);
        groups = [['riesgo', report.riesgoVsNo], ['origen', report.porOrigen], ['sexo', report.sexo],
          ['nacionalidad', report.nacionalidad], ['aerolinea', report.aerolinea], ['edad', report.edad]];
        break;
      }
      default: return [];
    }
    return groups.map(([dim, rows]) => ({
      dim,
      values: rows.map((row) => row.label).filter((label) => label && label !== 'Otros'),
    }));
  });

  protected readonly filteredCount = computed(() => {
    switch (this.tab()) {
      case 'escritorio': return this.esc()?.kpis[0]?.value;
      case 'estandar': return this.est()?.kpis[0]?.value;
      case 'secundario': return this.sec()?.kpis[0]?.value;
      default: return undefined;
    }
  });

  chartHeight(rows: number): number {
    return Math.max(170, 52 + rows * (this.viewport.isMobile() ? 36 : 30));
  }

  private bars(
    items: LabelN[], unit: string, color: string | ((label: string) => string) = COLORS.blue,
    dim?: Dim, percent = false,
  ): EChartsCoreOption {
    return labeledBars(items, {
      unit, color, percent, mobile: this.viewport.isMobile(), selected: dim ? this.selected(dim) : undefined,
    });
  }

  private line(series: TrendSeries[], unit: string, alignWithLegend = false): EChartsCoreOption {
    const dates = this.days();
    const zoom = dates.length > 31;
    return {
      animation: false,
      textStyle: { fontFamily: 'IBM Plex Sans, sans-serif', color: COLORS.navy },
      grid: { left: 5, right: 20, top: series.length > 1 || alignWithLegend ? 58 : 34, bottom: zoom ? 35 : 8, containLabel: true },
      tooltip: { trigger: 'axis', confine: true },
      legend: series.length > 1 ? { top: 2 } : { show: false },
      aria: { enabled: true },
      xAxis: {
        type: 'category', data: dates.map(fmtShort), boundaryGap: false,
        axisLabel: { hideOverlap: true, color: COLORS.slate },
      },
      yAxis: {
        type: 'value', name: unit, minInterval: 1, nameTextStyle: { color: COLORS.slate, align: 'left' },
        axisLabel: { color: COLORS.slate }, splitLine: { lineStyle: { color: '#e6edf4' } },
      },
      dataZoom: zoom ? [{ type: 'inside', zoomOnMouseWheel: 'ctrl' }, { type: 'slider', height: 16, bottom: 3 }] : [],
      series: series.map((item) => ({
        type: 'line', name: item.name, data: item.data, symbol: item.dashed ? 'diamond' : 'circle',
        symbolSize: 6, showSymbol: dates.length <= 31,
        itemStyle: { color: item.color }, lineStyle: { width: 2.5, type: item.dashed ? 'dashed' : 'solid' },
      })),
    };
  }

  private stacked(movements: string[], series: { name: string; data: number[] }[]): EChartsCoreOption {
    const base = this.bars(movements.map((label) => ({ label, n: 0 })), 'Registros');
    return {
      ...base,
      grid: { left: 3, right: 16, top: 62, bottom: 8, containLabel: true },
      legend: { top: 0, type: 'scroll' },
      aria: { enabled: true, decal: { show: true } },
      series: series.map((item) => ({
        type: 'bar', stack: 'nivel', name: item.name, data: item.data, itemStyle: { color: riskColor(item.name) },
      })),
    };
  }

  /** Clic en un gráfico → filtro cruzado de la dimensión indicada. */
  onChart(dim: Dim, ev: { name?: string }): void {
    if (ev?.name) this.toggleFilter(dim, ev.name);
  }

  protected readonly escCharts = computed(() => {
    const e = this.esc();
    if (!e) return null;
    return {
      riesgo: this.bars(e.riesgoVsNo, 'Registros', riskColor, 'riesgo'),
      tendencia: this.line([{ name: 'Perfilamientos', data: e.tendencia, color: COLORS.blue }], 'Perfilamientos'),
      sexo: this.bars(e.sexo, 'Registros con riesgo', COLORS.navy, 'sexo'),
      ciudad: this.bars(e.ciudad, 'Registros con riesgo', COLORS.teal, 'ciudad'),
      nacionalidad: this.bars(e.nacionalidad, 'Registros con riesgo', COLORS.blue, 'nacionalidad'),
      edad: this.bars(e.edad, 'Registros con riesgo', COLORS.navy, 'edad'),
      aerolinea: this.bars(e.aerolinea, 'Registros con riesgo', COLORS.slate, 'aerolinea'),
    };
  });

  protected readonly estCharts = computed(() => {
    const e = this.est();
    if (!e) return null;
    return {
      movimiento: this.bars(e.movimiento, 'Registros', COLORS.blue, 'movimiento'),
      nivel: this.bars(e.nivel, 'Registros', riskColor, 'nivel'),
      derivados: this.bars(e.derivados, 'Registros', (label) => label === 'Derivados' ? COLORS.teal : COLORS.slate),
      derivSexo: this.bars(e.derivSexo, 'Derivados', COLORS.navy, 'sexo'),
      derivNacionalidad: this.bars(e.derivNacionalidad, 'Derivados', COLORS.blue, 'nacionalidad'),
      nivelMovimiento: this.stacked(e.nivelMovimiento.movimientos, e.nivelMovimiento.series),
      motivos: this.bars(e.motivosNoDerivacion, 'Registros', COLORS.high),
    };
  });

  protected readonly secCharts = computed(() => {
    const report = this.sec();
    if (!report) return null;
    return {
      riesgo: this.bars(report.riesgoVsNo, 'Actas', riskColor, 'riesgo'),
      origen: this.bars(report.porOrigen.map((row) => ({ label: row.label, n: row.casos })), 'Casos', COLORS.blue, 'origen'),
      tasaOrigen: this.bars(report.porOrigen.map((row) => ({ label: row.label, n: row.tasa })), 'Tasa de riesgo (%)', COLORS.high, 'origen', true),
      sexo: this.bars(report.sexo, 'Actas con riesgo', COLORS.navy, 'sexo'),
      nacionalidad: this.bars(report.nacionalidad, 'Actas con riesgo', COLORS.blue, 'nacionalidad'),
      acciones: this.bars(report.acciones, 'Actas', COLORS.teal),
      aerolinea: this.bars(report.aerolinea, 'Actas con riesgo', COLORS.slate, 'aerolinea'),
      edad: this.bars(report.edad, 'Actas con riesgo', COLORS.navy, 'edad'),
      tendencia: this.line([{ name: 'Actas', data: report.tendencia, color: COLORS.navy }], 'Actas'),
    };
  });

  protected readonly graCharts = computed(() => {
    const g = this.gra();
    if (!g) return null;
    return {
      tendencia: this.line([
        { name: 'Pasajeros', data: g.tendencia.pasajeros, color: COLORS.blue },
        { name: 'Riesgo alto', data: g.tendencia.alto, color: COLORS.high, dashed: true },
      ], 'Pasajeros'),
      tendenciaActas: this.line([{ name: 'Actas emitidas', data: g.tendencia.actas, color: COLORS.navy }], 'Actas', true),
      distribucion: this.bars(g.distribucion, 'Pasajeros', riskColor),
      volumenes: this.bars(g.volumenes, 'Registros', COLORS.teal),
      resultado: this.bars(g.resultadoActas, 'Actas', resultColor),
      rangos: this.bars(g.rangosScore, 'Pasajeros', COLORS.navy),
      nacionalidades: this.bars(g.nacionalidades, 'Pasajeros'),
      casos: this.bars(g.casosTipo, 'Casos', COLORS.blue),
    };
  });
}
