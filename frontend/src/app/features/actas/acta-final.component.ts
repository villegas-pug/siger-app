// Acta Final (templates/actas/acta_final.html): PDF unificado (acta firmada + evidencias) visible en la página y exportación a Excel.
// Solo disponible con el expediente completo: EMITIDA + acta firmada + al menos una evidencia.
import { ChangeDetectionStrategy, Component, DestroyRef, OnInit, inject, input, signal } from '@angular/core';
import { DomSanitizer, SafeResourceUrl } from '@angular/platform-browser';
import { RouterLink } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { firstValueFrom } from 'rxjs';
import { ApiService, apiMessage } from '../../core/api/api.service';
import { ToastService } from '../../core/ui/toast.service';
import { ActaDetailResponse, ActaView, AttachmentListResponse } from '../../domain/models/actas.model';
import { actaFinalReadiness } from '../../domain/rules/acta.rules';
import { FinalAttachment, buildActaFinalPdf, downloadActaFinalExcel } from './acta-final-documents';

@Component({
  selector: 'app-acta-final',
  imports: [RouterLink, MatButtonModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="page">
      <header class="page-head">
        <div>
          <h1>Acta Final unificada (PDF)</h1>
          <p class="lead">{{ acta()?.actaNumber }} · {{ acta()?.passengerName }} · {{ acta()?.workflowLabel }}</p>
        </div>
        <div class="actions">
          <a mat-stroked-button routerLink="/actas">Volver al histórico</a>
          <button mat-stroked-button type="button" (click)="excel()" [disabled]="!ready() || busy()">Exportar Excel</button>
          <button mat-flat-button color="primary" type="button" (click)="build()" [disabled]="!ready() || busy()">Generar / Ver PDF unificado</button>
          @if (pdfUrl(); as href) { <a mat-flat-button color="primary" [href]="href" [download]="fileName()">Descargar PDF</a> }
        </div>
      </header>

      <div class="panel">
        @if (loading()) {
          <div class="skeleton" style="height: 120px"></div>
        } @else if (error()) {
          <div class="notice error" role="alert">{{ error() }} <button mat-button type="button" (click)="load()">Reintentar</button></div>
        } @else if (notReady()) {
          <div class="notice warn" role="status">{{ notReady() }}</div>
        } @else {
          <p class="status" [class.ok]="done()" role="status">{{ status() }}</p>
          <p class="muted small">El PDF final une: <b>1)</b> acta firmada con sello de recepción + <b>2)</b> evidencias, fotos y anexos, en un solo documento.</p>
        }
      </div>

      @if (viewerUrl(); as src) {
        <iframe class="viewer" title="Acta Final PDF" [src]="src"></iframe>
      }
    </section>
  `,
  styles: [
    `
      .actions { display: flex; gap: 8px; flex-wrap: wrap; align-items: center; }
      .status { margin: 0 0 6px; font-weight: 600; }
      .status.ok { color: #15803d; }
      .viewer { width: 100%; height: 78vh; border: 1px solid var(--border); border-radius: 10px; background: #fff; margin-top: 12px; }
    `,
  ],
})
export class ActaFinalComponent implements OnInit {
  private readonly api = inject(ApiService);
  private readonly toast = inject(ToastService);
  private readonly sanitizer = inject(DomSanitizer);

  readonly id = input.required<string>();
  protected readonly acta = signal<ActaView | null>(null);
  protected readonly loading = signal(true);
  protected readonly error = signal('');
  protected readonly notReady = signal('');
  protected readonly busy = signal(false);
  protected readonly done = signal(false);
  protected readonly status = signal('Preparando expediente…');
  protected readonly pdfUrl = signal<string | null>(null);
  protected readonly viewerUrl = signal<SafeResourceUrl | null>(null);
  private files: FinalAttachment[] | null = null;

  constructor() {
    inject(DestroyRef).onDestroy(() => this.revoke());
  }

  protected ready(): boolean {
    return !!this.acta() && !this.notReady() && !this.error();
  }

  protected fileName(): string {
    return `Acta-Final-${(this.acta()?.actaNumber ?? 'acta').replace(/[\\/]/g, '-')}.pdf`;
  }

  ngOnInit(): void {
    void this.load();
  }

  async load(): Promise<void> {
    this.loading.set(true);
    this.error.set('');
    this.notReady.set('');
    try {
      const [detail, list] = await Promise.all([
        firstValueFrom(this.api.get<ActaDetailResponse>(`/api/actas/${this.id()}`)),
        firstValueFrom(this.api.get<AttachmentListResponse>(`/api/actas/${this.id()}/anexos`)),
      ]);
      this.acta.set(detail.acta);
      const reason = actaFinalReadiness(list.status, list.hasSignedPdf, list.evidenceCount);
      if (reason) {
        this.notReady.set(reason);
        return;
      }
      this.files = await Promise.all(
        list.attachments.map(async (meta) => ({ meta, blob: await firstValueFrom(this.api.blob(`/api/actas/anexos/${meta.id}`)) })),
      );
      this.loading.set(false);
      await this.build();
    } catch (err) {
      this.error.set(apiMessage(err, 'No se pudo preparar el expediente del Acta Final.'));
    } finally {
      this.loading.set(false);
    }
  }

  async build(): Promise<void> {
    const acta = this.acta();
    if (!acta || !this.files) return;
    this.busy.set(true);
    this.done.set(false);
    this.status.set('Generando Acta Final unificada…');
    try {
      const bytes = await buildActaFinalPdf(acta, this.files);
      this.revoke();
      const url = URL.createObjectURL(new Blob([bytes as BlobPart], { type: 'application/pdf' }));
      this.pdfUrl.set(url);
      this.viewerUrl.set(this.sanitizer.bypassSecurityTrustResourceUrl(url));
      this.done.set(true);
      this.status.set(`Acta Final lista: firmada + ${this.files.filter((f) => f.meta.kind === 'evidence').length} evidencia(s) en un solo PDF.`);
    } catch (err) {
      this.status.set(apiMessage(err, 'No se pudo generar el PDF unificado.'));
      this.toast.error(this.status());
    } finally {
      this.busy.set(false);
    }
  }

  async excel(): Promise<void> {
    const acta = this.acta();
    if (!acta || !this.files) return;
    this.busy.set(true);
    try {
      await downloadActaFinalExcel(acta, this.files);
    } catch (err) {
      this.toast.error(apiMessage(err, 'No se pudo generar el Excel del Acta Final.'));
    } finally {
      this.busy.set(false);
    }
  }

  private revoke(): void {
    const url = this.pdfUrl();
    if (url) URL.revokeObjectURL(url);
    this.pdfUrl.set(null);
    this.viewerUrl.set(null);
  }
}
