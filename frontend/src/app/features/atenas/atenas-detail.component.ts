import { OperationalBadgeComponent } from '../../shared/ui/operational-badge.component';
// Detalle de una atención Red Atenas (templates/atenas/detail.html). Anular no pide motivo, como en la v1.
import { ChangeDetectionStrategy, Component, inject, input, signal, OnInit } from '@angular/core';
import { RouterLink } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { firstValueFrom } from 'rxjs';
import { ApiService, apiMessage } from '../../core/api/api.service';
import { SessionService } from '../../core/auth/session.service';
import { ToastService } from '../../core/ui/toast.service';
import { AtenasRegistro } from '../../domain/models/operaciones.model';
import { fmtDate, fmtTime } from '../../shared/utils/dates';

@Component({
  selector: 'app-atenas-detail',
  imports: [OperationalBadgeComponent, RouterLink, MatButtonModule],
  template: `
    <div class="page">
      @if (item(); as r) {
        <header class="page-head">
          <div>
            <h1>{{ r.codigo }}</h1>
            <p class="lead">{{ fullName(r) }} · {{ r.tipo_documento }} {{ r.numero_identidad }} · {{ fmtDate(r.fecha) }}</p>
            <div class="row">
              <app-operational-badge kind="result" [value]="r.resultado || 'PENDIENTE'" />
              @if (r.detenido === 'SI') { <span class="pill bad">DETENIDO</span> }
              @if (r.interceptado === 'SI') { <span class="pill bad">INTERCEPTADO</span> }
              <app-operational-badge kind="status" [value]="r.estado" />
            </div>
          </div>
          <div class="actions">
            @if (session.can('atenas')) {
              <a mat-stroked-button [routerLink]="['/atenas', r.id, 'editar']">Editar</a>
            }
            <a mat-button routerLink="/atenas">Listado</a>
            @if (session.can('atenas') && r.estado !== 'ANULADO') {
              <button mat-stroked-button type="button" class="danger" (click)="annul(r)" [disabled]="busy()">Anular</button>
            }
          </div>
        </header>

        <div class="grid grid-2">
          <section class="panel">
            <h2>Atención</h2>
            <dl class="defs">
              <dt>N°</dt><dd>{{ r.item }}</dd>
              <dt>Fecha</dt><dd>{{ fmtDate(r.fecha) }}</dd>
              <dt>Hora inicio → fin</dt><dd>{{ fmtTime(r.hora_inicio_atencion) }} → {{ fmtTime(r.hora_fin_atencion) }}</dd>
              <dt>Servidor</dt><dd>{{ r.servidor_a_cargo || '—' }}</dd>
            </dl>
            <h2 class="mt">Autoridad requiriente</h2>
            <dl class="defs">
              <dt>Autoridad</dt><dd>{{ r.autoridad_requiriente || '—' }}</dd>
              <dt>País · provincia · localidad</dt><dd>{{ r.pais || '—' }} · {{ r.provincia || '—' }} · {{ r.localidad || '—' }}</dd>
              <dt>Medio</dt><dd>{{ r.medio || '—' }}</dd>
              <dt>Teléfono</dt><dd>{{ r.telefono || '—' }}</dd>
              <dt>Requiriente</dt><dd>{{ [r.requiriente_primer_apellido, r.requiriente_segundo_apellido, r.requiriente_nombres].filter(x => !!x).join(' ') || '—' }}</dd>
              <dt>CP</dt><dd>{{ r.carne_profesional || '—' }}</dd>
            </dl>
          </section>

          <section class="panel">
            <h2>Documento y titular</h2>
            <dl class="defs">
              <dt>¿Conoce el documento?</dt><dd>{{ r.conoce_documento || '—' }}</dd>
              <dt>País emisor · tipo</dt><dd>{{ r.pais_emite_documento || '—' }} · <app-operational-badge kind="type" [value]="r.tipo_documento" /></dd>
              <dt>N° identidad · soporte</dt><dd>{{ r.numero_identidad || '—' }} · {{ r.numero_soporte || '—' }}</dd>
              <dt>Nacionalidad · año</dt><dd>{{ r.nacionalidad || '—' }} · {{ r.anio_expedicion ?? '—' }}</dd>
              <dt>Titular</dt><dd>{{ fullName(r) }}</dd>
              <dt>Sexo · nacimiento</dt><dd>{{ sexLabel(r.sexo) }} · {{ fmtDate(r.fecha_nacimiento) }}</dd>
            </dl>
          </section>

          <section class="panel grid-span">
            <h2>Resultado</h2>
            <dl class="defs">
              <dt>Comentarios</dt><dd>{{ r.comentarios || '—' }}</dd>
              <dt>Ruta</dt><dd>{{ r.ruta || '—' }}</dd>
              <dt>Consulta · país Red Atenas</dt><dd>{{ r.consulta_red_atenas }} · {{ r.pais_red_atenas || '—' }}</dd>
              <dt>Resultado</dt><dd><app-operational-badge kind="result" [value]="r.resultado || 'PENDIENTE'" /></dd>
              <dt>Detenido · interceptado · informe</dt><dd>{{ r.detenido }} · {{ r.interceptado }} · {{ r.informe_tecnico }}</dd>
              <dt>N° NI / Informe</dt><dd>{{ r.numero_ni_informe || '—' }}</dd>
              <dt>Acciones</dt><dd>{{ r.acciones_resultado || '—' }}</dd>
              <dt>Observaciones</dt><dd>{{ r.observaciones || '—' }}</dd>
            </dl>
          </section>
        </div>
      } @else if (error()) {
        <div class="notice error" role="alert">{{ error() }} <a mat-button routerLink="/atenas">Volver al listado</a></div>
      } @else {
        <div class="skeleton skel"></div>
      }
    </div>
  `,
  styleUrl: '../registros.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AtenasDetailComponent implements OnInit {
  readonly id = input.required<string>();
  private readonly api = inject(ApiService);
  private readonly toast = inject(ToastService);
  protected readonly session = inject(SessionService);
  protected readonly item = signal<AtenasRegistro | null>(null);
  protected readonly error = signal('');
  protected readonly busy = signal(false);
  protected readonly fmtDate = fmtDate;
  protected readonly fmtTime = fmtTime;

  ngOnInit(): void {
    void this.load();
  }

  async load(): Promise<void> {
    this.error.set('');
    try {
      this.item.set(await firstValueFrom(this.api.get<AtenasRegistro>(`/api/atenas/${this.id()}`)));
    } catch (err) {
      this.error.set(apiMessage(err, 'No se pudo abrir el registro.'));
    }
  }

  fullName(r: AtenasRegistro): string {
    return [r.primer_apellido, r.segundo_apellido, r.nombres].filter((x) => !!x && x !== '-').join(' ') || '—';
  }

  sexLabel(s: string): string {
    return s === 'M' ? 'Masculino' : s === 'F' ? 'Femenino' : s === 'X' ? 'No especificado' : '—';
  }

  async annul(r: AtenasRegistro): Promise<void> {
    if (!confirm('¿Anular este registro?')) return;
    this.busy.set(true);
    try {
      const res = await firstValueFrom(this.api.post<{ message: string }>(`/api/atenas/${r.id}/anular`));
      this.toast.warn(res.message);
      await this.load();
    } catch (err) {
      this.toast.error(apiMessage(err));
    } finally {
      this.busy.set(false);
    }
  }
}
