import { MetricIconComponent } from '../../shared/ui/metric-icon.component';
import { OperationalBadgeComponent } from '../../shared/ui/operational-badge.component';
import { MatMenuModule } from '@angular/material/menu';
import { RowActionsComponent } from '../../shared/ui/row-actions.component';
// Perfilamiento Estándar (estandar/views.py, perfilamiento-estandar-vuelo.js): precarga por vuelo, grilla de 16 columnas y cargas guardadas.
import { ChangeDetectionStrategy, Component, computed, inject, signal, HostListener } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatDialog } from '@angular/material/dialog';
import { firstValueFrom } from 'rxjs';
import { ApiService, apiMessage } from '../../core/api/api.service';
import { ViewportService } from '../../core/layout/viewport.service';
import { SessionService } from '../../core/auth/session.service';
import { ToastService } from '../../core/ui/toast.service';
import { Page } from '../../domain/models/common.model';
import { EstandarBatch, EstandarPrecarga, EstandarPrecargaRow } from '../../domain/models/operaciones.model';
import { ESTANDAR_COLUMNS, estandarFieldErrors, estandarState } from '../../domain/rules/estandar.rules';
import { fmtDate, fmtDateTime, todayLima } from '../../shared/utils/dates';
import { PagerComponent } from '../../shared/ui/pager.component';
import { EstandarRowDialogComponent } from './estandar-row-dialog.component';

interface DetailResponse {
  batch: EstandarBatch;
  rows: EstandarPrecargaRow[];
}

@Component({
  selector: 'app-estandar',
  imports: [MetricIconComponent, OperationalBadgeComponent, MatMenuModule, RowActionsComponent, ReactiveFormsModule, MatButtonModule, MatFormFieldModule, MatInputModule, PagerComponent],
  templateUrl: './estandar.component.html',
  styleUrl: './estandar.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class EstandarComponent {
  private readonly api = inject(ApiService);
  private readonly toast = inject(ToastService);
  private readonly dialog = inject(MatDialog);
  protected readonly session = inject(SessionService);
  protected readonly viewport = inject(ViewportService);
  protected readonly columns = ESTANDAR_COLUMNS;
  protected readonly fmtDate = fmtDate;
  protected readonly fmtDateTime = fmtDateTime;

  protected readonly flightForm = new FormGroup({
    code: new FormControl('', { nonNullable: true }),
    date: new FormControl(todayLima(), { nonNullable: true }),
  });

  protected readonly rows = signal<EstandarPrecargaRow[]>([]);
  protected readonly meta = signal<EstandarPrecarga | null>(null);
  protected readonly editingBatchId = signal<number | null>(null);
  protected readonly dirty = signal(false);
  protected readonly searching = signal(false);
  protected readonly saving = signal(false);
  protected readonly notice = signal<{ tone: 'ok' | 'error' | 'warn'; text: string } | null>(null);
  protected readonly flightLine = signal('');

  protected readonly total = computed(() => this.rows().length);
  protected readonly redCells = computed(() => this.rows().reduce((s, r) => s + r.errors.length, 0));
  protected readonly ready = computed(() => this.rows().filter((r) => r.errors.length === 0).length);
  protected readonly state = computed(() => estandarState(this.rows(), this.dirty()));

  // ----- Cargas guardadas -----
  protected readonly saved = signal<Page<EstandarBatch> | null>(null);
  protected readonly savedPage = signal(1);
  protected readonly savedQuery = new FormControl('', { nonNullable: true });
  protected readonly savedError = signal('');
  protected readonly review = signal<DetailResponse | null>(null);

  constructor() {
    void this.loadSaved();
  }

  operator(): string {
    return this.session.user()?.fullName ?? '';
  }

  // ===== Búsqueda =====
  async search(): Promise<void> {
    const { code, date } = this.flightForm.getRawValue();
    if (!code.trim() || !date) {
      this.notice.set({ tone: 'error', text: 'Indique el código de vuelo y la fecha.' });
      return;
    }
    if (this.dirty() && !confirm('Hay cambios sin guardar. ¿Buscar otro vuelo de todas formas?')) return;
    this.searching.set(true);
    this.notice.set({ tone: 'warn', text: 'Consultando pasajeros del vuelo…' });
    this.review.set(null);
    try {
      const res = await firstValueFrom(this.api.get<EstandarPrecarga>('/api/estandar/vuelo', { code, date }));
      this.meta.set(res);
      this.rows.set(res.rows);
      this.editingBatchId.set(res.batchId);
      this.dirty.set(false);
      const f = res.flights[0];
      this.flightLine.set(`${f.flightCode} ${f.origin} → ${f.destination} ${fmtDateTime(f.departure)} · ${res.total} pasajeros en pantalla.`);
      this.notice.set(res.docNote ? { tone: 'warn', text: res.docNote } : null);
    } catch (err) {
      this.rows.set([]);
      this.meta.set(null);
      this.flightLine.set('');
      this.notice.set({ tone: 'error', text: apiMessage(err, 'No se pudo consultar el vuelo.') });
    } finally {
      this.searching.set(false);
    }
  }

  // ===== Edición =====
  setValue(index: number, key: string, value: string): void {
    this.rows.update((rs) => rs.map((r, i) => {
      if (i !== index) return r;
      const fields = { ...r.fields, [key]: value };
      return { ...r, fields, errors: estandarFieldErrors(fields) };
    }));
    this.dirty.set(true);
  }

  hasError(r: EstandarPrecargaRow, key: string): boolean {
    return r.errors.includes(key);
  }

  openRow(index: number): void {
    const r = this.rows()[index];
    const ref = this.dialog.open(EstandarRowDialogComponent, { data: { fields: { ...r.fields }, columns: this.columns, title: `${r.fields['apellidos_pax']}, ${r.fields['nombre_pax']}` }, width: '640px', maxWidth: '96vw', panelClass: 'full-dialog' });
    ref.afterClosed().subscribe((fields: Record<string, string> | undefined) => {
      if (!fields) return;
      this.rows.update((rs) => rs.map((x, i) => (i === index ? { ...x, fields, errors: estandarFieldErrors(fields) } : x)));
      this.dirty.set(true);
    });
  }

  // ===== Guardado =====
  async save(): Promise<void> {
    if (!this.rows().length) return;
    const { code, date } = this.flightForm.getRawValue();
    this.saving.set(true);
    try {
      const res = await firstValueFrom(this.api.post<{ message: string }>('/api/estandar/vuelo/guardar', {
        code, date, batchId: this.editingBatchId(),
        rows: this.rows().map((r) => ({ passengerId: r.passengerId, flightId: r.flightId, fields: r.fields })),
      }));
      this.toast.ok(res.message);
      this.dirty.set(false);
      await this.loadSaved();
      await this.refreshAfterSave();
    } catch (err) {
      this.notice.set({ tone: 'error', text: apiMessage(err, 'No se pudo guardar la carga.') });
    } finally {
      this.saving.set(false);
    }
  }

  private async refreshAfterSave(): Promise<void> {
    const { code, date } = this.flightForm.getRawValue();
    const res = await firstValueFrom(this.api.get<EstandarPrecarga>('/api/estandar/vuelo', { code, date }));
    this.meta.set(res);
    this.rows.set(res.rows);
    this.editingBatchId.set(res.batchId);
  }

  saveHint(): string {
    const pending = this.total() - this.ready();
    return `${this.ready()} listas · ${pending} pendientes${this.dirty() ? ' · hay cambios sin guardar' : ''}`;
  }

  // ===== Cargas guardadas =====
  async loadSaved(): Promise<void> {
    this.savedError.set('');
    try {
      this.saved.set(await firstValueFrom(this.api.get<Page<EstandarBatch>>('/api/estandar/cargas', { q: this.savedQuery.value, page: this.savedPage() })));
    } catch (err) {
      this.savedError.set(apiMessage(err, 'No se pudo cargar el listado.'));
    }
  }

  searchSaved(): void {
    this.savedPage.set(1);
    void this.loadSaved();
  }

  goSaved(p: number): void {
    this.savedPage.set(p);
    void this.loadSaved();
  }

  async openReview(b: EstandarBatch): Promise<void> {
    try {
      this.review.set(await firstValueFrom(this.api.get<DetailResponse>(`/api/estandar/cargas/${b.id}`)));
    } catch (err) {
      this.toast.error(apiMessage(err));
    }
  }

  async editBatch(b: EstandarBatch): Promise<void> {
    this.flightForm.setValue({ code: b.flightCode, date: b.flightDate });
    await this.search();
    this.notice.set({ tone: 'ok', text: `Carga #${b.id} lista para editar (${b.importedRows} filas). Guarde para actualizar todo el historial.` });
  }


  @HostListener('window:beforeunload', ['$event'])
  onBeforeUnload(ev: BeforeUnloadEvent): void {
    if (this.dirty()) ev.preventDefault();
  }
}
