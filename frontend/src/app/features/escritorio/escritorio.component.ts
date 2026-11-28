import { MetricIconComponent } from '../../shared/ui/metric-icon.component';
import { OperationalBadgeComponent } from '../../shared/ui/operational-badge.component';
// Perfilamiento Escritorio (escritorio/views.py, templates/escritorio/perfilamiento_escritorio.html): carga masiva, historial y detalle editable.
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ChangeDetectionStrategy, Component, computed, inject, signal, HostListener } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { MatDialog } from '@angular/material/dialog';
import { debounceTime, firstValueFrom } from 'rxjs';
import { ApiService, apiMessage } from '../../core/api/api.service';
import { ViewportService } from '../../core/layout/viewport.service';
import { ToastService } from '../../core/ui/toast.service';
import { EscritorioBatch, EscritorioRow, EscritorioUploadResult } from '../../domain/models/operaciones.model';
import { ESCRITORIO_COLUMNS, RESULTADOS_ESCRITORIO, RESULT_KEYS, validateEscritorioEdit } from '../../domain/rules/escritorio-import.rules';
import { Page } from '../../domain/models/common.model';
import { fmtDateTime } from '../../shared/utils/dates';
import { PagerComponent } from '../../shared/ui/pager.component';
import { AutofocusDirective } from '../../shared/ui/autofocus.directive';
import { EscritorioRowDialogComponent } from './escritorio-row-dialog.component';

interface HistoryResponse extends Page<EscritorioBatch> {
  totalBatches: number;
}
interface DetailResponse extends Page<EscritorioRow> {
  batch: EscritorioBatch;
}

@Component({
  selector: 'app-escritorio',
  imports: [MetricIconComponent, OperationalBadgeComponent, ReactiveFormsModule, MatButtonModule, MatFormFieldModule, MatInputModule, MatSelectModule, PagerComponent, AutofocusDirective],
  templateUrl: './escritorio.component.html',
  styleUrl: './escritorio.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class EscritorioComponent {
  private readonly api = inject(ApiService);
  private readonly toast = inject(ToastService);
  private readonly dialog = inject(MatDialog);
  protected readonly viewport = inject(ViewportService);
  protected readonly columns = ESCRITORIO_COLUMNS;
  protected readonly resultKeys = RESULT_KEYS;
  protected readonly resultados = RESULTADOS_ESCRITORIO;
  protected readonly fmtDateTime = fmtDateTime;

  // ----- Carga -----
  protected readonly file = signal<File | null>(null);
  protected readonly dragging = signal(false);
  protected readonly uploading = signal(false);
  protected readonly uploadForm = new FormGroup({
    group: new FormControl('', { nonNullable: true }),
    shift: new FormControl('', { nonNullable: true }),
    period: new FormControl('', { nonNullable: true }),
  });
  protected readonly notice = signal<{ tone: 'ok' | 'error' | 'warn'; text: string } | null>(null);
  protected readonly validation = signal<{ message: string; details: string[] } | null>(null);

  // ----- Historial -----
  protected readonly history = signal<HistoryResponse | null>(null);
  protected readonly historyPage = signal(1);
  protected readonly historyError = signal('');
  protected readonly historyFilter = new FormGroup({ q: new FormControl('', { nonNullable: true }), grupo: new FormControl('', { nonNullable: true }) });

  // ----- Detalle -----
  protected readonly detail = signal<DetailResponse | null>(null);
  protected readonly detailPage = signal(1);
  protected readonly detailQuery = new FormControl('', { nonNullable: true });
  protected readonly detailError = signal('');
  /** Ediciones sin guardar: id de fila → campos modificados. Sobreviven al cambio de página. */
  protected readonly edits = signal<Record<number, Record<string, string>>>({});
  protected readonly editing = signal<{ id: number; key: string } | null>(null);
  protected readonly dirtyCount = computed(() => Object.keys(this.edits()).length);
  protected readonly saving = signal(false);

  constructor() {
    void this.loadHistory();
    // ESC-05: la búsqueda del historial se aplica sola tras 350 ms sin teclear.
    this.historyFilter.controls.q.valueChanges.pipe(debounceTime(350), takeUntilDestroyed()).subscribe(() => this.filterHistory());
  }

  // ===== Carga =====
  pick(files: FileList | null): void {
    const f = files?.[0] ?? null;
    this.validation.set(null);
    this.file.set(f);
  }

  onDrop(ev: DragEvent): void {
    ev.preventDefault();
    this.dragging.set(false);
    this.pick(ev.dataTransfer?.files ?? null);
  }

  clearFile(): void {
    this.file.set(null);
    this.validation.set(null);
  }

  sizeMb(f: File): string {
    return (f.size / (1024 * 1024)).toFixed(2);
  }

  async process(): Promise<void> {
    const f = this.file();
    if (!f) return;
    const { group, shift, period } = this.uploadForm.getRawValue();
    if (!shift) {
      this.notice.set({ tone: 'error', text: 'Seleccione el turno: Mañana o Tarde.' });
      return;
    }
    const form = new FormData();
    form.append('file', f);
    form.append('group', group);
    form.append('shift', shift);
    form.append('period', period);
    this.uploading.set(true);
    this.notice.set({ tone: 'warn', text: 'Leyendo Excel y guardando consolidado en BD…' });
    this.validation.set(null);
    try {
      const res = await firstValueFrom(this.api.upload<EscritorioUploadResult>('/api/escritorio/cargas', form));
      this.notice.set({ tone: res.warnings.length ? 'warn' : 'ok', text: res.message });
      this.file.set(null);
      await this.loadHistory();
      await this.openBatch(res.batch.id);
    } catch (err) {
      const body = (err as { error?: { validation?: boolean; details?: string[]; error?: string } }).error;
      if (body?.validation) this.validation.set({ message: body.error ?? 'El archivo no se cargó.', details: body.details ?? [] });
      this.notice.set({ tone: 'error', text: apiMessage(err, 'No se pudo cargar el archivo.') });
    } finally {
      this.uploading.set(false);
    }
  }

  // ===== Historial =====
  async loadHistory(): Promise<void> {
    this.historyError.set('');
    try {
      this.history.set(await firstValueFrom(this.api.get<HistoryResponse>('/api/escritorio/cargas', { ...this.historyFilter.getRawValue(), page: this.historyPage() })));
    } catch (err) {
      this.historyError.set(apiMessage(err, 'No se pudo cargar el historial.'));
    }
  }

  filterHistory(): void {
    this.historyPage.set(1);
    void this.loadHistory();
  }

  goHistory(p: number): void {
    this.historyPage.set(p);
    void this.loadHistory();
  }

  // ===== Detalle =====
  async openBatch(id: number, page = 1): Promise<void> {
    if (this.dirtyCount() && this.detail()?.batch.id !== id && !confirm('Hay cambios sin guardar. ¿Abrir otra carga de todas formas?')) return;
    if (this.detail()?.batch.id !== id) this.edits.set({});
    this.detailPage.set(page);
    this.detailError.set('');
    try {
      this.detail.set(await firstValueFrom(this.api.get<DetailResponse>(`/api/escritorio/cargas/${id}`, { q: this.detailQuery.value, page })));
    } catch (err) {
      this.detailError.set(apiMessage(err, 'No se pudo abrir la carga.'));
    }
  }

  searchRows(): void {
    const d = this.detail();
    if (d) void this.openBatch(d.batch.id, 1);
  }

  goDetail(p: number): void {
    const d = this.detail();
    if (d) void this.openBatch(d.batch.id, p);
  }

  value(row: EscritorioRow, key: string): string {
    return this.edits()[row.id]?.[key] ?? row.fields[key] ?? '';
  }

  isDirtyCell(row: EscritorioRow, key: string): boolean {
    return key in (this.edits()[row.id] ?? {});
  }

  startEdit(row: EscritorioRow, key: string): void {
    this.editing.set({ id: row.id, key });
  }

  isEditing(row: EscritorioRow, key: string): boolean {
    const e = this.editing();
    return !!e && e.id === row.id && e.key === key;
  }

  commit(row: EscritorioRow, key: string, raw: string): void {
    const value = raw.trim();
    this.editing.set(null);
    if (value === (row.fields[key] ?? '') && !this.isDirtyCell(row, key)) return;
    const err = validateEscritorioEdit(key, value);
    if (err) {
      this.toast.error(err);
      return;
    }
    this.edits.update((m) => {
      const next = { ...m, [row.id]: { ...(m[row.id] ?? {}), [key]: value } };
      if (value === (row.fields[key] ?? '')) {
        delete next[row.id][key];
        if (!Object.keys(next[row.id]).length) delete next[row.id];
      }
      return next;
    });
  }

  cancelEdit(): void {
    this.editing.set(null);
  }

  openRow(row: EscritorioRow): void {
    const ref = this.dialog.open(EscritorioRowDialogComponent, {
      data: { row, edits: this.edits()[row.id] ?? {}, columns: this.columns },
      width: '720px',
      maxWidth: '96vw',
      panelClass: 'full-dialog',
    });
    ref.afterClosed().subscribe((changes: Record<string, string> | undefined) => {
      if (!changes) return;
      this.edits.update((m) => {
        const next = { ...m };
        if (Object.keys(changes).length) next[row.id] = changes;
        else delete next[row.id];
        return next;
      });
    });
  }

  async save(): Promise<void> {
    const rows = Object.entries(this.edits()).map(([id, fields]) => ({ id: +id, fields }));
    if (!rows.length) return;
    this.saving.set(true);
    try {
      const d = this.detail();
      const res = await firstValueFrom(this.api.post<{ message: string }>(`/api/escritorio/cargas/${d?.batch.id}/guardar`, { rows }));
      this.toast.ok(res.message);
      this.edits.set({});
      if (d) await this.openBatch(d.batch.id, this.detailPage());
      await this.loadHistory();
    } catch (err) {
      const details = (err as { error?: { details?: string[] } }).error?.details;
      this.toast.error(details?.length ? details[0] : apiMessage(err, 'No se pudieron guardar los cambios.'));
    } finally {
      this.saving.set(false);
    }
  }

  async remove(): Promise<void> {
    const d = this.detail();
    if (!d) return;
    if (this.dirtyCount() && !confirm('Hay cambios sin guardar. ¿Eliminar esta carga de todas formas?')) return;
    if (!confirm('¿Eliminar esta carga y todas sus filas?')) return;
    try {
      await firstValueFrom(this.api.delete(`/api/escritorio/cargas/${d.batch.id}`));
      this.toast.warn('Carga eliminada.');
      this.detail.set(null);
      this.edits.set({});
      await this.loadHistory();
    } catch (err) {
      this.toast.error(apiMessage(err));
    }
  }


  /** Avisa al salir con cambios sin guardar (beforeunload de la v1). */
  @HostListener('window:beforeunload', ['$event'])
  onBeforeUnload(ev: BeforeUnloadEvent): void {
    if (this.dirtyCount()) ev.preventDefault();
  }

  /** Campos más relevantes mostrados en la tarjeta móvil. */
  protected readonly cardKeys = ['apellido1', 'nombres', 'numero_documento', 'nacionalidad1', 'fecha_analisis', 'resultado_escritorio', 'accion_recomendada', 'servidor_perfilamiento'];
  protected label(key: string): string {
    return this.columns.find((c) => c.key === key)?.header ?? key;
  }
}
