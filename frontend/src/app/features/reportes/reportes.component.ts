// Reportes y Estadísticas (reportes/views.py, dashboards.py, reportes.js) con ECharts y filtros cruzados coherentes.
import { Latest } from '../../shared/utils/latest';
import { ChangeDetectionStrategy, Component, computed, effect, inject, input, signal } from '@angular/core';
import { Router } from '@angular/router';
import { NgxEchartsDirective } from 'ngx-echarts';
import type { EChartsCoreOption } from 'echarts/core';
import { MatButtonModule } from '@angular/material/button';
import { firstValueFrom } from 'rxjs';
import { ApiService, apiMessage } from '../../core/api/api.service';
import { PeriodService } from '../../core/period/period.service';
import { SessionService } from '../../core/auth/session.service';
import { ViewportService } from '../../core/layout/viewport.service';
import { LabelN } from '../../domain/models/common.model';
import {
  EscritorioItem, EstandarItem, ReportDataset, SecundarioItem, daysOf, escritorioDashboard, estadisticas, estandarDashboard,
  estandarLevel, escRisk, riesgoAtsg, secRisk, secundarioDashboard, volumenes, ageBand,
} from '../../domain/rules/reportes.rules';
import { addDays, fmtDate, todayLima } from '../../shared/utils/dates';

type Tab = 'escritorio' | 'estandar' | 'secundario' | 'riesgo' | 'volumenes' | 'graficos';
type Dim = 'nacionalidad' | 'sexo' | 'ciudad' | 'aerolinea' | 'riesgo' | 'origen' | 'movimiento' | 'nivel' | 'edad';
interface Filter { dim: Dim; value: string }

const COLORS = { extreme: '#dc2626', high: '#f97316', medium: '#f4b400', low: '#16a34a', blue: '#2563eb', navy: '#062a55', purple: '#7c3aed', teal: '#0d9488', slate: '#64748b' };
const PALETTE = [COLORS.blue, COLORS.teal, COLORS.purple, COLORS.high, COLORS.navy, COLORS.medium, COLORS.slate, COLORS.low, COLORS.extreme];
const TITLES: Record<Tab, string> = {
  graficos: 'Estadísticas de la plataforma',
  escritorio: 'Dashboard · Perfilamiento de Escritorio',
  estandar: 'Dashboard · Perfilamiento Estándar',
  secundario: 'Dashboard · Perfilamiento Secundario',
  riesgo: 'Reportes · Riesgo ATSG',
  volumenes: 'Reportes · Volúmenes operativos',
};
const DIM_LABEL: Record<Dim, string> = { nacionalidad: 'Nacionalidad', sexo: 'Sexo', ciudad: 'Ciudad', aerolinea: 'Aerolínea', riesgo: 'Riesgo', origen: 'Origen', movimiento: 'Movimiento', nivel: 'Nivel', edad: 'Edad' };

@Component({
  selector: 'app-reportes',
  imports: [NgxEchartsDirective, MatButtonModule],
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
  protected readonly period = inject(PeriodService);
  protected readonly session = inject(SessionService);
  private readonly viewport = inject(ViewportService);
  protected readonly titles = TITLES;
  protected readonly dimLabel = DIM_LABEL;
  protected readonly fmtDate = fmtDate;
  /** SVG: gráficos nítidos, accesibles y con elementos clicables (filtros cruzados). */
  protected readonly svg = { renderer: 'svg' as const };

  protected readonly tab = signal<Tab>('escritorio');
  protected readonly data = signal<ReportDataset | null>(null);
  protected readonly loading = signal(false);
  protected readonly error = signal('');
  protected readonly filters = signal<Filter[]>([]);

  protected readonly tabs = computed(() => {
    const all: { key: Tab; label: string }[] = [
      { key: 'escritorio', label: 'Escritorio' }, { key: 'estandar', label: 'Estándar' }, { key: 'secundario', label: 'Secundario' },
      { key: 'riesgo', label: 'Riesgo ATSG' }, { key: 'volumenes', label: 'Volúmenes' }, { key: 'graficos', label: 'Estadísticas' },
    ];
    // DEV-11: la pestaña Estadísticas solo se muestra con el permiso `estadisticas`.
    return all.filter((t) => t.key !== 'graficos' || this.session.can('estadisticas'));
  });

  constructor() {
    queueMicrotask(() => this.tab.set(this.initialTab() === 'graficos' && !this.session.can('estadisticas') ? 'escritorio' : this.initialTab()));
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
    this.tab.set(t);
    this.filters.set([]);
    const url = t === 'graficos' ? '/reportes/estadisticas' : '/reportes';
    void this.router.navigate([url], { replaceUrl: true, fragment: t === 'graficos' ? undefined : t });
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

  // ---------- Constructores de gráficos ----------
  private readonly isMobile = this.viewport.isMobile;

  donut(list: LabelN[], colors: string[] = PALETTE): EChartsCoreOption {
    return {
      color: colors,
      tooltip: { trigger: 'item', formatter: '{b}: {c} ({d}%)' },
      legend: { bottom: 0, type: 'scroll' },
      aria: { enabled: true, decal: { show: true } },
      series: [{ type: 'pie', radius: ['48%', '72%'], center: ['50%', '44%'], data: list.map((x) => ({ name: x.label, value: x.n })), label: { show: !this.isMobile(), formatter: '{b}\n{c}' } }],
    };
  }

  bars(list: LabelN[], color = COLORS.blue, horizontal = true): EChartsCoreOption {
    const cats = list.map((x) => x.label);
    const valueAxis = { type: 'value', splitLine: { lineStyle: { color: '#eef2f7' } } };
    const catAxis = { type: 'category', data: cats, inverse: horizontal, axisLabel: { width: this.isMobile() ? 90 : 140, overflow: 'truncate' } };
    return {
      grid: { left: 8, right: 30, top: 10, bottom: 8, containLabel: true },
      tooltip: { trigger: 'axis', axisPointer: { type: 'shadow' } },
      aria: { enabled: true },
      xAxis: horizontal ? valueAxis : catAxis,
      yAxis: horizontal ? catAxis : valueAxis,
      series: [{ type: 'bar', data: list.map((x) => x.n), itemStyle: { color, borderRadius: horizontal ? [0, 6, 6, 0] : [6, 6, 0, 0] }, label: { show: true, position: horizontal ? 'right' : 'top' } }],
    };
  }

  line(series: { name: string; data: number[]; color: string }[], area = false): EChartsCoreOption {
    return {
      grid: { left: 8, right: 16, top: 30, bottom: 8, containLabel: true },
      tooltip: { trigger: 'axis' },
      legend: { top: 0 },
      aria: { enabled: true },
      xAxis: { type: 'category', data: this.days().map((d) => fmtDate(d).slice(0, 5)), boundaryGap: false },
      yAxis: { type: 'value', minInterval: 1, splitLine: { lineStyle: { color: '#eef2f7' } } },
      dataZoom: this.days().length > 31 ? [{ type: 'inside' }, { type: 'slider', height: 16, bottom: 0 }] : [],
      series: series.map((s) => ({ type: 'line', name: s.name, data: s.data, smooth: 0.3, smoothMonotone: 'x', symbolSize: 5, itemStyle: { color: s.color }, areaStyle: area ? { opacity: 0.12 } : undefined })),
    };
  }

  stacked(movs: string[], series: { name: string; data: number[] }[]): EChartsCoreOption {
    const colors: Record<string, string> = { BAJO: COLORS.low, MEDIO: COLORS.medium, ALTO: COLORS.high, EXTREMO: COLORS.extreme };
    return {
      grid: { left: 8, right: 16, top: 30, bottom: 8, containLabel: true },
      tooltip: { trigger: 'axis', axisPointer: { type: 'shadow' } },
      legend: { top: 0 },
      aria: { enabled: true, decal: { show: true } },
      xAxis: { type: 'category', data: movs },
      yAxis: { type: 'value', minInterval: 1 },
      series: series.map((s) => ({ type: 'bar', stack: 'nivel', name: s.name, data: s.data, itemStyle: { color: colors[s.name] } })),
    };
  }

  dual(list: { label: string; casos: number; tasa: number }[]): EChartsCoreOption {
    return {
      grid: { left: 8, right: 8, top: 30, bottom: 8, containLabel: true },
      tooltip: { trigger: 'axis' },
      legend: { top: 0 },
      aria: { enabled: true },
      xAxis: { type: 'category', data: list.map((x) => x.label), axisLabel: { interval: 0, rotate: this.isMobile() ? 30 : 0 } },
      yAxis: [{ type: 'value', name: 'Casos', minInterval: 1 }, { type: 'value', name: 'Tasa %', max: 100 }],
      series: [
        { type: 'bar', name: 'Casos', data: list.map((x) => x.casos), itemStyle: { color: COLORS.blue } },
        { type: 'line', name: 'Tasa riesgo %', yAxisIndex: 1, data: list.map((x) => x.tasa), itemStyle: { color: COLORS.extreme } },
      ],
    };
  }

  /** Clic en un gráfico → filtro cruzado de la dimensión indicada. */
  onChart(dim: Dim, ev: { name?: string }): void {
    if (ev?.name) this.toggleFilter(dim, ev.name);
  }

  // ---------- Opciones memorizadas por pestaña (se recalculan solo si cambian datos o filtros) ----------
  protected readonly escCharts = computed(() => {
    const e = this.esc();
    if (!e) return null;
    return {
      riesgo: this.donut(e.riesgoVsNo, [COLORS.high, COLORS.low]),
      tendencia: this.line([{ name: 'Perfilamientos', data: e.tendencia, color: COLORS.blue }], true),
      sexo: this.bars(e.sexo, COLORS.purple, false),
      ciudad: this.bars(e.ciudad, COLORS.teal),
      nacionalidad: this.bars(e.nacionalidad, COLORS.blue),
      edad: this.bars(e.edad, COLORS.navy),
      aerolinea: this.bars(e.aerolinea, COLORS.slate),
    };
  });

  protected readonly estCharts = computed(() => {
    const e = this.est();
    if (!e) return null;
    return {
      movimiento: this.donut(e.movimiento),
      nivel: this.donut(e.nivel, [COLORS.low, COLORS.medium, COLORS.high, COLORS.extreme, COLORS.slate, COLORS.purple]),
      derivados: this.donut(e.derivados, [COLORS.extreme, COLORS.low]),
      derivSexo: this.bars(e.derivSexo, COLORS.purple, false),
      derivNacionalidad: this.bars(e.derivNacionalidad, COLORS.blue),
      nivelMovimiento: this.stacked(e.nivelMovimiento.movimientos, e.nivelMovimiento.series),
      motivos: this.bars(e.motivosNoDerivacion, COLORS.high),
    };
  });

  protected readonly secCharts = computed(() => {
    const s = this.sec();
    if (!s) return null;
    return {
      riesgo: this.donut(s.riesgoVsNo, [COLORS.high, COLORS.low]),
      origen: this.dual(s.porOrigen),
      sexo: this.bars(s.sexo, COLORS.purple, false),
      nacionalidad: this.bars(s.nacionalidad, COLORS.blue),
      acciones: this.bars(s.acciones, COLORS.teal),
      aerolinea: this.bars(s.aerolinea, COLORS.slate),
      edad: this.bars(s.edad, COLORS.navy),
      tendencia: this.line([{ name: 'Actas', data: s.tendencia, color: COLORS.navy }], true),
    };
  });

  protected readonly graCharts = computed(() => {
    const g = this.gra();
    if (!g) return null;
    return {
      tendencia: this.line([
        { name: 'Pasajeros', data: g.tendencia.pasajeros, color: COLORS.blue },
        { name: 'Riesgo alto', data: g.tendencia.alto, color: COLORS.high },
        { name: 'Actas emitidas', data: g.tendencia.actas, color: COLORS.navy },
      ], true),
      distribucion: this.donut(g.distribucion, [COLORS.extreme, COLORS.high, COLORS.medium, COLORS.low]),
      volumenes: this.bars(g.volumenes, COLORS.teal, false),
      resultado: this.donut(g.resultadoActas),
      rangos: this.bars(g.rangosScore, COLORS.purple, false),
      nacionalidades: this.bars(g.nacionalidades, COLORS.blue),
      casos: this.bars(g.casosTipo, COLORS.high),
    };
  });
}
