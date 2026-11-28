import { OperationalBadgeComponent } from '../../shared/ui/operational-badge.component';
import { MatMenuModule } from '@angular/material/menu';
import { RowActionsComponent } from '../../shared/ui/row-actions.component';
// Histórico de Actas Digitales (actas/views.py:listado, templates/actas/actas_list.html). Pestañas por estado, búsqueda por campo y acciones según estado y perfil.
import { SortColumn, SortHeaderDirective, TableSort } from '../../shared/ui/table-sort';
import { Latest } from '../../shared/utils/latest';
import { ChangeDetectionStrategy, Component, inject, signal, computed } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { MatDialog } from '@angular/material/dialog';
import { firstValueFrom } from 'rxjs';
import { ApiService, apiMessage } from '../../core/api/api.service';
import { ToastService } from '../../core/ui/toast.service';
import { ActaListResponse, ActaView, AttachmentListResponse } from '../../domain/models/actas.model';
import { fmtDate, fmtDateTime } from '../../shared/utils/dates';
import { PagerComponent } from '../../shared/ui/pager.component';
import { ActaToolsDialogComponent, ActaToolsData } from './acta-tools-dialog.component';
import { exportActaWord } from './acta-documents';
import { downloadActaFinalExcel } from './acta-final-documents';

type StatusTab = '' | 'BORRADOR' | 'EMITIDA' | 'COMPLETA';

const SEARCH_FIELDS = [
  { v: 'todo', l: 'Todo', ph: 'Nombre, documento, acta, vuelo, inspector…' },
  { v: 'nombre', l: 'Nombre', ph: 'Nombre o apellido del pasajero' },
  { v: 'documento', l: 'Documento', ph: 'Número de documento' },
  { v: 'numero', l: 'Número de acta', ph: 'Número de acta' },
  { v: 'nacionalidad', l: 'Nacionalidad', ph: 'Nacionalidad' },
  { v: 'vuelo', l: 'Vuelo o ruta', ph: 'Código de vuelo o ruta' },
  { v: 'inspector', l: 'Inspector', ph: 'Nombre del inspector' },
  { v: 'resultado', l: 'Resultado o evaluación', ph: 'Resultado o evaluación' },
];

const ACTA_SORT = {
  number: { type: 'text', get: (a: ActaView) => a.actaNumber || a.draftId },
  status: { type: 'text', get: (a: ActaView) => a.workflowLabel },
  expediente: { type: 'text', get: (a: ActaView) => a.expedienteLabel },
  passenger: { type: 'text', get: (a: ActaView) => a.passengerName },
  doc: { type: 'text', get: (a: ActaView) => a.passengerDocument },
  flight: { type: 'text', get: (a: ActaView) => a.flightCode },
  risk: { type: 'risk', get: (a: ActaView) => a.riskEvaluation },
  result: { type: 'text', get: (a: ActaView) => a.finalResultLabel },
  inspector: { type: 'text', get: (a: ActaView) => a.inspectorName },
  date: { type: 'date', get: (a: ActaView) => a.createdAt },
} satisfies Record<string, SortColumn<ActaView>>;

@Component({
  selector: 'app-actas-list',
  imports: [OperationalBadgeComponent, MatMenuModule, RowActionsComponent, SortHeaderDirective, ReactiveFormsModule, RouterLink, MatButtonModule, MatFormFieldModule, MatInputModule, MatSelectModule, PagerComponent],
  templateUrl: './actas-list.component.html',
  styleUrl: './actas-list.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ActasListComponent {
  protected readonly sort = new TableSort();
  protected readonly rows = computed(() => this.sort.apply(this.data()?.items ?? [], ACTA_SORT));
  private readonly latest = new Latest();
  private readonly api = inject(ApiService);
  private readonly toast = inject(ToastService);
  private readonly dialog = inject(MatDialog);
  protected readonly fmtDate = fmtDate;
  protected readonly fmtDateTime = fmtDateTime;
  protected readonly searchFields = SEARCH_FIELDS;

  protected readonly status = signal<StatusTab>('');
  protected readonly page = signal(1);
  protected readonly data = signal<ActaListResponse | null>(null);
  protected readonly error = signal('');
  protected readonly form = new FormGroup({
    field: new FormControl('todo', { nonNullable: true }),
    q: new FormControl('', { nonNullable: true }),
  });
  protected readonly applied = signal({ field: 'todo', q: '' });

  constructor() {
    void this.load();
  }

  protected placeholder(): string {
    return SEARCH_FIELDS.find((f) => f.v === this.form.controls.field.value)?.ph ?? '';
  }

  setStatus(s: StatusTab): void {
    this.status.set(s);
    this.page.set(1);
    void this.load();
  }

  submit(): void {
    this.applied.set(this.form.getRawValue());
    this.page.set(1);
    void this.load();
  }

  clear(): void {
    this.form.reset({ field: 'todo', q: '' });
    this.applied.set({ field: 'todo', q: '' });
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
      const res = await firstValueFrom(this.api.get<ActaListResponse>('/api/actas', { status: this.status(), page: this.page(), ...this.applied() }));
      if (this.latest.isCurrent(ticket)) this.data.set(res);
    } catch (err) {
      if (!this.latest.isCurrent(ticket)) return;
      this.error.set(apiMessage(err, 'No se pudo actualizar el listado.'));
    }
  }

  filtered(): boolean {
    return !!this.applied().q;
  }

  tools(acta: ActaView, mode: ActaToolsData['mode']): void {
    const ref = this.dialog.open(ActaToolsDialogComponent, { data: { acta, mode } satisfies ActaToolsData, width: '640px', maxWidth: '96vw' });
    ref.afterClosed().subscribe((changed) => {
      if (changed) void this.load();
    });
  }

  async word(acta: ActaView): Promise<void> {
    try {
      await exportActaWord(acta);
    } catch (err) {
      this.toast.error(apiMessage(err, 'No se pudo generar el Word.'));
    }
  }

  async finalExcel(acta: ActaView): Promise<void> {
    try {
      const list = await firstValueFrom(this.api.get<AttachmentListResponse>(`/api/actas/${acta.id}/anexos`));
      const files = await Promise.all(list.attachments.map(async (meta) => ({ meta, blob: await firstValueFrom(this.api.blob(`/api/actas/anexos/${meta.id}`)) })));
      await downloadActaFinalExcel(acta, files);
    } catch (err) {
      this.toast.error(apiMessage(err, 'No se pudo generar el Excel del Acta Final.'));
    }
  }

  print(acta: ActaView): void {
    window.open(`/actas/imprimir/${acta.id}`, '_blank');
  }


  /** Estados de la v1: pestañas 1. Borrador, 2. Emitida (sin completas), 3. Completa. */
  tabCount(key: StatusTab): number {
    const c = this.data()?.counts;
    if (!c) return 0;
    return key === '' ? c.all : key === 'BORRADOR' ? c.borrador : key === 'EMITIDA' ? c.emitida : c.completa;
  }
}
