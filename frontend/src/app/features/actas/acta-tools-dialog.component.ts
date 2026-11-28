// Herramientas de un acta desde el histórico (diálogo): anexos y evidencias, correlativo oficial y eliminación con clave.
import { ChangeDetectionStrategy, Component, inject, signal, OnInit } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { ApiService, apiMessage } from '../../core/api/api.service';
import { ToastService } from '../../core/ui/toast.service';
import { ActaAttachment, ActaView, AttachmentListResponse, CorrelativoCheck } from '../../domain/models/actas.model';
import { actaFinalReadiness, cleanCorrectionReason } from '../../domain/rules/acta.rules';

export interface ActaToolsData {
  acta: ActaView;
  mode: 'anexos' | 'correlativo' | 'eliminar';
}

@Component({
  selector: 'app-acta-tools-dialog',
  imports: [ReactiveFormsModule, RouterLink, MatDialogModule, MatButtonModule, MatFormFieldModule, MatInputModule],
  template: `
    <h2 mat-dialog-title>
      @switch (data.mode) {
        @case ('anexos') { Evidencias y anexos del acta }
        @case ('correlativo') { Corregir correlativo }
        @default { {{ data.acta.status === 'BORRADOR' ? 'Eliminar borrador' : 'Confirmar eliminación' }} }
      }
    </h2>
    <mat-dialog-content>
      <p class="muted small">{{ data.acta.actaNumber }} · {{ data.acta.passengerName }} · {{ data.acta.status }} · {{ data.acta.expedienteLabel }}</p>

      @if (error()) { <div class="notice error" role="alert">{{ error() }}</div> }

      @switch (data.mode) {
        @case ('anexos') {
          <section class="block">
            <h3>Acta firmada (PDF)</h3>
            <p class="muted small">Adjunte el acta escaneada firmada. Solo PDF · máximo 15 MB · una sola carga.</p>
            @if (!signed()) {
              <input type="file" accept="application/pdf" (change)="upload('signed', $event)" [disabled]="busy()" aria-label="Cargar acta firmada (PDF)" />
            } @else {
              <p class="small">Acta firmada cargada.</p>
            }
          </section>
          <section class="block">
            <h3>Evidencias / anexos</h3>
            <p class="muted small">Fotografías, capturas o PDF de sustento. Formatos: JPG, PNG, WEBP, PDF · máximo 15 MB c/u.</p>
            <input type="file" multiple accept="image/jpeg,image/png,image/webp,application/pdf" (change)="upload('evidence', $event)" [disabled]="busy() || data.acta.status !== 'EMITIDA'" aria-label="Cargar evidencias" />
          </section>
          <section class="block">
            <h3>Listado</h3>
            @if (!attachments().length) {
              <p class="muted small">Aún no se cargó ningún anexo.</p>
            }
            <ul class="att">
              @for (a of attachments(); track a.id) {
                <li>
                  <span><strong>{{ a.kindLabel }}</strong> · {{ a.name }} · {{ kb(a) }} KB</span>
                  <span class="row">
                    <button mat-button type="button" (click)="view(a)">Ver</button>
                    @if (data.acta.status === 'EMITIDA') { <button mat-button type="button" class="danger" (click)="remove(a)">Quitar</button> }
                  </span>
                </li>
              }
            </ul>
          </section>
          <section class="block">
            <h3>Acta Final</h3>
            @if (finalReady(); as reason) {
              <p class="small muted">Estado 2 (Emitida) · Pendiente: {{ reason }}</p>
            } @else {
              <p class="small">Expediente completo: el Acta Final (PDF y Excel) está disponible.</p>
              <a mat-flat-button color="primary" [routerLink]="['/actas/final', data.acta.id]" (click)="ref.close(changed)">Abrir Acta Final</a>
            }
          </section>
        }
        @case ('correlativo') {
          <form [formGroup]="correlForm" (ngSubmit)="saveCorrelativo()" novalidate class="stack">
            <mat-form-field appearance="outline"><mat-label>Nuevo correlativo</mat-label><input matInput formControlName="numero" placeholder="Ej. 3239" (blur)="checkCorrelativo()" /></mat-form-field>
            @if (check(); as c) { <p class="small" [class.err]="!c.ok || c.available === false">{{ c.message }}</p> }
            <mat-form-field appearance="outline"><mat-label>Sustento obligatorio</mat-label><textarea matInput rows="3" formControlName="reason" placeholder="Por qué cambia el correlativo (mínimo 20 caracteres)"></textarea></mat-form-field>
          </form>
        }
        @default {
          <p class="small">Para eliminar {{ data.acta.actaNumber }} ({{ data.acta.passengerName }}) escriba de nuevo su clave de acceso.</p>
          <form [formGroup]="deleteForm" (ngSubmit)="confirmDelete()" novalidate>
            <mat-form-field appearance="outline"><mat-label>Clave de acceso</mat-label><input matInput type="password" formControlName="password" autocomplete="current-password" /></mat-form-field>
          </form>
        }
      }
    </mat-dialog-content>
    <mat-dialog-actions align="end">
      <button mat-stroked-button type="button" (click)="ref.close(changed)">Cerrar</button>
      @if (data.mode === 'correlativo') {
        <button mat-flat-button color="primary" type="button" (click)="saveCorrelativo()" [disabled]="busy()">Guardar</button>
      }
      @if (data.mode === 'eliminar') {
        <button mat-flat-button type="button" class="danger-solid" (click)="confirmDelete()" [disabled]="busy()">Eliminar acta</button>
      }
    </mat-dialog-actions>
  `,
  styles: `
    .block { border-top: 1px solid #e2e8f0; padding: 10px 0; }
    h3 { margin: 0 0 4px; font-size: 0.95rem; }
    .att { list-style: none; padding: 0; margin: 0; display: flex; flex-direction: column; gap: 6px; }
    .att li { display: flex; justify-content: space-between; gap: 8px; flex-wrap: wrap; align-items: center; }
    .row { display: flex; gap: 4px; }
    .stack { display: flex; flex-direction: column; }
    mat-form-field { width: 100%; }
    .danger { color: #b91c1c; }
    .danger-solid { background: #b91c1c; color: #fff; }
    .err { color: #b91c1c; }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ActaToolsDialogComponent implements OnInit {
  protected readonly data = inject<ActaToolsData>(MAT_DIALOG_DATA);
  protected readonly ref = inject<MatDialogRef<ActaToolsDialogComponent, boolean>>(MatDialogRef);
  private readonly api = inject(ApiService);
  private readonly toast = inject(ToastService);

  protected readonly attachments = signal<ActaAttachment[]>([]);
  protected readonly signed = signal(false);
  protected readonly busy = signal(false);
  protected readonly error = signal('');
  protected readonly check = signal<CorrelativoCheck | null>(null);
  protected readonly finalReady = signal<string | null>(null);
  protected changed = false;

  protected readonly correlForm = new FormGroup({
    numero: new FormControl('', { nonNullable: true, validators: [Validators.required] }),
    reason: new FormControl('', { nonNullable: true }),
  });
  protected readonly deleteForm = new FormGroup({ password: new FormControl('', { nonNullable: true, validators: [Validators.required] }) });

  ngOnInit(): void {
    if (this.data.mode === 'anexos') void this.loadAttachments();
  }

  private async loadAttachments(): Promise<void> {
    try {
      const r = await firstValueFrom(this.api.get<AttachmentListResponse>(`/api/actas/${this.data.acta.id}/anexos`));
      this.attachments.set(r.attachments);
      this.signed.set(r.hasSignedPdf);
      this.finalReady.set(actaFinalReadiness(r.status, r.hasSignedPdf, r.evidenceCount));
    } catch (err) {
      this.error.set(apiMessage(err, 'No se pudo cargar el expediente.'));
    }
  }

  async upload(kind: 'signed' | 'evidence', event: Event): Promise<void> {
    const input = event.target as HTMLInputElement;
    const files = [...(input.files ?? [])];
    this.error.set('');
    for (const file of files) {
      const form = new FormData();
      form.append('kind', kind);
      form.append('file', file);
      this.busy.set(true);
      try {
        await firstValueFrom(this.api.upload(`/api/actas/${this.data.acta.id}/anexos`, form));
        this.changed = true;
      } catch (err) {
        this.error.set(apiMessage(err, 'No se pudo cargar el archivo.'));
        break;
      } finally {
        this.busy.set(false);
      }
    }
    input.value = '';
    await this.loadAttachments();
  }

  async view(a: ActaAttachment): Promise<void> {
    try {
      const blob = await firstValueFrom(this.api.blob(`/api/actas/anexos/${a.id}`));
      window.open(URL.createObjectURL(blob), '_blank');
    } catch (err) {
      this.error.set(apiMessage(err, 'No se pudo abrir el anexo.'));
    }
  }

  async remove(a: ActaAttachment): Promise<void> {
    if (!confirm('¿Eliminar este anexo?')) return;
    try {
      await firstValueFrom(this.api.delete(`/api/actas/${this.data.acta.id}/anexos/${a.id}`));
      this.changed = true;
      await this.loadAttachments();
    } catch (err) {
      this.error.set(apiMessage(err));
    }
  }

  async checkCorrelativo(): Promise<void> {
    const numero = this.correlForm.controls.numero.value.trim();
    if (!numero) return;
    try {
      this.check.set(await firstValueFrom(this.api.get<CorrelativoCheck>(`/api/actas/${this.data.acta.id}/correlativo`, { numero })));
    } catch (err) {
      this.check.set({ ok: false, message: apiMessage(err) });
    }
  }

  async saveCorrelativo(): Promise<void> {
    const { numero, reason } = this.correlForm.getRawValue();
    const clean = cleanCorrectionReason(reason);
    if (clean.error) {
      this.error.set('El sustento es obligatorio (mínimo 20 caracteres).');
      return;
    }
    this.busy.set(true);
    try {
      const res = await firstValueFrom(this.api.post<{ message: string }>(`/api/actas/${this.data.acta.id}/correlativo`, { numero, reason }));
      this.toast.ok(res.message);
      this.changed = true;
      this.ref.close(true);
    } catch (err) {
      this.error.set(apiMessage(err));
    } finally {
      this.busy.set(false);
    }
  }

  async confirmDelete(): Promise<void> {
    if (this.deleteForm.invalid) {
      this.error.set('Ingrese su clave de acceso para confirmar la eliminación.');
      return;
    }
    this.busy.set(true);
    try {
      const res = await firstValueFrom(this.api.post<{ message: string }>(`/api/actas/${this.data.acta.id}/eliminar`, { password: this.deleteForm.controls.password.value }));
      this.toast.warn(res.message);
      this.ref.close(true);
    } catch (err) {
      this.error.set(apiMessage(err));
    } finally {
      this.busy.set(false);
    }
  }

  protected kb(a: ActaAttachment): number {
    return Math.round(a.size / 1024);
  }
}
