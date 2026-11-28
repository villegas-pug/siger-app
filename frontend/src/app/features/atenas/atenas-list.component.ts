import { MetricIconComponent } from '../../shared/ui/metric-icon.component';
import { OperationalBadgeComponent } from '../../shared/ui/operational-badge.component';
import { MatMenuModule } from '@angular/material/menu';
import { RowActionsComponent } from '../../shared/ui/row-actions.component';
// Grupo Atenas · listado (atenas/views.py:list, templates/atenas/list.html). Filtros, KPIs del día y exportación Excel.
import { SortColumn, SortHeaderDirective, TableSort } from '../../shared/ui/table-sort';
import { Latest } from '../../shared/utils/latest';
import { ChangeDetectionStrategy, Component, inject, signal, computed } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { firstValueFrom } from 'rxjs';
import { ApiService } from '../../core/api/api.service';
import { AtenasRegistro, RegistroListResponse } from '../../domain/models/operaciones.model';
import { fmtDate, fmtTime } from '../../shared/utils/dates';
import { PagerComponent } from '../../shared/ui/pager.component';
import { ToastService } from '../../core/ui/toast.service';
import { exportAtenasXlsx } from './atenas-export';
import { SessionService } from '../../core/auth/session.service';
import { QueryValue } from '../../core/api/api.service';

const ATENAS_SORT = {
  item: { type: 'number', get: (r: AtenasRegistro) => r.item },
  code: { type: 'text', get: (r: AtenasRegistro) => r.codigo },
  date: { type: 'date', get: (r: AtenasRegistro) => r.fecha },
  start: { type: 'text', get: (r: AtenasRegistro) => r.hora_inicio_atencion },
  end: { type: 'text', get: (r: AtenasRegistro) => r.hora_fin_atencion },
  server: { type: 'text', get: (r: AtenasRegistro) => r.servidor_a_cargo },
  doc: { type: 'text', get: (r: AtenasRegistro) => `${r.tipo_documento} ${r.numero_identidad}` },
  holder: { type: 'text', get: (r: AtenasRegistro) => `${r.primer_apellido} ${r.segundo_apellido} ${r.nombres}` },
  nationality: { type: 'text', get: (r: AtenasRegistro) => r.nacionalidad },
  result: { type: 'text', get: (r: AtenasRegistro) => r.resultado },
  status: { type: 'text', get: (r: AtenasRegistro) => r.estado },
} satisfies Record<string, SortColumn<AtenasRegistro>>;

@Component({
  selector: 'app-atenas-list',
  imports: [MetricIconComponent, OperationalBadgeComponent, MatMenuModule, RowActionsComponent, SortHeaderDirective, ReactiveFormsModule, RouterLink, MatButtonModule, MatFormFieldModule, MatInputModule, MatSelectModule, PagerComponent],
  templateUrl: './atenas-list.component.html',
  styleUrl: '../registros.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AtenasListComponent {
  protected readonly metricIcons: Record<string, string> = { hoy: 'event', autenticos: 'verified', falsos: 'cancel', detenidos: 'pause_circle', total: 'filter_alt' };
  protected readonly sort = new TableSort();
  protected readonly rows = computed(() => this.sort.apply(this.data()?.items ?? [], ATENAS_SORT));
  private readonly latest = new Latest();
  private readonly api = inject(ApiService);
  private readonly toast = inject(ToastService);
  protected readonly session = inject(SessionService);
  protected readonly fmtDate = fmtDate;
  protected readonly fmtTime = fmtTime;

  protected readonly form = new FormGroup({
    q: new FormControl('', { nonNullable: true }),
    estado: new FormControl('', { nonNullable: true }),
    resultado: new FormControl('', { nonNullable: true }),
    desde: new FormControl('', { nonNullable: true }),
    hasta: new FormControl('', { nonNullable: true }),
  });
  protected readonly applied = signal<Record<string, string>>({});
  protected readonly page = signal(1);
  protected readonly data = signal<RegistroListResponse<AtenasRegistro> | null>(null);
  protected readonly loading = signal(false);
  protected readonly error = signal('');

  constructor() {
    void this.load();
  }

  protected params(): Record<string, QueryValue> {
    return { ...this.applied(), page: this.page() };
  }

  submit(): void {
    this.applied.set({ ...this.form.getRawValue() });
    this.page.set(1);
    void this.load();
  }

  clear(): void {
    this.form.reset({ q: '', estado: '', resultado: '', desde: '', hasta: '' });
    this.applied.set({});
    this.page.set(1);
    void this.load();
  }

  goPage(p: number): void {
    this.page.set(p);
    void this.load();
  }

  async load(): Promise<void> {
    this.loading.set(true);
    this.error.set('');
    const ticket = this.latest.next();
    try {
      const res = await firstValueFrom(this.api.get<RegistroListResponse<AtenasRegistro>>('/api/atenas', this.params()));
      if (this.latest.isCurrent(ticket)) this.data.set(res);
    } catch {
      if (!this.latest.isCurrent(ticket)) return;
      this.error.set('No se pudo cargar el listado de atenciones.');
    } finally {
      if (this.latest.isCurrent(ticket)) this.loading.set(false);
    }
  }

  async exportExcel(): Promise<void> {
    try {
      const all = await firstValueFrom(this.api.get<RegistroListResponse<AtenasRegistro>>('/api/atenas', { ...this.applied(), page: 1, all: 1 }));
      await exportAtenasXlsx(all.items);
      this.toast.ok('Excel de Red Atenas generado.');
    } catch {
      this.toast.error('No se pudo generar el Excel.');
    }
  }

}
