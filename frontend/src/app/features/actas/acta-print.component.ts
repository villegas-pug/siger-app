// Vista de impresión oficial del acta (templates/actas/acta_print.html): formato A4 reducido, imprimible o guardable como PDF desde el navegador.
import { ChangeDetectionStrategy, Component, inject, input, OnInit, signal, computed } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { firstValueFrom } from 'rxjs';
import { ApiService, apiMessage } from '../../core/api/api.service';
import { ActaView } from '../../domain/models/actas.model';
import { buildActaDocument } from '../../domain/rules/acta-document.rules';
import { fmtDate } from '../../shared/utils/dates';
import { exportActaSimplePdf } from './acta-documents';

@Component({
  selector: 'app-acta-print',
  imports: [MatButtonModule],
  template: `
    <div class="toolbar no-print">
      <strong>Formato oficial · {{ acta()?.actaNumber || 'BORRADOR' }}</strong>
      <span class="spacer"></span>
      <button mat-stroked-button type="button" (click)="window.close()">Volver al histórico</button>
      <button mat-stroked-button type="button" (click)="simplePdf()" [disabled]="!acta()">PDF simple</button>
      <button mat-flat-button color="primary" type="button" (click)="print()">Imprimir / Guardar PDF</button>
    </div>

    @if (error()) {
      <p class="err no-print">{{ error() }}</p>
    } @else if (doc(); as d) {
      <article class="sheet">
        <img class="logo" src="brand/migraciones-logo.png" alt="Superintendencia Nacional de Migraciones" />
        <h1>ACTA DE RESULTADO DE PERFILAMIENTO N° {{ d.actaNo }}</h1>
        <p class="justify">{{ d.intro }}</p>

        @for (s of d.sections; track s.title) {
          <h2>{{ s.title }}</h2>
          <dl>
            @for (l of s.lines; track l.label) {
              <div class="row"><dt>{{ l.label }}</dt><dd>{{ l.value }}</dd></div>
            }
          </dl>
        }

        <h2>3. INFORMACIÓN ADICIONAL</h2>
        <dl>
          @for (f of d.findings; track f.label) {
            <div class="row"><dt>{{ f.label }}</dt><dd>{{ f.value }}</dd></div>
          }
        </dl>

        <h2>4. CONCLUSIÓN</h2>
        <p class="justify">concluyen que <strong>{{ d.conclusion }}</strong> — en virtud de la información obtenida— se determina:</p>
        <p><strong>Persona de Riesgo [{{ acta()?.finalResult === 'PERSONA DE RIESGO' ? 'X' : ' ' }}] · Persona Sin Riesgo [{{ acta()?.finalResult === 'PERSONA SIN RIESGO' ? 'X' : ' ' }}]</strong></p>

        <h2>5. SUSCRIPCIÓN DEL ACTA DE ENTREVISTA</h2>
        <div class="signers">
          @for (s of d.signers; track s.role) {
            <div class="signer"><span class="line"></span><strong>Nombre y Apellido: {{ s.name }}</strong><span>Cargo: {{ s.role }}</span></div>
          }
        </div>
        <p>Inspector y módulo al que se presentó a realizar su control migratorio: {{ d.signers[1]?.name ?? '—' }} - {{ d.moduleLabel }}</p>
        <p class="right">{{ d.callao }}</p>

        <div class="validation">
          <strong>VALIDACIÓN ADMITIDO</strong>
          <span>[{{ d.admitido === 'ADMITIDO' ? 'X' : ' ' }}] ADMITIDO</span>
          <span>[{{ d.admitido === 'NO ADMITIDO' ? 'X' : ' ' }}] NO ADMITIDO</span>
          @if (d.observations) { <span>Observaciones: {{ d.observations }}</span> }
        </div>

        <footer>
          Superintendencia Nacional de Migraciones · Av. España N° 734 Breña, Lima - Perú · T (511) 200 - 1000 · Informes@migraciones.gob.pe · www.migraciones.gob.pe
          <br />Código de validación: {{ acta()?.validationCode }}
        </footer>
      </article>
    } @else {
      <p class="no-print">Cargando acta…</p>
    }
  `,
  styles: `
    :host { display: block; background: #e5e9f0; min-height: 100vh; padding: 16px; }
    .toolbar { display: flex; gap: 8px; align-items: center; flex-wrap: wrap; max-width: 210mm; margin: 0 auto 12px; }
    .spacer { flex: 1 1 auto; }
    .err { color: #b91c1c; }
    .sheet { background: #fff; width: 210mm; max-width: 100%; min-height: 297mm; margin: 0 auto; padding: 18mm 17mm; box-shadow: 0 6px 24px rgba(0,0,0,0.12); font-size: 10.5pt; line-height: 1.45; color: #111; }
    .logo { height: 46px; }
    h1 { font-size: 12pt; text-align: center; margin: 10px 0; }
    h2 { font-size: 10.5pt; margin: 14px 0 6px; border-bottom: 1px solid #cbd5e1; padding-bottom: 2px; }
    .justify { text-align: justify; }
    .right { text-align: right; }
    dl { margin: 0; }
    .row { display: grid; grid-template-columns: 52% 1fr; gap: 6px; border-bottom: 1px dotted #e2e8f0; padding: 2px 0; }
    dt { font-weight: 600; }
    dd { margin: 0; overflow-wrap: anywhere; }
    .signers { display: grid; grid-template-columns: 1fr 1fr; gap: 18px; margin-top: 24px; }
    .signer { display: flex; flex-direction: column; gap: 2px; }
    .signer .line { border-bottom: 1px solid #111; height: 40px; margin-bottom: 6px; }
    .validation { border: 1px solid #111; padding: 8px; margin-top: 14px; display: flex; flex-direction: column; gap: 4px; }
    footer { margin-top: 18px; font-size: 8pt; color: #475569; text-align: center; border-top: 1px solid #cbd5e1; padding-top: 6px; }
    @media print {
      :host { background: #fff; padding: 0; }
      .sheet { box-shadow: none; margin: 0; width: auto; padding: 12mm; }
      .no-print { display: none !important; }
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ActaPrintComponent implements OnInit {
  readonly id = input.required<string>();
  private readonly api = inject(ApiService);
  protected readonly acta = signal<ActaView | null>(null);
  protected readonly error = signal('');
  protected readonly doc = computed(() => {
    const a = this.acta();
    return a ? buildActaDocument(a.form, { blank: a.meta.manualBlank, actaNo: a.actaNumber, issuedAt: a.issuedAt }) : null;
  });
  protected readonly window = window;
  protected readonly fmtDate = fmtDate;

  ngOnInit(): void {
    firstValueFrom(this.api.get<{ acta: ActaView }>(`/api/actas/${this.id()}`))
      .then((r) => this.acta.set(r.acta))
      .catch((err) => this.error.set(apiMessage(err, 'No se pudo abrir el acta.')));
  }

  async simplePdf(): Promise<void> {
    const a = this.acta();
    if (a) await exportActaSimplePdf(a);
  }

  print(): void {
    window.print();
  }
}
