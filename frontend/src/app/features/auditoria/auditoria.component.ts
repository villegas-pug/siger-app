import { MetricIconComponent } from '../../shared/ui/metric-icon.component';
// Bitácora de auditoría (auditoria/views.py, templates/auditoria/bitacora.html). Solo administrador.
import { SortColumn, SortHeaderDirective, TableSort } from '../../shared/ui/table-sort';
import { Latest } from '../../shared/utils/latest';
import { ChangeDetectionStrategy, Component, inject, signal, computed } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { firstValueFrom } from 'rxjs';
import { ApiService, apiMessage } from '../../core/api/api.service';
import { ToastService } from '../../core/ui/toast.service';
import { AuditEvent, AuditListResponse } from '../../domain/models/platform.model';
import { MODULE_CATALOG } from '../../domain/rules/access.rules';
import { fmtDateTime } from '../../shared/utils/dates';
import { PagerComponent } from '../../shared/ui/pager.component';

const ACTIONS = ['LOGIN', 'LOGIN_FALLIDO', 'LOGOUT', 'CONSULTA', 'BUSQUEDA', 'ALTA', 'EDICION', 'ELIMINACION', 'DESCARGA', 'ACCESO_DENEGADO', 'CAMBIO_PASSWORD', 'SINCRONIZACION'] as const;

const AUDIT_SORT = {
  date: { type: 'date', get: (e: AuditEvent) => e.createdAt },
  user: { type: 'text', get: (e: AuditEvent) => e.actorName || e.actorUsername },
  role: { type: 'text', get: (e: AuditEvent) => String(e.extra['perfil'] ?? e.actorRole ?? '') },
  action: { type: 'text', get: (e: AuditEvent) => e.action },
  module: { type: 'text', get: (e: AuditEvent) => e.module },
  summary: { type: 'text', get: (e: AuditEvent) => e.summary },
  target: { type: 'text', get: (e: AuditEvent) => e.targetLabel || e.queryText },
  ip: { type: 'text', get: (e: AuditEvent) => e.ipAddress },
} satisfies Record<string, SortColumn<AuditEvent>>;

@Component({
  selector: 'app-auditoria',
  imports: [MetricIconComponent, SortHeaderDirective, ReactiveFormsModule, MatButtonModule, MatFormFieldModule, MatInputModule, MatSelectModule, PagerComponent],
  templateUrl: './auditoria.component.html',
  styleUrl: './auditoria.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AuditoriaComponent {
  protected readonly sort = new TableSort();
  protected readonly rows = computed(() => this.sort.apply(this.data()?.items ?? [], AUDIT_SORT));
  private readonly latest = new Latest();
  private readonly api = inject(ApiService);
  private readonly toast = inject(ToastService);
  protected readonly fmtDateTime = fmtDateTime;
  protected readonly actions = ACTIONS;
  protected readonly modules = MODULE_CATALOG;
  protected readonly data = signal<AuditListResponse | null>(null);
  protected readonly page = signal(1);
  protected readonly error = signal('');
  protected readonly applied = signal<Record<string, string>>({});

  protected readonly form = new FormGroup({
    q: new FormControl('', { nonNullable: true }),
    usuario: new FormControl('', { nonNullable: true }),
    action: new FormControl('', { nonNullable: true }),
    module: new FormControl('', { nonNullable: true }),
    desde: new FormControl('', { nonNullable: true }),
    hasta: new FormControl('', { nonNullable: true }),
  });

  constructor() {
    void this.load();
  }

  submit(): void {
    this.applied.set({ ...this.form.getRawValue() });
    this.page.set(1);
    void this.load();
  }

  clear(): void {
    this.form.reset({ q: '', usuario: '', action: '', module: '', desde: '', hasta: '' });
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
      const res = await firstValueFrom(this.api.get<AuditListResponse>('/api/auditoria', { ...this.applied(), page: this.page() }));
      if (this.latest.isCurrent(ticket)) this.data.set(res);
    } catch (err) {
      if (!this.latest.isCurrent(ticket)) return;
      this.error.set(apiMessage(err, 'No se pudo cargar la bitácora.'));
    }
  }

  /** Exporta hasta 5000 filas filtradas como CSV UTF-8 con BOM (auditoria/views.py:97-117). */
  async exportCsv(): Promise<void> {
    try {
      const res = await firstValueFrom(this.api.get<{ rows: Record<string, string | number>[] }>('/api/auditoria/export', this.applied()));
      const cols: [string, string][] = [
        ['fecha', 'Fecha'], ['usuario', 'Usuario'], ['perfil', 'Perfil'], ['accion', 'Acción'], ['modulo', 'Módulo'], ['resumen', 'Resumen'],
        ['registro', 'Registro'], ['criterio', 'Criterio'], ['ip', 'IP'], ['ruta', 'Ruta'], ['estado', 'Estado HTTP'],
      ];
      const esc = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`;
      const lines = [cols.map(([, h]) => esc(h)).join(',')].concat(res.rows.map((r) => cols.map(([k]) => esc(r[k])).join(',')));
      const blob = new Blob(['﻿' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'bitacora-siger.csv';
      a.click();
      URL.revokeObjectURL(url);
      this.toast.ok(`Bitácora exportada (${res.rows.length} filas).`);
    } catch (err) {
      this.toast.error(apiMessage(err, 'No se pudo exportar la bitácora.'));
    }
  }

  actionClass(a: string): string {
    if (a === 'ELIMINACION' || a === 'ACCESO_DENEGADO' || a === 'LOGIN_FALLIDO') return 'extreme';
    if (a === 'ALTA' || a === 'EDICION') return 'info';
    if (a === 'DESCARGA') return 'purple';
    return 'teal';
  }

  trackEvent(_i: number, e: AuditEvent): number {
    return e.id;
  }
}
