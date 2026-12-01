// Tarjeta flotante del vuelo seleccionado en el Radar LIM. Solo muestra campos de LiveArrival (DASH-05); el score vive en el detalle del vuelo.
import { ChangeDetectionStrategy, Component, ElementRef, afterNextRender, computed, input, output, viewChild } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { LiveArrival } from '../../domain/models/flights.model';
import { OperationalBadgeComponent } from '../../shared/ui/operational-badge.component';
import { fmtTime } from '../../shared/utils/dates';
import { nf } from '../../shared/utils/text';
import { RADAR_COLORS, etaLabel, needsAttention, radarTone } from './radar-map';

@Component({
  selector: 'app-radar-flight-card',
  imports: [MatButtonModule, OperationalBadgeComponent],
  templateUrl: './radar-flight-card.component.html',
  styleUrl: './radar-flight-card.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class RadarFlightCardComponent {
  readonly flight = input.required<LiveArrival>();
  readonly canDetail = input(false);
  readonly closed = output<void>();
  readonly detail = output<number>();
  readonly locate = output<number>();

  private readonly title = viewChild.required<ElementRef<HTMLElement>>('title');
  protected readonly fmtTime = fmtTime;
  protected readonly nf = nf;
  protected readonly etaLabel = etaLabel;

  protected readonly tone = computed(() => radarTone(this.flight().risk));
  protected readonly accent = computed(() => RADAR_COLORS[this.tone()]);
  protected readonly progressPct = computed(() => Math.round(Math.min(1, Math.max(0, this.flight().progress)) * 100));

  /** Alertas derivadas solo de datos presentes en el contrato (sin información ficticia). */
  protected readonly alerts = computed(() => {
    const f = this.flight();
    const list: { icon: string; text: string; tone: 'extreme' | 'high' | 'info' }[] = [];
    if (needsAttention(f.risk)) list.push({ icon: 'priority_high', text: 'Atención prioritaria del operador', tone: radarTone(f.risk) === 'extreme' ? 'extreme' : 'high' });
    if (f.minutesToLanding !== null && f.minutesToLanding <= 0) list.push({ icon: 'flight_land', text: 'Aterrizando', tone: 'info' });
    else if (f.minutesToLanding !== null && f.minutesToLanding < 60) list.push({ icon: 'timer', text: 'Llega en menos de 60 min', tone: 'info' });
    return list;
  });

  constructor() {
    // Lleva el foco al título al abrir (lectores de pantalla y teclado).
    afterNextRender(() => this.title().nativeElement.focus());
  }
}
