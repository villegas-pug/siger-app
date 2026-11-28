// Formulario de Red Atenas en cinco pasos (templates/atenas/form.html). Mismos campos y reglas que la v1.
import { ChangeDetectionStrategy, Component, computed, inject, input, signal, OnInit } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { firstValueFrom } from 'rxjs';
import { ApiService, apiFieldErrors, apiMessage, applyFieldErrors, clearFieldErrors } from '../../core/api/api.service';
import { ToastService } from '../../core/ui/toast.service';
import { SessionService } from '../../core/auth/session.service';
import { AtenasRegistro } from '../../domain/models/operaciones.model';
import { ATENAS_DEFAULTS } from '../../domain/rules/registros.rules';

const STEPS = ['Atención', 'Requiriente', 'Documento', 'Titular', 'Resultado'] as const;

/** Campos del formulario agrupados por paso (orden de la v1). */
const FIELDS_BY_STEP: string[][] = [
  ['fecha', 'hora_inicio_atencion', 'hora_fin_atencion', 'servidor_a_cargo', 'estado'],
  ['autoridad_requiriente', 'medio', 'pais', 'provincia', 'localidad', 'telefono', 'requiriente_primer_apellido', 'requiriente_segundo_apellido', 'requiriente_nombres', 'carne_profesional'],
  ['conoce_documento', 'pais_emite_documento', 'tipo_documento', 'numero_identidad', 'numero_soporte', 'nacionalidad', 'anio_expedicion'],
  ['sexo', 'nombres', 'primer_apellido', 'segundo_apellido', 'fecha_nacimiento'],
  ['comentarios', 'ruta', 'consulta_red_atenas', 'pais_red_atenas', 'resultado', 'detenido', 'interceptado', 'informe_tecnico', 'numero_ni_informe', 'acciones_resultado', 'observaciones'],
];

const REQUIRED = ['fecha', 'servidor_a_cargo', 'tipo_documento', 'numero_identidad', 'nombres', 'primer_apellido'];

@Component({
  selector: 'app-atenas-form',
  imports: [ReactiveFormsModule, RouterLink, MatButtonModule, MatFormFieldModule, MatInputModule, MatSelectModule],
  template: `
    <div class="page">
      <header class="page-head">
        <div>
          <h1>{{ editing() ? 'Editar ' + (codigo() ?? '') : 'Nueva atención · Red Atenas' }}</h1>
          <p class="lead">Registro de verificación documental Red Atenas. Misma estructura del Excel operativo, organizada por secciones.</p>
        </div>
        <a mat-stroked-button routerLink="/atenas">Volver al listado</a>
      </header>

      @if (banner()) {
        <div class="notice error" role="alert">{{ banner() }}</div>
      }

      <form class="panel" [formGroup]="form" (ngSubmit)="save()" novalidate>
        <nav class="steps" aria-label="Pasos del registro">
          @for (s of steps; track s; let i = $index) {
            <button type="button" class="step" [class.active]="step() === i" [attr.aria-current]="step() === i ? 'step' : null" [class.has-error]="stepHasError(i)" (click)="step.set(i)">
              <span class="n">{{ i + 1 }}</span>{{ s }}
            </button>
          }
        </nav>

        <div class="form-grid">
          @switch (step()) {
            @case (0) {
              <mat-form-field appearance="outline"><mat-label>Fecha</mat-label><input matInput type="date" formControlName="fecha" /><mat-error>{{ err('fecha') }}</mat-error></mat-form-field>
              <mat-form-field appearance="outline"><mat-label>Hora de inicio de atención</mat-label><input matInput type="time" formControlName="hora_inicio_atencion" /></mat-form-field>
              <mat-form-field appearance="outline"><mat-label>Hora de fin de atención</mat-label><input matInput type="time" formControlName="hora_fin_atencion" /></mat-form-field>
              <mat-form-field appearance="outline"><mat-label>Servidor a cargo</mat-label><input matInput formControlName="servidor_a_cargo" /><mat-error>{{ err('servidor_a_cargo') }}</mat-error></mat-form-field>
              <mat-form-field appearance="outline"><mat-label>Estado del registro</mat-label>
                <mat-select formControlName="estado"><mat-option value="BORRADOR">Borrador</mat-option><mat-option value="REGISTRADO">Registrado</mat-option><mat-option value="ANULADO">Anulado</mat-option></mat-select>
              </mat-form-field>
            }
            @case (1) {
              <mat-form-field appearance="outline"><mat-label>Autoridad requiriente</mat-label><input matInput formControlName="autoridad_requiriente" /></mat-form-field>
              <mat-form-field appearance="outline"><mat-label>Medio</mat-label>
                <mat-select formControlName="medio">
                  @for (m of medios; track m.v) { <mat-option [value]="m.v">{{ m.l }}</mat-option> }
                </mat-select>
              </mat-form-field>
              <mat-form-field appearance="outline"><mat-label>País</mat-label><input matInput formControlName="pais" /></mat-form-field>
              <mat-form-field appearance="outline"><mat-label>Provincia</mat-label><input matInput formControlName="provincia" /></mat-form-field>
              <mat-form-field appearance="outline"><mat-label>Localidad</mat-label><input matInput formControlName="localidad" /></mat-form-field>
              <mat-form-field appearance="outline"><mat-label>Teléfono</mat-label><input matInput formControlName="telefono" placeholder="937730734" /></mat-form-field>
              <mat-form-field appearance="outline"><mat-label>Primer apellido</mat-label><input matInput formControlName="requiriente_primer_apellido" /></mat-form-field>
              <mat-form-field appearance="outline"><mat-label>Segundo apellido</mat-label><input matInput formControlName="requiriente_segundo_apellido" /></mat-form-field>
              <mat-form-field appearance="outline"><mat-label>Nombres</mat-label><input matInput formControlName="requiriente_nombres" /></mat-form-field>
              <mat-form-field appearance="outline"><mat-label>Carné profesional (CP)</mat-label><input matInput formControlName="carne_profesional" /></mat-form-field>
            }
            @case (2) {
              <mat-form-field appearance="outline"><mat-label>¿Conoce el documento?</mat-label>
                <mat-select formControlName="conoce_documento"><mat-option value="">—</mat-option><mat-option value="SI">Sí</mat-option><mat-option value="NO">No</mat-option></mat-select>
              </mat-form-field>
              <mat-form-field appearance="outline"><mat-label>País que emite el documento</mat-label><input matInput formControlName="pais_emite_documento" /></mat-form-field>
              <mat-form-field appearance="outline"><mat-label>Tipo de documento</mat-label>
                <mat-select formControlName="tipo_documento">
                  <mat-option value="">Seleccione</mat-option>
                  @for (t of tiposDoc; track t) { <mat-option [value]="t">{{ t }}</mat-option> }
                </mat-select>
                <mat-error>{{ err('tipo_documento') }}</mat-error>
              </mat-form-field>
              <mat-form-field appearance="outline"><mat-label>N° de identidad</mat-label><input matInput formControlName="numero_identidad" /><mat-error>{{ err('numero_identidad') }}</mat-error></mat-form-field>
              <mat-form-field appearance="outline"><mat-label>N° soporte</mat-label><input matInput formControlName="numero_soporte" /></mat-form-field>
              <mat-form-field appearance="outline"><mat-label>Nacionalidad</mat-label><input matInput formControlName="nacionalidad" /></mat-form-field>
              <mat-form-field appearance="outline"><mat-label>Año expedición</mat-label><input matInput type="number" formControlName="anio_expedicion" /></mat-form-field>
            }
            @case (3) {
              <mat-form-field appearance="outline"><mat-label>Sexo</mat-label>
                <mat-select formControlName="sexo"><mat-option value="">—</mat-option><mat-option value="M">Masculino</mat-option><mat-option value="F">Femenino</mat-option><mat-option value="X">No especificado</mat-option></mat-select>
              </mat-form-field>
              <mat-form-field appearance="outline"><mat-label>Nombres (titular)</mat-label><input matInput formControlName="nombres" /><mat-error>{{ err('nombres') }}</mat-error></mat-form-field>
              <mat-form-field appearance="outline"><mat-label>Primer apellido (titular)</mat-label><input matInput formControlName="primer_apellido" /><mat-error>{{ err('primer_apellido') }}</mat-error></mat-form-field>
              <mat-form-field appearance="outline"><mat-label>Segundo apellido</mat-label><input matInput formControlName="segundo_apellido" /></mat-form-field>
              <mat-form-field appearance="outline"><mat-label>Fecha de nacimiento</mat-label><input matInput type="date" formControlName="fecha_nacimiento" /></mat-form-field>
            }
            @case (4) {
              <mat-form-field appearance="outline" class="full"><mat-label>Comentarios</mat-label><textarea matInput rows="3" formControlName="comentarios" placeholder="Ej. Fondo offset, microtextos, reacción UV…"></textarea></mat-form-field>
              <mat-form-field appearance="outline"><mat-label>Ruta</mat-label><input matInput formControlName="ruta" /></mat-form-field>
              <mat-form-field appearance="outline"><mat-label>Consulta a Red Atenas</mat-label>
                <mat-select formControlName="consulta_red_atenas"><mat-option value="SI">Sí</mat-option><mat-option value="NO">No</mat-option></mat-select>
              </mat-form-field>
              <mat-form-field appearance="outline"><mat-label>País Red Atenas</mat-label><input matInput formControlName="pais_red_atenas" /></mat-form-field>
              <mat-form-field appearance="outline"><mat-label>Resultado</mat-label>
                <mat-select formControlName="resultado">
                  <mat-option value="">—</mat-option><mat-option value="AUTÉNTICO">Auténtico</mat-option><mat-option value="FALSO">Falso</mat-option>
                  <mat-option value="SOSPECHOSO">Sospechoso</mat-option><mat-option value="NO DETERMINADO">No determinado</mat-option><mat-option value="OTRO">Otro</mat-option>
                </mat-select>
              </mat-form-field>
              <mat-form-field appearance="outline"><mat-label>Detenido</mat-label>
                <mat-select formControlName="detenido"><mat-option value="SI">Sí</mat-option><mat-option value="NO">No</mat-option></mat-select>
              </mat-form-field>
              <mat-form-field appearance="outline"><mat-label>Interceptado</mat-label>
                <mat-select formControlName="interceptado"><mat-option value="SI">Sí</mat-option><mat-option value="NO">No</mat-option></mat-select>
              </mat-form-field>
              <mat-form-field appearance="outline"><mat-label>Informe técnico</mat-label>
                <mat-select formControlName="informe_tecnico"><mat-option value="SI">Sí</mat-option><mat-option value="NO">No</mat-option></mat-select>
              </mat-form-field>
              <mat-form-field appearance="outline"><mat-label>N° NI / Informe</mat-label><input matInput formControlName="numero_ni_informe" /></mat-form-field>
              <mat-form-field appearance="outline"><mat-label>Acciones del resultado</mat-label><input matInput formControlName="acciones_resultado" placeholder="Ej. PROSIGUE SU VIAJE" /><mat-error>{{ err('acciones_resultado') }}</mat-error></mat-form-field>
              <mat-form-field appearance="outline" class="full"><mat-label>Observaciones</mat-label><textarea matInput rows="3" formControlName="observaciones" placeholder="Ej. Sala de embarque Air Europa"></textarea></mat-form-field>
            }
          }
        </div>

        <div class="actions">
          <button mat-stroked-button type="button" (click)="cancel()">Cancelar</button>
          <span class="spacer"></span>
          @if (step() > 0) { <button mat-stroked-button type="button" (click)="step.set(step() - 1)">Anterior</button> }
          @if (step() < steps.length - 1) {
            <button mat-flat-button color="primary" type="button" (click)="step.set(step() + 1)">Siguiente</button>
          } @else {
            <button mat-flat-button color="primary" type="submit" [disabled]="busy()">{{ busy() ? 'Guardando…' : 'Guardar registro' }}</button>
          }
        </div>
      </form>
    </div>
  `,
  styleUrl: '../registros.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AtenasFormComponent implements OnInit {
  /** Id de la ruta cuando se edita (withComponentInputBinding). */
  readonly id = input<string>();
  private readonly api = inject(ApiService);
  private readonly router = inject(Router);
  private readonly toast = inject(ToastService);
  private readonly session = inject(SessionService);

  protected readonly steps = STEPS;
  protected readonly step = signal(0);
  protected readonly busy = signal(false);
  protected readonly banner = signal('');
  protected readonly serverErrors = signal<Record<string, string[]>>({});
  protected readonly codigo = signal<string | null>(null);
  protected readonly editing = computed(() => !!this.id());
  protected readonly medios = [{ v: 'IN SITU', l: 'In situ' }, { v: 'REMOTO', l: 'Remoto' }, { v: 'TELEFONICO', l: 'Telefónico' }, { v: 'CORREO', l: 'Correo' }, { v: 'OTRO', l: 'Otro' }];
  protected readonly tiposDoc = ['PASAPORTE', 'VISA', 'CARNET DE RESIDENCIA', 'DNI', 'CE', 'PTP', 'OTRO'];

  protected readonly form = new FormGroup<Record<string, FormControl<string>>>(
    Object.fromEntries(FIELDS_BY_STEP.flat().map((k) => [k, new FormControl('', { nonNullable: true })])) as Record<string, FormControl<string>>,
  );

  ngOnInit(): void {
    const id = this.id();
    if (id) {
      void this.loadExisting(id);
    } else {
      this.form.patchValue(ATENAS_DEFAULTS as Record<string, string>);
      this.form.controls['fecha'].setValue(new Date().toISOString().slice(0, 10));
      // Servidor a cargo por defecto: el usuario de la sesión (como en la v1).
      this.form.controls['servidor_a_cargo'].setValue(this.session.user()?.fullName || this.session.user()?.username || '');
    }
  }

  private async loadExisting(id: string): Promise<void> {
    try {
      const r = await firstValueFrom(this.api.get<AtenasRegistro>(`/api/atenas/${id}`));
      this.codigo.set(r.codigo);
      const values = Object.fromEntries(FIELDS_BY_STEP.flat().map((k) => [k, String((r as unknown as Record<string, unknown>)[k] ?? '')]));
      this.form.patchValue(values);
    } catch {
      this.banner.set('No se encontró el registro solicitado.');
    }
  }

  protected err(key: string): string {
    return this.serverErrors()[key]?.[0] ?? '';
  }

  protected stepHasError(i: number): boolean {
    return FIELDS_BY_STEP[i].some((k) => !!this.serverErrors()[k]);
  }

  async save(): Promise<void> {
    this.banner.set('');
    clearFieldErrors(this.form);
    this.serverErrors.set({});
    const missing = REQUIRED.filter((k) => !this.form.controls[k]?.value?.trim());
    if (missing.length) {
      const e = Object.fromEntries(missing.map((k) => [k, ['Este campo es obligatorio.']]));
      this.serverErrors.set(e);
      applyFieldErrors(this.form, e);
      this.banner.set('Revise los campos marcados. Hay errores en el formulario.');
      this.step.set(FIELDS_BY_STEP.findIndex((g) => g.includes(missing[0])));
      return;
    }
    this.busy.set(true);
    try {
      const payload = this.form.getRawValue();
      const id = this.id();
      const res = id
        ? await firstValueFrom(this.api.put<{ message: string; item: AtenasRegistro }>(`/api/atenas/${id}`, payload))
        : await firstValueFrom(this.api.post<{ message: string; item: AtenasRegistro }>('/api/atenas', payload));
      this.toast.ok(res.message);
      await this.router.navigateByUrl(`/atenas/${res.item.id}`);
    } catch (err) {
      const fe = apiFieldErrors(err);
      this.serverErrors.set(fe);
      applyFieldErrors(this.form, fe);
      this.banner.set(apiMessage(err, 'No se pudo guardar el registro.'));
      const first = Object.keys(fe)[0];
      if (first) this.step.set(FIELDS_BY_STEP.findIndex((g) => g.includes(first)));
    } finally {
      this.busy.set(false);
    }
  }

  cancel(): void {
    void this.router.navigateByUrl('/atenas');
  }
}
