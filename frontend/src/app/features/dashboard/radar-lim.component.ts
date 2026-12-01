import { OperationalBadgeComponent } from '../../shared/ui/operational-badge.component';
// Radar de llegadas a Lima (api/views.py:live-arrivals, dashboard.html "Radar"). Mapa vectorial ECharts geo, sin mosaicos externos.
import { Latest } from '../../shared/utils/latest';
import { ChangeDetectionStrategy, Component, ElementRef, HostListener, OnDestroy, OnInit, inject, signal, computed } from '@angular/core';
import { NgxEchartsDirective } from 'ngx-echarts';
import type { ECharts, EChartsCoreOption } from 'echarts/core';
import * as echarts from 'echarts/core';
import { MatButtonModule } from '@angular/material/button';
import { MatButtonToggleModule } from '@angular/material/button-toggle';
import { MatDialog } from '@angular/material/dialog';
import { firstValueFrom } from 'rxjs';
import { ApiService, apiMessage } from '../../core/api/api.service';
import { SessionService } from '../../core/auth/session.service';
import { MetricIconComponent } from '../../shared/ui/metric-icon.component';
import { riskTone } from '../../shared/ui/operational-appearance';
import { LiveArrival, LiveArrivalsResponse } from '../../domain/models/flights.model';
import { ToastService } from '../../core/ui/toast.service';
import { fmtTime } from '../../shared/utils/dates';
import { nf } from '../../shared/utils/text';
import { VueloDetalleDialogComponent } from '../vuelos/vuelo-detalle-dialog.component';

const LIM = { lng: -77.1143, lat: -12.0219 };
const REFRESH_MS = 3 * 60 * 1000;
const MAP_COLORS = { route: '#7dd3fc', high: '#fdba74', extreme: '#fb7185', trail: '#4ade80', hub: '#2dd4bf' };
/** Color del avión animado: más claro que la ruta para que se distinga sobre el mapa oscuro. */
const PLANE_COLOR = '#e0f2fe';
let mapRegistered = false;

function routeColor(risk: string, fallback: string): string {
  const tone = riskTone(risk);
  return tone === 'high' || tone === 'extreme' ? MAP_COLORS[tone] : fallback;
}

function etaLabel(min: number | null): string {
  if (min === null) return 'Sin ETA';
  if (min <= 0) return 'Aterrizando';
  if (min < 60) return `En ${min} min`;
  return `En ${Math.floor(min / 60)} h ${min % 60} min`;
}

@Component({
  selector: 'app-radar-lim',
  imports: [OperationalBadgeComponent, MetricIconComponent, NgxEchartsDirective, MatButtonModule, MatButtonToggleModule],
  templateUrl: './radar-lim.component.html',
  styleUrl: './radar-lim.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class RadarLimComponent implements OnInit, OnDestroy {
  private readonly latest = new Latest();
  private readonly api = inject(ApiService);
  private readonly toast = inject(ToastService);
  private readonly dialog = inject(MatDialog);
  protected readonly session = inject(SessionService);
  protected readonly mapColors = MAP_COLORS;
  protected readonly riskTone = riskTone;
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  protected readonly nf = nf;
  protected readonly fmtTime = fmtTime;
  protected readonly etaLabel = etaLabel;

  protected readonly scope = signal<'internacional' | 'nacional'>('internacional');
  protected readonly data = signal<LiveArrivalsResponse | null>(null);
  protected readonly loading = signal(false);
  protected readonly error = signal('');
  protected readonly showLabels = signal(true);
  protected readonly showTrails = signal(false);
  protected readonly mapReady = signal(false);
  protected readonly fullscreen = signal(false);
  private chart: ECharts | null = null;
  private timer: ReturnType<typeof setInterval> | null = null;

  protected readonly flights = computed<LiveArrival[]>(() => this.data()?.flights ?? []);

  protected async openFlight(flightId: number): Promise<void> {
    if (this.session.can('vuelos')) {
      if (this.fullscreen()) await this.toggleFullscreen();
      this.dialog.open(VueloDetalleDialogComponent, { data: { flightId }, width: '980px', maxWidth: '96vw' });
    }
  }

  protected readonly options = computed<EChartsCoreOption | null>(() => {
    const d = this.data();
    if (!d || !this.mapReady()) return null;
    const flights = d.flights;
    const lines = flights.map((f) => ({
      coords: [[f.originLng, f.originLat], [LIM.lng, LIM.lat]],
      flight: f,
    }));
    // Tramo restante (posición actual → LIM): es el recorrido que anima el avión, como en la v1 (dashboard.html:578-606).
    const approach = flights.map((f) => ({ coords: [[f.lng, f.lat], [LIM.lng, LIM.lat]], flight: f }));
    const reduceMotion = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
    return {
      tooltip: {
        trigger: 'item',
        formatter: (p: { data?: { flight?: LiveArrival } }) => {
          const f = p.data?.flight;
          if (!f) return '';
          return `<strong>✈ ${f.flight}</strong><br/>${f.origin} → LIM · ${f.originName}<br/>Alcance: ${f.scope}<br/>Estado: ${f.status}<br/>ETA: ${etaLabel(f.minutesToLanding)}<br/>Pasajeros: ${f.passengers}<br/>Riesgo: ${f.risk}`;
        },
      },
      geo: {
        map: 'world',
        roam: true,
        zoom: 2.2,
        center: [-40, 5],
        scaleLimit: { min: 1, max: 9 },
        itemStyle: { areaColor: '#0f2a4a', borderColor: '#1e4a78', borderWidth: 0.5 },
        emphasis: { itemStyle: { areaColor: '#16406b' } },
        label: { show: false },
      },
      series: [
        {
          name: 'Estelas',
          type: 'lines',
          coordinateSystem: 'geo',
          zlevel: 1,
          data: lines.map((l) => ({ ...l, lineStyle: { color: routeColor(l.flight.risk, MAP_COLORS.trail), width: 1, opacity: this.showTrails() ? 0.55 : 0 } })),
          lineStyle: { curveness: 0.2 },
        },
        {
          name: 'Aproximación',
          type: 'lines',
          coordinateSystem: 'geo',
          zlevel: 2,
          effect: { show: !reduceMotion, period: 8, loop: true, trailLength: 0.35, symbol: 'arrow', symbolSize: 14, color: PLANE_COLOR },
          data: approach.map((l) => ({
            ...l, lineStyle: {
              color: routeColor(l.flight.risk, MAP_COLORS.route), width: 1.2, opacity: 0.75, curveness: 0.2,
              type: l.flight.risk === 'EXTREMO' ? 'dashed' : 'solid',
            },
          })),
          tooltip: { show: true },
          labelLayout: { hideOverlap: true },
          label: { show: this.showLabels(), formatter: (p: { data?: { flight?: LiveArrival } }) => p.data?.flight?.flight ?? '', position: 'end', color: '#e2e8f0', fontSize: 10 },
        },
        {
          name: 'Aeropuertos de origen',
          type: 'scatter',
          coordinateSystem: 'geo',
          zlevel: 3,
          symbolSize: 5,
          itemStyle: { color: MAP_COLORS.route },
          data: flights.map((f) => ({ name: f.origin, value: [f.originLng, f.originLat], flight: f })),
          tooltip: { formatter: (p: { data?: { flight?: LiveArrival } }) => `${p.data?.flight?.origin} · ${p.data?.flight?.originName}` },
        },
        {
          // Con movimiento reducido no hay animación: se marca la posición actual de cada vuelo.
          name: 'Posición actual',
          type: 'scatter',
          coordinateSystem: 'geo',
          zlevel: 3,
          symbol: 'triangle',
          symbolSize: 9,
          itemStyle: { color: PLANE_COLOR },
          data: reduceMotion ? flights.map((f) => ({ name: f.flight, value: [f.lng, f.lat], flight: f, symbolRotate: -f.heading })) : [],
        },
        {
          name: 'Hub LIM',
          type: 'effectScatter',
          coordinateSystem: 'geo',
          zlevel: 4,
          rippleEffect: { scale: 3, brushType: 'stroke' },
          symbolSize: 12,
          itemStyle: { color: MAP_COLORS.hub },
          data: [{ name: 'LIM', value: [LIM.lng, LIM.lat] }],
          label: { show: true, formatter: 'LIM', position: 'right', color: '#ccfbf1', fontWeight: 700 },
          tooltip: { formatter: 'LIM · Jorge Chávez · Hub de aterrizaje' },
        },
      ],
    } as EChartsCoreOption;
  });

  ngOnInit(): void {
    void this.load();
    this.timer = setInterval(() => {
      if (!document.hidden) void this.load();
    }, REFRESH_MS);
  }

  ngOnDestroy(): void {
    if (this.timer) clearInterval(this.timer);
  }

  /** Carga el mapa mundial (GeoJSON local generado desde world-atlas; sin servicios externos). */
  private async registerMap(): Promise<void> {
    if (mapRegistered) return;
    const response = await fetch('geo/world-110m.json');
    if (!response.ok) throw new Error('No se pudo cargar el mapa de llegadas.');
    const geo = await response.json();
    echarts.registerMap('world', geo);
    mapRegistered = true;
  }

  onInit(chart: ECharts): void {
    this.chart = chart;
  }

  async load(): Promise<void> {
    this.loading.set(true);
    this.error.set('');
    const ticket = this.latest.next();
    try {
      const res = await firstValueFrom(this.api.get<LiveArrivalsResponse>('/api/live-arrivals', { scope: this.scope(), limit: 15 }));
      if (!this.latest.isCurrent(ticket)) return;
      this.data.set(res);
      if (!this.mapReady()) {
        await this.registerMap();
        if (this.latest.isCurrent(ticket)) this.mapReady.set(true);
      }
    } catch (err) {
      if (!this.latest.isCurrent(ticket)) return;
      this.error.set(apiMessage(err, 'No se pudo actualizar el radar de llegadas.'));
    } finally {
      if (this.latest.isCurrent(ticket)) this.loading.set(false);
    }
  }

  setScope(s: 'internacional' | 'nacional'): void {
    this.scope.set(s);
    void this.load();
  }

  centerLim(): void {
    this.chart?.setOption({ geo: { center: [LIM.lng, LIM.lat], zoom: 6 } });
  }

  fitAll(): void {
    this.chart?.setOption({ geo: { center: [-60, -5], zoom: 2.2 } });
  }

  zoom(delta: number): void {
    const cur = (this.chart?.getOption() as { geo?: { zoom?: number }[] } | undefined)?.geo?.[0]?.zoom ?? 2.2;
    this.chart?.setOption({ geo: { zoom: Math.min(9, Math.max(1, cur * (delta > 0 ? 1.4 : 1 / 1.4))) } });
  }

  toggleLabels(): void {
    this.showLabels.update((v) => !v);
  }

  toggleTrails(): void {
    this.showTrails.update((v) => !v);
  }

  /** Pantalla completa del radar (Alt+F; Esc sale). Usa la API nativa y, si el navegador la rechaza, una capa fija equivalente. */
  async toggleFullscreen(): Promise<void> {
    const section = this.host.nativeElement.querySelector<HTMLElement>('section');
    if (!section) return;
    if (this.fullscreen()) {
      if (document.fullscreenElement) await document.exitFullscreen().catch(() => undefined);
      this.setFullscreen(false);
      return;
    }
    try {
      await section.requestFullscreen();
    } catch {
      this.setFullscreen(true);
    }
  }

  private setFullscreen(on: boolean): void {
    this.fullscreen.set(on);
    setTimeout(() => this.chart?.resize(), 60);
  }

  @HostListener('document:fullscreenchange')
  onFullscreenChange(): void {
    this.setFullscreen(!!document.fullscreenElement);
  }

  @HostListener('document:keydown', ['$event'])
  onKeydown(e: KeyboardEvent): void {
    if (e.altKey && e.key.toLowerCase() === 'f') {
      e.preventDefault();
      void this.toggleFullscreen();
    } else if (e.key === 'Escape' && this.fullscreen()) {
      void this.toggleFullscreen();
    }
  }

  notify(): void {
    const d = this.data();
    if (d) this.toast.info(`Radar actualizado: top ${d.count} ${this.scope()} a LIM.`);
  }
}
