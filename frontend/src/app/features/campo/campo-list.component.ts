import { MetricIconComponent } from '../../shared/ui/metric-icon.component';
import { OperationalBadgeComponent } from '../../shared/ui/operational-badge.component';
import { MatMenuModule } from '@angular/material/menu';
import { RowActionsComponent } from '../../shared/ui/row-actions.component';
// Equipo de Campo · listado, formulario y detalle (campo/views.py, templates/campo/*). Mismas reglas que la v1.
import { SortColumn, SortHeaderDirective, TableSort } from '../../shared/ui/table-sort';
import { Latest } from '../../shared/utils/latest';
import { ChangeDetectionStrategy, Component, computed, inject, input, OnInit, signal } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { firstValueFrom } from 'rxjs';
import { ApiService, apiFieldErrors, apiMessage, applyFieldErrors, clearFieldErrors } from '../../core/api/api.service';
import { SessionService } from '../../core/auth/session.service';
import { ToastService } from '../../core/ui/toast.service';
import { CampoOcurrencia, RegistroListResponse } from '../../domain/models/operaciones.model';
import { fmtDate, fmtTime } from '../../shared/utils/dates';
import { PagerComponent } from '../../shared/ui/pager.component';
import { exportCampoXlsx } from './campo-export';

const TIPOS = ['PERSONA DE RIESGO', 'INADMITIDOS', 'HIT', 'COORDINACION', 'OTROS', 'OTRO'];

const CAMPO_SORT = {
  item: { type: 'number', get: (r: CampoOcurrencia) => r.item },
  code: { type: 'text', get: (r: CampoOcurrencia) => r.codigo },
  date: { type: 'date', get: (r: CampoOcurrencia) => r.fecha },
  time: { type: 'text', get: (r: CampoOcurrencia) => r.hora },
  group: { type: 'text', get: (r: CampoOcurrencia) => r.grupo_operativo },
  place: { type: 'text', get: (r: CampoOcurrencia) => r.ubicacion },
  kind: { type: 'text', get: (r: CampoOcurrencia) => r.tipo_ocurrencia },
  person: { type: 'text', get: (r: CampoOcurrencia) => r.nombre_completo },
  nationality: { type: 'text', get: (r: CampoOcurrencia) => r.nacionalidad },
  report: { type: 'text', get: (r: CampoOcurrencia) => r.numero_informe },
  status: { type: 'text', get: (r: CampoOcurrencia) => r.estado },
} satisfies Record<string, SortColumn<CampoOcurrencia>>;

@Component({
  selector: 'app-campo-list',
  imports: [MetricIconComponent, OperationalBadgeComponent, MatMenuModule, RowActionsComponent, SortHeaderDirective, ReactiveFormsModule, RouterLink, MatButtonModule, MatFormFieldModule, MatInputModule, MatSelectModule, PagerComponent],
  templateUrl: './campo-list.component.html',
  styleUrl: '../registros.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CampoListComponent {
  protected readonly metricIcons: Record<string, string> = { hoy: 'event', riesgo: 'gpp_maybe', inadmitidos: 'block', otros: 'more_horiz', total: 'filter_alt' };
  protected readonly sort = new TableSort();
  protected readonly rows = computed(() => this.sort.apply(this.data()?.items ?? [], CAMPO_SORT));
  private readonly latest = new Latest();
  private readonly api = inject(ApiService);
  private readonly toast = inject(ToastService);
  protected readonly session = inject(SessionService);
  protected readonly fmtDate = fmtDate;
  protected readonly fmtTime = fmtTime;
  protected readonly tipos = TIPOS;

  protected readonly form = new FormGroup({
    q: new FormControl('', { nonNullable: true }),
    estado: new FormControl('', { nonNullable: true }),
    tipo: new FormControl('', { nonNullable: true }),
    grupo: new FormControl('', { nonNullable: true }),
    desde: new FormControl('', { nonNullable: true }),
    hasta: new FormControl('', { nonNullable: true }),
  });
  protected readonly applied = signal<Record<string, string>>({});
  protected readonly page = signal(1);
  protected readonly data = signal<RegistroListResponse<CampoOcurrencia> | null>(null);
  protected readonly error = signal('');
  protected readonly hasFilters = computed(() => Object.values(this.applied()).some(Boolean));

  constructor() {
    void this.load();
  }

  submit(): void {
    this.applied.set({ ...this.form.getRawValue() });
    this.page.set(1);
    void this.load();
  }

  clear(): void {
    this.form.reset({ q: '', estado: '', tipo: '', grupo: '', desde: '', hasta: '' });
    this.applied.set({});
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
      const res = await firstValueFrom(this.api.get<RegistroListResponse<CampoOcurrencia>>('/api/campo', { ...this.applied(), page: this.page() }));
      if (this.latest.isCurrent(ticket)) this.data.set(res);
    } catch {
      if (!this.latest.isCurrent(ticket)) return;
      this.error.set('No se pudo cargar el listado de ocurrencias.');
    }
  }

  async exportExcel(): Promise<void> {
    try {
      const all = await firstValueFrom(this.api.get<RegistroListResponse<CampoOcurrencia>>('/api/campo', { ...this.applied(), all: 1 }));
      await exportCampoXlsx(all.items);
      this.toast.ok('Excel de Equipo de Campo generado.');
    } catch {
      this.toast.error('No se pudo generar el Excel.');
    }
  }

}

@Component({
  selector: 'app-campo-form',
  imports: [ReactiveFormsModule, RouterLink, MatButtonModule, MatFormFieldModule, MatInputModule, MatSelectModule],
  template: `
    <div class="page">
      <header class="page-head">
        <div>
          <h1>{{ editing() ? 'Editar ' + (codigo() ?? '') : 'Nueva ocurrencia · Equipo de Campo' }}</h1>
          <p class="lead">Misma estructura del Excel del Equipo de Campo: personal, grupo, ubicación, tipo, detalle e informe.</p>
        </div>
        <a mat-stroked-button routerLink="/campo">Volver al listado</a>
      </header>
      @if (banner()) { <div class="notice error" role="alert">{{ banner() }}</div> }

      <form class="panel" [formGroup]="form" (ngSubmit)="save()" novalidate>
        <h2>Datos operativos</h2>
        <div class="form-grid">
          <mat-form-field appearance="outline"><mat-label>Fecha</mat-label><input matInput type="date" formControlName="fecha" /><mat-error>{{ err('fecha') }}</mat-error></mat-form-field>
          <mat-form-field appearance="outline"><mat-label>Hora</mat-label><input matInput type="time" formControlName="hora" /></mat-form-field>
          <mat-form-field appearance="outline"><mat-label>Grupo operativo</mat-label>
            <mat-select formControlName="grupo_operativo"><mat-option value="">—</mat-option>@for (g of ['A','B','C','D']; track g) { <mat-option [value]="g">Grupo {{ g }}</mat-option> }</mat-select>
          </mat-form-field>
          <mat-form-field appearance="outline"><mat-label>Ubicación</mat-label><input matInput formControlName="ubicacion" placeholder="Ej. RECINTO DE LLEGADAS-10" /><mat-error>{{ err('ubicacion') }}</mat-error></mat-form-field>
          <mat-form-field appearance="outline"><mat-label>Estado</mat-label>
            <mat-select formControlName="estado"><mat-option value="BORRADOR">Borrador</mat-option><mat-option value="REGISTRADO">Registrado</mat-option><mat-option value="ANULADO">Anulado</mat-option></mat-select>
          </mat-form-field>
          <mat-form-field appearance="outline" class="full"><mat-label>Datos del personal de campo</mat-label><textarea matInput rows="3" formControlName="personal_campo" placeholder="Nombres y apellidos del personal de campo (uno por línea)"></textarea></mat-form-field>
        </div>

        <h2 class="mt">Ocurrencia</h2>
        <div class="form-grid">
          <mat-form-field appearance="outline"><mat-label>Tipo de ocurrencia</mat-label>
            <mat-select formControlName="tipo_ocurrencia"><mat-option value="">Seleccione</mat-option>@for (t of tipos; track t) { <mat-option [value]="t">{{ t }}</mat-option> }</mat-select>
            <mat-error>{{ err('tipo_ocurrencia') }}</mat-error>
          </mat-form-field>
          <mat-form-field appearance="outline" class="full"><mat-label>Detalle de la ocurrencia</mat-label><textarea matInput rows="5" formControlName="detalle_ocurrencia" placeholder="Resumen de la ocurrencia: vuelo, hechos, coordinación, resultado…"></textarea><mat-error>{{ err('detalle_ocurrencia') }}</mat-error></mat-form-field>
        </div>

        <h2 class="mt">Persona de la ocurrencia</h2>
        <div class="form-grid">
          <mat-form-field appearance="outline" class="full"><mat-label>{{ form.controls.tipo_ocurrencia.value === 'INADMITIDOS' ? 'Nombre completo *' : 'Nombre completo' }}</mat-label><textarea matInput rows="2" formControlName="nombre_completo"></textarea><mat-error>{{ err('nombre_completo') }}</mat-error></mat-form-field>
          <mat-form-field appearance="outline"><mat-label>Documento</mat-label><input matInput formControlName="documento" /></mat-form-field>
          <mat-form-field appearance="outline"><mat-label>Nacionalidad</mat-label><input matInput formControlName="nacionalidad" /></mat-form-field>
          <mat-form-field appearance="outline"><mat-label>Fecha de nacimiento</mat-label><input matInput type="date" formControlName="fecha_nacimiento" /></mat-form-field>
        </div>

        <h2 class="mt">Informe</h2>
        <mat-form-field appearance="outline" class="full-width"><mat-label>Número de informe / fecha de envío</mat-label><input matInput formControlName="numero_informe" placeholder="Ej. INFORME N° 17-2024 DEL 11NOV2024" /></mat-form-field>

        <div class="actions">
          <button mat-stroked-button type="button" (click)="cancel()">Cancelar</button>
          <span class="spacer"></span>
          <button mat-flat-button color="primary" type="submit" [disabled]="busy()">{{ busy() ? 'Guardando…' : 'Guardar ocurrencia' }}</button>
        </div>
      </form>
    </div>
  `,
  styleUrl: '../registros.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CampoFormComponent implements OnInit {
  readonly id = input<string>();
  private readonly api = inject(ApiService);
  private readonly session = inject(SessionService);
  private readonly router = inject(Router);
  private readonly toast = inject(ToastService);
  protected readonly tipos = TIPOS;
  protected readonly busy = signal(false);
  protected readonly banner = signal('');
  protected readonly serverErrors = signal<Record<string, string[]>>({});
  protected readonly codigo = signal<string | null>(null);
  protected readonly editing = computed(() => !!this.id());
  protected readonly form = new FormGroup({
    fecha: new FormControl('', { nonNullable: true }),
    hora: new FormControl('', { nonNullable: true }),
    personal_campo: new FormControl('', { nonNullable: true }),
    grupo_operativo: new FormControl('', { nonNullable: true }),
    ubicacion: new FormControl('', { nonNullable: true }),
    estado: new FormControl('REGISTRADO', { nonNullable: true }),
    tipo_ocurrencia: new FormControl('', { nonNullable: true }),
    detalle_ocurrencia: new FormControl('', { nonNullable: true }),
    nombre_completo: new FormControl('', { nonNullable: true }),
    documento: new FormControl('', { nonNullable: true }),
    nacionalidad: new FormControl('', { nonNullable: true }),
    fecha_nacimiento: new FormControl('', { nonNullable: true }),
    numero_informe: new FormControl('', { nonNullable: true }),
  });

  ngOnInit(): void {
    const id = this.id();
    if (id) {
      void firstValueFrom(this.api.get<CampoOcurrencia>(`/api/campo/${id}`)).then((r) => {
        this.codigo.set(r.codigo);
        const values = Object.fromEntries(Object.keys(this.form.controls).map((k) => [k, String((r as unknown as Record<string, unknown>)[k] ?? '')]));
        this.form.patchValue(values);
      });
    } else {
      this.form.patchValue({ fecha: new Date().toISOString().slice(0, 10), grupo_operativo: 'A', personal_campo: this.session.user()?.fullName ?? '' });
    }
  }

  protected err(key: string): string {
    return this.serverErrors()[key]?.[0] ?? '';
  }

  async save(): Promise<void> {
    this.banner.set('');
    clearFieldErrors(this.form);
    this.serverErrors.set({});
    this.busy.set(true);
    try {
      const id = this.id();
      const payload = this.form.getRawValue();
      const res = id
        ? await firstValueFrom(this.api.put<{ message: string; item: CampoOcurrencia }>(`/api/campo/${id}`, payload))
        : await firstValueFrom(this.api.post<{ message: string; item: CampoOcurrencia }>('/api/campo', payload));
      this.toast.ok(res.message);
      await this.router.navigateByUrl(`/campo/${res.item.id}`);
    } catch (err) {
      const fe = apiFieldErrors(err);
      this.serverErrors.set(fe);
      applyFieldErrors(this.form, fe);
      this.banner.set(apiMessage(err, 'No se pudo guardar la ocurrencia.'));
    } finally {
      this.busy.set(false);
    }
  }

  cancel(): void {
    void this.router.navigateByUrl('/campo');
  }
}

@Component({
  selector: 'app-campo-detail',
  imports: [OperationalBadgeComponent, RouterLink, MatButtonModule],
  template: `
    <div class="page">
      @if (item(); as r) {
        <header class="page-head">
          <div>
            <h1>{{ r.codigo }}</h1>
            <p class="lead">{{ fmtDate(r.fecha) }}{{ r.hora ? ' · ' + r.hora : '' }} · {{ r.ubicacion || 'Sin ubicación' }}</p>
            <div class="row">
              @if (r.tipo_ocurrencia) { <app-operational-badge kind="type" [value]="r.tipo_ocurrencia" /> }
              <app-operational-badge kind="status" [value]="r.estado" />
            </div>
          </div>
          <div class="actions">
            @if (session.can('campo')) { <a mat-stroked-button [routerLink]="['/campo', r.id, 'editar']">Editar</a> }
            <a mat-button routerLink="/campo">Listado</a>
            @if (session.can('campo') && r.estado !== 'ANULADO') {
              <button mat-stroked-button type="button" class="danger" (click)="annul(r)">Anular</button>
            }
          </div>
        </header>
        <div class="grid grid-2">
          <section class="panel">
            <h2>Operativo</h2>
            <dl class="defs">
              <dt>Ítem</dt><dd>{{ r.item }}</dd>
              <dt>Fecha · hora</dt><dd>{{ fmtDate(r.fecha) }} · {{ r.hora || '—' }}</dd>
              <dt>Grupo</dt><dd>{{ r.grupo_operativo ? 'Grupo ' + r.grupo_operativo : '—' }}</dd>
              <dt>Ubicación</dt><dd>{{ r.ubicacion || '—' }}</dd>
              <dt>Personal de campo</dt><dd style="white-space: pre-line">{{ r.personal_campo || '—' }}</dd>
            </dl>
          </section>
          <section class="panel">
            <h2>Persona</h2>
            <dl class="defs">
              <dt>Nombre</dt><dd>{{ r.nombre_completo || '—' }}</dd>
              <dt>Documento</dt><dd>{{ r.documento || '—' }}</dd>
              <dt>Nacionalidad</dt><dd>{{ r.nacionalidad || '—' }}</dd>
              <dt>F. nacimiento</dt><dd>{{ fmtDate(r.fecha_nacimiento) }}</dd>
              <dt>N° informe</dt><dd>{{ r.numero_informe || '—' }}</dd>
            </dl>
          </section>
          <section class="panel grid-span">
            <h2>Detalle de la ocurrencia</h2>
            <p style="white-space: pre-line">{{ r.detalle_ocurrencia || '—' }}</p>
            <h3 class="mt">Auditoría</h3>
            <p class="small muted">Creado {{ fmtDate(r.created_at) }} · {{ r.created_by }} — Actualizado {{ fmtDate(r.updated_at) }} · {{ r.updated_by }}</p>
          </section>
        </div>
      } @else if (error()) {
        <div class="notice error" role="alert">{{ error() }} <a mat-button routerLink="/campo">Volver al listado</a></div>
      } @else {
        <div class="skeleton skel"></div>
      }
    </div>
  `,
  styleUrl: '../registros.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CampoDetailComponent implements OnInit {
  readonly id = input.required<string>();
  private readonly api = inject(ApiService);
  private readonly toast = inject(ToastService);
  protected readonly session = inject(SessionService);
  protected readonly item = signal<CampoOcurrencia | null>(null);
  protected readonly error = signal('');
  protected readonly fmtDate = fmtDate;
  protected readonly fmtTime = fmtTime;

  ngOnInit(): void {
    void this.load();
  }

  async load(): Promise<void> {
    try {
      this.item.set(await firstValueFrom(this.api.get<CampoOcurrencia>(`/api/campo/${this.id()}`)));
    } catch (err) {
      this.error.set(apiMessage(err, 'No se pudo abrir la ocurrencia.'));
    }
  }


  async annul(r: CampoOcurrencia): Promise<void> {
    if (!confirm('¿Anular esta ocurrencia?')) return;
    try {
      const res = await firstValueFrom(this.api.post<{ message: string }>(`/api/campo/${r.id}/anular`));
      this.toast.warn(res.message);
      await this.load();
    } catch (err) {
      this.toast.error(apiMessage(err));
    }
  }
}
