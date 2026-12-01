// Radar de llegadas a Lima (api/views.py:live-arrivals, dashboard.html "Radar").
// Mapa MapLibre GL con cartografía operativa (radar-map-style.ts), capas y estados (radar-map-layers.ts) y lógica pura (radar-map.ts).
import { OperationalBadgeComponent } from '../../shared/ui/operational-badge.component';
import { Latest } from '../../shared/utils/latest';
import {
  ChangeDetectionStrategy, Component, DestroyRef, ElementRef, HostListener, OnInit, afterNextRender, computed, effect, inject, signal, untracked, viewChild,
} from '@angular/core';
import type { Map as MapLibreMap, StyleSpecification } from 'maplibre-gl';
import { MatButtonModule } from '@angular/material/button';
import { MatButtonToggleModule } from '@angular/material/button-toggle';
import { MatDialog } from '@angular/material/dialog';
import { MatMenuModule } from '@angular/material/menu';
import { MatTooltipModule } from '@angular/material/tooltip';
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
import {
  Emphasis, FleetPlane, LIM, OPENFREEMAP_STYLE, RadarTone, buildFleet, etaLabel, planeCollection, planePosition, radarBounds, ringCollection,
  routeCollections, toneCounts,
} from './radar-map';
import {
  JET_PATH, addRadarLayers, applyRouteEmphasis, loadMapLibre, pulseHub, setBaseLayer, setLabels, setPlaceNames, setSource, setTrails,
} from './radar-map-layers';
import { BaseLayer, operationalStyle } from './radar-map-style';
import { RadarFlightCardComponent } from './radar-flight-card.component';

const REFRESH_MS = 3 * 60 * 1000;
const HUB_PULSE_MS = 3200;

/** Niveles de la HUD y la leyenda: icono (mismo vocabulario que los badges), abreviatura y patrón de línea. */
const LEVELS = [
  { tone: 'extreme', label: 'Extremo', short: 'EXT', icon: 'crisis_alert', dash: '2 2' },
  { tone: 'high', label: 'Alto', short: 'ALT', icon: 'warning', dash: '6 3' },
  { tone: 'medium', label: 'Medio', short: 'MED', icon: 'visibility', dash: '' },
  { tone: 'low', label: 'Bajo', short: 'BAJ', icon: 'shield', dash: '' },
] as const;

@Component({
  selector: 'app-radar-lim',
  imports: [OperationalBadgeComponent, MetricIconComponent, MatButtonModule, MatButtonToggleModule, MatMenuModule, MatTooltipModule, RadarFlightCardComponent],
  templateUrl: './radar-lim.component.html',
  styleUrl: './radar-lim.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class RadarLimComponent implements OnInit {
  private readonly latest = new Latest();
  private readonly api = inject(ApiService);
  private readonly toast = inject(ToastService);
  private readonly dialog = inject(MatDialog);
  protected readonly session = inject(SessionService);
  protected readonly riskTone = riskTone;
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly mapEl = viewChild.required<ElementRef<HTMLElement>>('mapEl');
  protected readonly nf = nf;
  protected readonly fmtTime = fmtTime;
  protected readonly etaLabel = etaLabel;
  protected readonly levels = LEVELS;
  protected readonly jetPath = JET_PATH;

  protected readonly scope = signal<'internacional' | 'nacional'>('internacional');
  protected readonly data = signal<LiveArrivalsResponse | null>(null);
  protected readonly loading = signal(false);
  protected readonly error = signal('');
  protected readonly mapError = signal('');
  protected readonly showLabels = signal(true);
  protected readonly showTrails = signal(false);
  protected readonly showRings = signal(true);
  protected readonly placeNames = signal(true);
  protected readonly baseLayer = signal<BaseLayer>('operativo');
  protected readonly legendOpen = signal(typeof matchMedia !== 'function' || !matchMedia('(max-width: 599.98px)').matches);
  protected readonly mapReady = signal(false);
  protected readonly fullscreen = signal(false);
  protected readonly selectedId = signal<number | null>(null);
  protected readonly focusTone = signal<RadarTone | null>(null);
  private readonly hoveredId = signal<number | null>(null);

  protected readonly flights = computed<LiveArrival[]>(() => this.data()?.flights ?? []);
  protected readonly counts = computed(() => toneCounts(this.flights()));
  protected readonly selectedFlight = computed(() => this.flights().find((f) => f.id === this.selectedId()) ?? null);
  private readonly emphasis = computed<Emphasis>(() => ({ selectedId: this.selectedId(), hoveredId: this.hoveredId(), focusTone: this.focusTone() }));

  /** Paridad v1: sin animación con prefers-reduced-motion (aviones fijos en su posición reportada, hub sin pulso). */
  private readonly animate = !(typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches);
  private map: MapLibreMap | null = null;
  private fleet: FleetPlane[] = [];
  private frame = 0;
  private visible = true;
  private fittedScope: string | null = null;
  private timer: ReturnType<typeof setInterval> | null = null;
  private observer: IntersectionObserver | null = null;
  private returnFocus: HTMLElement | null = null;
  private destroyed = false;

  constructor() {
    afterNextRender(() => {
      void this.initMap();
      // Pausa la animación cuando el radar no está a la vista (rendimiento).
      if (typeof IntersectionObserver === 'function') {
        this.observer = new IntersectionObserver(([entry]) => {
          this.visible = entry.isIntersecting;
          if (this.visible) this.startAnimation();
        });
        this.observer.observe(this.mapEl().nativeElement);
      }
    });
    effect(() => {
      const d = this.data();
      if (this.mapReady()) untracked(() => this.renderFlights(d?.flights ?? [], d?.scope ?? this.scope()));
    });
    effect(() => {
      const e = this.emphasis();
      if (!this.mapReady() || !this.map) return;
      applyRouteEmphasis(this.map, e);
      if (!this.animate) this.renderPlanes(performance.now());
    });
    effect(() => {
      const [trails, labels, base, names, rings] = [this.showTrails(), this.showLabels(), this.baseLayer(), this.placeNames(), this.showRings()];
      const map = this.map;
      if (!this.mapReady() || !map) return;
      setTrails(map, trails);
      setLabels(map, labels);
      setBaseLayer(map, base);
      setPlaceNames(map, names);
      map.setLayoutProperty('rings', 'visibility', rings ? 'visible' : 'none');
      map.setLayoutProperty('rings-label', 'visibility', rings ? 'visible' : 'none');
    });
    // Si el vuelo seleccionado sale del radar al refrescar, se cierra su tarjeta.
    effect(() => {
      if (this.selectedId() !== null && this.data() && !this.selectedFlight()) untracked(() => this.select(null));
    });
    inject(DestroyRef).onDestroy(() => {
      this.destroyed = true;
      if (this.timer) clearInterval(this.timer);
      this.observer?.disconnect();
      cancelAnimationFrame(this.frame);
      this.map?.remove();
      this.map = null;
    });
  }

  ngOnInit(): void {
    void this.load();
    this.timer = setInterval(() => {
      if (!document.hidden) void this.load();
    }, REFRESH_MS);
  }

  protected async openFlight(flightId: number): Promise<void> {
    if (this.session.can('vuelos')) {
      if (this.fullscreen()) await this.toggleFullscreen();
      this.dialog.open(VueloDetalleDialogComponent, { data: { flightId }, width: '980px', maxWidth: '96vw' });
    }
  }

  /** Crea el mapa (MapLibre se descarga solo aquí). Sin WebGL o sin red, la lista de llegadas sigue operativa. */
  private async initMap(): Promise<void> {
    try {
      const [ml, base] = await Promise.all([loadMapLibre(), fetch(OPENFREEMAP_STYLE).then((r) => (r.ok ? (r.json() as Promise<StyleSpecification>) : Promise.reject(r.status)))]);
      if (this.destroyed) return;
      const map = new ml.Map({
        container: this.mapEl().nativeElement,
        style: operationalStyle(base),
        center: [-60, -5],
        zoom: 2,
        minZoom: 1,
        maxZoom: 11,
        attributionControl: false,
        dragRotate: false,
        pitchWithRotate: false,
        touchPitch: false,
        fadeDuration: 180,
      });
      map.touchZoomRotate.disableRotation();
      map.addControl(new ml.AttributionControl({ compact: true }), 'bottom-right');
      this.map = map;
      // Con un listener de 'error' MapLibre no escribe en consola; solo se avisa si falla antes de cargar el estilo.
      map.on('error', () => {
        if (!this.mapReady()) this.mapError.set('No se pudo cargar el mapa base. La lista de llegadas sigue disponible.');
      });
      map.on('load', () => {
        // En pantallas estrechas la atribución queda plegada (botón «i») para no tapar la leyenda.
        if (map.getContainer().clientWidth < 600) map.getContainer().querySelector('.maplibregl-ctrl-attrib')?.classList.remove('maplibregl-compact-show');
        addRadarLayers(map, { trails: this.showTrails(), labels: this.showLabels() });
        map.on('mousemove', 'planes', (e) => {
          map.getCanvas().style.cursor = 'pointer';
          const id = Number(e.features?.[0]?.properties?.['id']);
          if (id !== this.hoveredId()) this.hoveredId.set(id);
        });
        map.on('mouseleave', 'planes', () => {
          map.getCanvas().style.cursor = '';
          this.hoveredId.set(null);
        });
        map.on('click', (e) => {
          const hit = map.queryRenderedFeatures(e.point, { layers: ['planes'] })[0];
          this.select(hit ? Number(hit.properties?.['id']) : null);
        });
        this.mapError.set('');
        this.mapReady.set(true);
      });
    } catch {
      this.mapError.set('No se pudo iniciar el mapa (requiere WebGL y acceso al mapa base). La lista de llegadas sigue disponible.');
    }
  }

  private renderFlights(flights: LiveArrival[], scope: 'internacional' | 'nacional'): void {
    const map = this.map;
    if (!map) return;
    const routes = routeCollections(flights);
    setSource(map, 'traveled', routes.traveled);
    setSource(map, 'pending', routes.pending);
    setSource(map, 'origins', routes.origins);
    setSource(map, 'hub', routes.hub);
    setSource(map, 'rings', ringCollection(scope));
    const now = performance.now();
    this.fleet = buildFleet(flights, now, this.fleet);
    this.renderPlanes(now);
    applyRouteEmphasis(map, this.emphasis());
    if (this.data() && scope !== this.fittedScope) {
      this.fittedScope = scope;
      this.fitAll(false);
    }
    if (!this.animate) pulseHub(map, null);
    this.startAnimation();
  }

  private renderPlanes(now: number): void {
    if (this.map) setSource(this.map, 'planes', planeCollection(this.fleet, now, this.animate, this.emphasis()));
  }

  /** Bucle único de animación: aviones y pulso del hub. Se detiene sin movimiento, fuera de vista o al destruir. */
  private startAnimation(): void {
    if (!this.animate || this.frame || !this.map) return;
    const tick = (now: number) => {
      if (!this.map || !this.visible) {
        this.frame = 0;
        return;
      }
      this.renderPlanes(now);
      pulseHub(this.map, (now % HUB_PULSE_MS) / HUB_PULSE_MS);
      this.frame = requestAnimationFrame(tick);
    };
    this.frame = requestAnimationFrame(tick);
  }

  /** Selecciona un vuelo (tarjeta + resaltado). Desde la lista, además centra el mapa en él. */
  protected select(id: number | null, fly = false, event?: Event): void {
    if (id !== null && event?.currentTarget instanceof HTMLElement) this.returnFocus = event.currentTarget;
    if (id === null && this.selectedId() !== null) {
      const back = this.returnFocus;
      this.returnFocus = null;
      setTimeout(() => back?.isConnected && back.focus());
    }
    this.selectedId.set(id);
    if (id !== null && fly) this.flyToFlight(id);
  }

  protected hover(id: number | null): void {
    this.hoveredId.set(id);
  }

  protected toggleFocus(tone: RadarTone): void {
    this.focusTone.update((t) => (t === tone ? null : tone));
  }

  protected flyToFlight(id: number): void {
    const pos = planePosition(this.fleet, id, performance.now(), false);
    if (!pos || !this.map) return;
    // Con la tarjeta flotante a la derecha, el avión se centra en el área libre del mapa.
    const wide = this.map.getContainer().clientWidth >= 600;
    this.map.flyTo({ center: pos, zoom: Math.max(this.map.getZoom(), 4.5), offset: [wide ? -165 : 0, 0], duration: this.animate ? 900 : 0 });
  }

  async load(): Promise<void> {
    this.loading.set(true);
    this.error.set('');
    const ticket = this.latest.next();
    try {
      const res = await firstValueFrom(this.api.get<LiveArrivalsResponse>('/api/live-arrivals', { scope: this.scope(), limit: 15 }));
      if (!this.latest.isCurrent(ticket)) return;
      this.data.set(res);
    } catch (err) {
      if (!this.latest.isCurrent(ticket)) return;
      this.error.set(apiMessage(err, 'No se pudo actualizar el radar de llegadas.'));
    } finally {
      if (this.latest.isCurrent(ticket)) this.loading.set(false);
    }
  }

  setScope(s: 'internacional' | 'nacional'): void {
    this.scope.set(s);
    this.select(null);
    this.focusTone.set(null);
    void this.load();
  }

  centerLim(): void {
    this.map?.flyTo({ center: [LIM.lng, LIM.lat], zoom: 6, duration: this.animate ? 900 : 0 });
  }

  /** Encuadra todos los vuelos y LIM; sin vuelos centra en LIM (dashboard.html:609-614). */
  fitAll(animate = true): void {
    const map = this.map;
    if (!map) return;
    const nacional = (this.data()?.scope ?? this.scope()) === 'nacional';
    const bounds = radarBounds(this.flights(), this.showTrails());
    const card = this.selectedFlight() && map.getContainer().clientWidth >= 720 ? 300 : 0;
    if (bounds) map.fitBounds(bounds, { padding: { top: 70, bottom: 40, left: 40, right: 60 + card }, maxZoom: nacional ? 7 : 6, duration: animate && this.animate ? 800 : 0 });
    else map.jumpTo({ center: [LIM.lng, LIM.lat], zoom: nacional ? 6 : 5 });
  }

  zoom(delta: number): void {
    if (delta > 0) this.map?.zoomIn();
    else this.map?.zoomOut();
  }

  toggleLabels(): void {
    this.showLabels.update((v) => !v);
  }

  toggleTrails(): void {
    this.showTrails.update((v) => !v);
  }

  protected toggleRings(): void {
    this.showRings.update((v) => !v);
  }

  protected togglePlaceNames(): void {
    this.placeNames.update((v) => !v);
  }

  protected setBase(base: BaseLayer): void {
    this.baseLayer.set(base);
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
    setTimeout(() => this.map?.resize(), 60);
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
    } else if (e.key === 'Escape' && this.selectedId() !== null) {
      // Esc cierra primero la tarjeta; con la pantalla completa nativa el navegador ya sale por su cuenta.
      this.select(null);
    } else if (e.key === 'Escape' && this.fullscreen()) {
      void this.toggleFullscreen();
    }
  }

  notify(): void {
    const d = this.data();
    if (d) this.toast.info(`Radar actualizado: top ${d.count} ${this.scope()} a LIM.`);
  }
}
