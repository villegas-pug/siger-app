import { OperationalBadgeComponent } from '../../shared/ui/operational-badge.component';
// Wizard de Acta Digital PS / Perfilamiento Secundario (acta-digital-wizard.js, acta-manual-v337.js). Campos desde acta-schema.ts.
import { ChangeDetectionStrategy, Component, ElementRef, Injector, afterNextRender, computed, inject, signal, OnInit, OnDestroy } from '@angular/core';
import { DatePipe } from '@angular/common';
import { AbstractControl, FormControl, FormGroup, ReactiveFormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { MatAutocompleteModule } from '@angular/material/autocomplete';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { MatDialog } from '@angular/material/dialog';
import { ErrorStateMatcher } from '@angular/material/core';
import { firstValueFrom } from 'rxjs';
import { ApiService, apiFieldErrors, apiMessage } from '../../core/api/api.service';
import { SessionService } from '../../core/auth/session.service';
import { ToastService } from '../../core/ui/toast.service';
import { ActaCorrection, ActaDetailResponse, ActaForm, ActaFormKey, ActaSaveRequest, ActaSaveResponse, ActaStaffMember, ActaView, FlightLookupResponse, Impediment, StaffRole } from '../../domain/models/actas.model';
import { ACTA_FORM_KEYS, ART_GROUPS, ART_LABELS, MAX_IMPEDIMENTS, cleanCorrectionReason, draftHasContent, emptyActaForm, newDraftId, parseImpediments, recommendationFor, serializeImpediments, validateActaForIssue } from '../../domain/rules/acta.rules';
import { ContactHistoryRow } from '../../domain/models/flights.model';
import { todayLima, nowTimeLima } from '../../shared/utils/dates';
import { ACTA_STEPS, FieldDef } from './acta-schema';
import { ActaToolsDialogComponent } from './acta-tools-dialog.component';
import { buildActaDocument } from '../../domain/rules/acta-document.rules';
import { exportActaWord } from './acta-documents';

type Mode = 'new' | 'linked' | 'edit' | 'view' | 'correct';
const RECOVERY_KEY = 'sigerActaRecovery';
const AUTOSAVE_MS = 1200;

@Component({
  selector: 'app-acta-wizard',
  imports: [OperationalBadgeComponent, ReactiveFormsModule, RouterLink, DatePipe, MatAutocompleteModule, MatButtonModule, MatFormFieldModule, MatInputModule, MatSelectModule],
  templateUrl: './acta-wizard.component.html',
  styleUrl: './acta-wizard.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ActaWizardComponent implements OnInit, OnDestroy {
  private readonly api = inject(ApiService);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly injector = inject(Injector);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly toast = inject(ToastService);
  private readonly dialog = inject(MatDialog);
  protected readonly session = inject(SessionService);

  protected readonly steps = ACTA_STEPS;
  protected readonly groups = ART_GROUPS;
  protected readonly labels = ART_LABELS;
  protected readonly maxImpediments = MAX_IMPEDIMENTS;

  protected readonly mode = signal<Mode>('new');
  protected readonly blank = signal(false);
  protected readonly step = signal(0);
  protected readonly actaId = signal<string | null>(null);
  protected readonly acta = signal<ActaView | null>(null);
  protected readonly loading = signal(true);
  protected readonly busy = signal(false);
  protected readonly status = signal('');
  protected readonly banner = signal<{ tone: 'ok' | 'error' | 'warn' | 'info'; text: string } | null>(null);
  protected readonly issues = signal<string[]>([]);
  protected readonly fieldErrors = signal<Partial<Record<ActaFormKey, string>>>({});
  protected readonly impediments = signal<Impediment[]>([]);
  protected readonly correction = signal<ActaCorrection[]>([]);
  protected readonly askReason = signal(false);
  protected readonly contactHistory = signal<ContactHistoryRow[]>([]);
  protected readonly staffOptions = signal<Partial<Record<ActaFormKey, ActaStaffMember[]>>>({});
  protected readonly draftId = signal(newDraftId(todayLima()));

  protected readonly form = new FormGroup(
    Object.fromEntries(ACTA_FORM_KEYS.map((k) => [k, new FormControl('', { nonNullable: true })])) as Record<ActaFormKey, FormControl<string>>,
  );
  private readonly controlKeys = new Map<AbstractControl, ActaFormKey>(
    ACTA_FORM_KEYS.map((key) => [this.form.controls[key], key]),
  );
  protected readonly fieldMatcher: ErrorStateMatcher = {
    isErrorState: (control) => {
      const key = control ? this.controlKeys.get(control) : undefined;
      return key !== undefined && !!this.err(key);
    },
  };
  protected readonly readOnly = computed(() => this.mode() === 'view');
  protected readonly isLastStep = computed(() => this.step() === this.steps.length - 1);
  protected readonly canEdit = computed(() => this.mode() !== 'view' && (this.mode() !== 'correct' || this.session.canCorrectIssued()));
  protected readonly workflowLabel = computed(() => this.acta()?.workflowLabel ?? '1. BORRADOR');
  protected readonly issued = computed(() => this.acta()?.status === 'EMITIDA' || this.form.controls.status.value === 'EMITIDA');
  protected readonly statusLabel = computed(() => (this.issued() ? (this.acta()?.workflow === 'COMPLETA' ? 'COMPLETA' : 'EMITIDA') : 'BORRADOR'));

  private autosaveTimer: ReturnType<typeof setTimeout> | null = null;
  private lookupTimer: ReturnType<typeof setTimeout> | null = null;
  private staffTimers = new Map<string, ReturnType<typeof setTimeout>>();
  private sub: { unsubscribe(): void } | null = null;
  private lastLookupKey = '';

  ngOnInit(): void {
    this.sub = this.form.valueChanges.subscribe(() => this.onChange());
    this.form.controls.airline.valueChanges.subscribe(() => this.scheduleLookup());
    this.form.controls.flight.valueChanges.subscribe(() => this.scheduleLookup());
    void this.init();
  }

  ngOnDestroy(): void {
    this.sub?.unsubscribe();
    if (this.autosaveTimer) clearTimeout(this.autosaveTimer);
    if (this.lookupTimer) clearTimeout(this.lookupTimer);
  }

  private async init(): Promise<void> {
    const q = this.route.snapshot.queryParamMap;
    const mode = (q.get('mode') ?? '') as string;
    const actaId = q.get('acta_id');
    const passengerId = q.get('passenger_id');
    this.loading.set(true);
    try {
      if ((mode === 'edit' || mode === 'view' || mode === 'correct') && actaId) {
        await this.loadExisting(actaId, mode);
      } else if (passengerId) {
        await this.loadPrefill(passengerId);
      } else {
        this.startBlank(true);
      }
      this.restoreRecoveryIfNewer();
    } catch (err) {
      this.banner.set({ tone: 'error', text: `No se pudo abrir el acta guardada: ${apiMessage(err)}` });
      this.startBlank(true);
    } finally {
      this.loading.set(false);
    }
  }

  private startBlank(blank: boolean): void {
    this.blank.set(blank);
    this.mode.set('new');
    const base = emptyActaForm(todayLima(), nowTimeLima(), { blank });
    this.form.reset(this.toStrings(base));
    if (blank) {
      this.banner.set({ tone: 'info', text: 'Acta manual en blanco. No se completa ningún dato del pasajero y no hay campos obligatorios. Puede emitir con la información que tenga. Si escribe la aerolínea y el número de vuelo, se completan ETA, ETD, origen, destino y ruta cuando ese vuelo existe en ATSG.' });
    }
  }

  private async loadPrefill(passengerId: string): Promise<void> {
    const res = await firstValueFrom(this.api.get<{ form: Partial<ActaForm>; contactHistory: ContactHistoryRow[]; passengerId: number }>('/api/actas/prefill', { passenger_id: passengerId }));
    this.blank.set(false);
    this.mode.set('linked');
    this.form.reset(this.toStrings({ ...emptyActaForm(todayLima(), nowTimeLima()), ...res.form, status: 'BORRADOR', actaNo: 'PENDIENTE' }));
    this.contactHistory.set(res.contactHistory);
    this.banner.set({ tone: 'ok', text: 'Datos del pasajero y de la reserva precargados desde ATSG. Los campos permanecen editables para su validación.' });
  }

  private async loadExisting(actaId: string, mode: string): Promise<void> {
    const res = await firstValueFrom(this.api.get<ActaDetailResponse>(`/api/actas/${actaId}`));
    const a = res.acta;
    this.acta.set(a);
    this.actaId.set(a.id);
    this.draftId.set(a.draftId || a.actaNumber);
    this.correction.set(res.corrections);
    this.blank.set(a.meta.manualBlank);
    this.form.reset(this.toStrings({ ...emptyActaForm(todayLima(), nowTimeLima()), ...a.form }));
    this.contactHistory.set(a.meta.contactHistory ?? []);
    this.impediments.set(parseImpediments(a.form));
    if (mode === 'view' || (a.status === 'EMITIDA' && mode !== 'correct')) {
      this.mode.set('view');
      this.form.disable({ emitEvent: false });
      this.step.set(10);
    } else {
      this.mode.set(mode === 'correct' ? 'correct' : 'edit');
    }
    if (this.mode() === 'correct' && !res.canCorrect) {
      this.banner.set({ tone: 'error', text: 'Solo el Coordinador SALA API o un administrador puede corregir un acta ya emitida.' });
      this.mode.set('view');
      this.form.disable({ emitEvent: false });
    }
  }

  private toStrings(f: Partial<ActaForm>): Record<ActaFormKey, string> {
    return Object.fromEntries(ACTA_FORM_KEYS.map((k) => [k, String(f[k] ?? '')])) as Record<ActaFormKey, string>;
  }

  // ---------- Campos ----------

  control(key: ActaFormKey): FormControl<string> {
    return this.form.controls[key];
  }

  visible(def: FieldDef): boolean {
    if (!def.showWhen) return true;
    return def.showWhen.in.includes(this.form.controls[def.showWhen.key].value);
  }

  requiredNow(def: FieldDef): boolean {
    if (def.required) return true;
    if (!def.requiredWhen) return false;
    const val = this.form.controls[def.requiredWhen.key].value;
    if ('in' in def.requiredWhen) return def.requiredWhen.in.includes(val);
    return !def.requiredWhen.notIn.includes(val);
  }

  err(key: ActaFormKey): string {
    return this.fieldErrors()[key] ?? '';
  }

  // Autocompletado de personal (acta-manual-v337.js): consulta con retardo de 140 ms.
  onStaffInput(key: ActaFormKey, role: StaffRole): void {
    const t = this.staffTimers.get(key);
    if (t) clearTimeout(t);
    this.staffTimers.set(
      key,
      setTimeout(async () => {
        const q = this.form.controls[key].value.trim();
        try {
          const res = await firstValueFrom(this.api.get<{ items: ActaStaffMember[] }>('/api/actas/personal', { role, q }));
          this.staffOptions.update((m) => ({ ...m, [key]: res.items.slice(0, 12) }));
        } catch {
          this.staffOptions.update((m) => ({ ...m, [key]: [] }));
        }
      }, 140),
    );
  }

  staffFor(key: ActaFormKey): ActaStaffMember[] {
    return this.staffOptions()[key] ?? [];
  }

  // ---------- Impedimentos (artículos 48 y 49) ----------

  addImpediment(): void {
    if (this.impediments().length >= MAX_IMPEDIMENTS) return;
    this.impediments.update((l) => [...l, { code: '', label: '' }]);
  }

  setImpediment(index: number, code: string): void {
    this.impediments.update((l) => l.map((x, i) => (i === index ? { code, label: ART_LABELS[code] ?? code } : x)));
    this.syncImpediments();
  }

  removeImpediment(index: number): void {
    this.impediments.update((l) => (l.length <= 1 ? [{ code: '', label: '' }] : l.filter((_, i) => i !== index)));
    this.syncImpediments();
  }

  isDuplicate(code: string, index: number): boolean {
    return !!code && this.impediments().some((x, i) => i !== index && x.code === code);
  }

  private syncImpediments(): void {
    const ser = serializeImpediments(this.impediments());
    this.form.patchValue(ser, { emitEvent: false });
    this.onChange();
  }

  // ---------- Vuelo (búsqueda en blanco) ----------

  private scheduleLookup(): void {
    if (!this.blank() || this.mode() === 'view') return;
    if (this.lookupTimer) clearTimeout(this.lookupTimer);
    this.lookupTimer = setTimeout(() => void this.lookupFlight(), 400);
  }

  private async lookupFlight(): Promise<void> {
    const airline = this.form.controls.airline.value.trim();
    const flight = this.form.controls.flight.value.trim();
    const key = `${airline}|${flight}`;
    if (key === this.lastLookupKey) return;
    this.lastLookupKey = key;
    if (airline.length < 2 || flight.length < 3) return;
    try {
      const res = await firstValueFrom(this.api.get<FlightLookupResponse>('/api/actas/vuelo', { airline, flight }));
      if (!res.found || !res.flight) {
        this.status.set('No hay un vuelo ATSG con esa aerolínea y ese número. Puede completar ETA, ETD y la ruta a mano.');
        return;
      }
      const f = res.flight;
      const fill = (k: ActaFormKey, v: string) => {
        if (!this.form.controls[k].value) this.form.controls[k].setValue(v, { emitEvent: false });
      };
      fill('etaDate', f.etaDate);
      fill('etdDate', f.etdDate);
      fill('origin', f.origin);
      fill('destination', f.destination);
      fill('routeIata', f.routeIata);
      fill('routeCountry', f.routeCountry);
      fill('area', f.area);
      this.status.set(`Vuelo ATSG ${f.flightCode} · ${f.origin} → ${f.destination}. Puede corregir estos datos.${res.matchCount > 1 ? ` Hay ${res.matchCount} registros con ese número; se usó el más cercano a este momento.` : ''}`);
    } catch {
      this.status.set('No se pudo consultar el vuelo. Puede completar ETA, ETD y la ruta a mano.');
    }
  }

  // ---------- Guardado ----------

  private onChange(): void {
    if (this.loading() || this.mode() === 'view') return;
    this.checkpoint();
    if (this.mode() === 'correct') return;
    if (this.autosaveTimer) clearTimeout(this.autosaveTimer);
    this.autosaveTimer = setTimeout(() => void this.saveDraft(true), AUTOSAVE_MS);
    this.status.set(this.issued() ? 'Emisión pendiente · cambios protegidos en este navegador' : 'Cambios guardados en este navegador · sincronizando…');
  }

  private checkpoint(): void {
    try {
      localStorage.setItem(RECOVERY_KEY, JSON.stringify({ at: new Date().toISOString(), actaId: this.actaId(), form: this.form.getRawValue() }));
    } catch {
      /* sin almacenamiento */
    }
  }

  private restoreRecoveryIfNewer(): void {
    // La restauración automática se ofrece solo en borradores nuevos (no sobre actas guardadas).
    if (this.mode() !== 'new' || this.blank()) return;
    try {
      const raw = localStorage.getItem(RECOVERY_KEY);
      if (!raw) return;
      const rec = JSON.parse(raw) as { form: Record<string, string> };
      if (rec && rec.form && draftHasContent(rec.form as unknown as ActaForm) && confirm('Hay un borrador recuperable guardado en este navegador. ¿Desea restaurarlo?')) {
        this.form.patchValue(rec.form);
      }
    } catch {
      /* registro corrupto: se ignora */
    }
  }

  private payload(status: 'BORRADOR' | 'EMITIDA', correctionReason = ''): ActaSaveRequest {
    const v = this.form.getRawValue() as unknown as ActaForm;
    // Firmas: si no se completaron, toman el operador y el inspector (como la v1).
    const formData: ActaForm = { ...v, status, actaNo: this.actaNumberOrDraft(), recommendation: recommendationFor(v.validacionAdmitido), signApiName: v.signApiName || v.operator, signPcmName: v.signPcmName || v.inspector, inspectorConfirm: v.inspectorConfirm || v.inspector, inspectorModuleConfirm: v.inspectorModuleConfirm || v.inspectorModule };
    return {
      status,
      actaId: this.actaId(),
      draftId: this.draftId(),
      passengerId: null,
      manualBlank: this.blank(),
      correctionReason,
      formData,
    };
  }

  private actaNumberOrDraft(): string {
    return this.acta()?.actaNumber ?? this.draftId();
  }

  async saveDraft(auto = false): Promise<void> {
    if (!auto && !this.blank() && !draftHasContent(this.form.getRawValue() as unknown as ActaForm)) {
      this.banner.set({ tone: 'warn', text: 'Para guardar el borrador complete al menos un campo. Podrá seguir editándolo después.' });
      return;
    }
    if (this.busy()) return;
    this.busy.set(true);
    try {
      const res = await firstValueFrom(this.api.post<ActaSaveResponse>('/api/actas/guardar', this.payload('BORRADOR')));
      this.acta.set(res.acta);
      this.actaId.set(res.acta.id);
      this.status.set(auto ? 'Borrador guardado automáticamente en el servidor' : `Borrador guardado en el servidor: ${res.acta.draftId}. Guardar otra vez actualizará este mismo registro.`);
      if (!auto) this.toast.ok(res.message);
      this.router.navigate([], { relativeTo: this.route, queryParams: { mode: 'edit', acta_id: res.acta.id }, replaceUrl: true });
      this.mode.set('edit');
    } catch (err) {
      this.status.set(typeof navigator !== 'undefined' && navigator.onLine === false ? 'Sin conexión · copia local protegida' : 'No se pudo sincronizar · copia local protegida');
      this.banner.set({ tone: 'error', text: `El acta se guardó localmente, pero no se pudo persistir en la base de datos del servidor: ${apiMessage(err)}` });
    } finally {
      this.busy.set(false);
    }
  }

  /** Valida como la v1 antes de emitir (validateAll) y muestra el resumen. */
  private validateForIssue(): boolean {
    const v = this.form.getRawValue() as unknown as ActaForm;
    const result = validateActaForIssue(v, this.blank());
    this.showFieldErrors(Object.fromEntries(Object.entries(result.fieldErrors).map(([key, message]) => [key, [message]])));
    this.issues.set(result.ok ? [] : [result.summary]);
    return result.ok;
  }

  private stepOf(key: ActaFormKey): number {
    const idx = this.steps.findIndex((s) => s.fields.some((f) => f.key === key));
    return idx < 0 ? 0 : idx;
  }

  async issue(): Promise<void> {
    if (this.mode() === 'correct') return this.askReason.set(true);
    if (!this.blank() && !this.validateForIssue()) {
      this.banner.set(null);
      return;
    }
    this.busy.set(true);
    this.banner.set(null);
    try {
      const res = await firstValueFrom(this.api.post<ActaSaveResponse>('/api/actas/guardar', this.payload('EMITIDA')));
      this.acta.set(res.acta);
      this.actaId.set(res.acta.id);
      this.form.controls.actaNo.setValue(res.acta.actaNumber, { emitEvent: false });
      this.form.controls.status.setValue('EMITIDA', { emitEvent: false });
      this.mode.set('view');
      this.form.disable({ emitEvent: false });
      this.step.set(9);
      this.toast.ok(res.message);
      this.banner.set({ tone: 'ok', text: `Acta emitida correctamente: ${res.acta.actaNumber}. Ya puede cargar el acta firmada (PDF) y las evidencias desde el histórico o desde el botón Anexos.` });
      localStorage.removeItem(RECOVERY_KEY);
    } catch (err) {
      const fe = apiFieldErrors(err);
      this.banner.set({ tone: 'error', text: `No se pudo emitir: ${apiMessage(err)}` });
      if (Object.keys(fe).length) this.showFieldErrors(fe);
    } finally {
      this.busy.set(false);
    }
  }

  confirmCorrection(reasonRaw: string): void {
    const { reason, error } = cleanCorrectionReason(reasonRaw);
    if (error) {
      this.banner.set({ tone: 'error', text: error });
      return;
    }
    void this.sendCorrection(reason);
  }

  private async sendCorrection(reason: string): Promise<void> {
    this.busy.set(true);
    try {
      const res = await firstValueFrom(this.api.post<ActaSaveResponse>('/api/actas/guardar', this.payload('EMITIDA', reason)));
      this.acta.set(res.acta);
      this.askReason.set(false);
      this.toast.ok(res.message);
      this.banner.set({ tone: 'ok', text: `Corrección registrada en el acta ${res.acta.actaNumber}. El sustento y los campos modificados quedaron asociados a su usuario.` });
      const det = await firstValueFrom(this.api.get<ActaDetailResponse>(`/api/actas/${res.acta.id}`));
      this.correction.set(det.corrections);
    } catch (err) {
      this.banner.set({ tone: 'error', text: `No se registró la corrección: ${apiMessage(err)}` });
    } finally {
      this.busy.set(false);
    }
  }

  // ---------- Navegación y documentos ----------

  clearFieldError(key: ActaFormKey): void {
    if (!this.err(key)) return;
    this.fieldErrors.update((errors) => {
      const next = { ...errors };
      delete next[key];
      return next;
    });
  }

  private showFieldErrors(errors: Record<string, string[]>): void {
    this.fieldErrors.set(Object.fromEntries(Object.entries(errors).map(([key, messages]) => [key, messages[0]])));
    const first = Object.keys(errors)[0] as ActaFormKey | undefined;
    if (first) {
      this.step.set(this.stepOf(first));
      this.focusStep(first);
    }
  }

  private focusStep(field?: ActaFormKey): void {
    afterNextRender(() => {
      const host = this.host.nativeElement;
      host.querySelector('.step.active')?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
      const control = field ? host.querySelector<HTMLElement>('[data-acta-field="' + CSS.escape(field) + '"]') : null;
      (control ?? host.querySelector<HTMLElement>('.step-head h2'))?.focus();
    }, { injector: this.injector });
  }

  go(i: number): void {
    this.step.set(Math.max(0, Math.min(this.steps.length - 1, i)));
    this.focusStep();
  }

  next(): void {
    this.go(this.step() + 1);
  }

  prev(): void {
    this.go(this.step() - 1);
  }

  /** Documento oficial en formato de impresión (nueva pestaña). */
  printActa(): void {
    const id = this.actaId();
    if (!id) {
      this.banner.set({ tone: 'warn', text: 'Guarde o emita el acta primero para visualizar el documento oficial de impresión.' });
      return;
    }
    window.open(`/actas/imprimir/${id}`, '_blank');
  }

  async downloadWord(): Promise<void> {
    const a = this.acta();
    if (!a) {
      this.banner.set({ tone: 'warn', text: 'Primero debe emitir o abrir un acta guardada para descargar el Word.' });
      return;
    }
    try {
      await exportActaWord(a);
    } catch (err) {
      this.banner.set({ tone: 'error', text: apiMessage(err, 'No se pudo generar el Word.') });
    }
  }

  /** Vista previa en pantalla (paso 11). */
  preview() {
    const v = this.form.getRawValue() as unknown as ActaForm;
    return buildActaDocument(v, { blank: this.blank(), actaNo: this.acta()?.actaNumber ?? 'PENDIENTE' });
  }

  openTools(mode: 'anexos'): void {
    const a = this.acta();
    if (!a) {
      this.banner.set({ tone: 'warn', text: 'Primero debe emitir el acta con su código oficial. Luego podrá cargar el acta firmada y las evidencias.' });
      return;
    }
    this.dialog.open(ActaToolsDialogComponent, { data: { acta: a, mode }, width: '640px', maxWidth: '96vw' });
  }

}
