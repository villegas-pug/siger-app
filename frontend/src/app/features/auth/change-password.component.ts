// Cambio de contraseña (core/views.py:105-139, cambiar_password.html). Política y medidor de fortaleza de la v1.
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { ApiService, apiFieldErrors, apiMessage, applyFieldErrors, clearFieldErrors } from '../../core/api/api.service';
import { SessionService } from '../../core/auth/session.service';
import { ToastService } from '../../core/ui/toast.service';
import { passwordStrength } from '../../domain/rules/password.rules';
import { firstValueFrom } from 'rxjs';
import { SessionInfo } from '../../domain/models/access.model';

const POLICY = [
  'Mínimo 10 caracteres.',
  'Debe combinar letras y números.',
  'No puede ser igual a la contraseña actual.',
  'Evite datos personales evidentes (usuario, nombre, CIP).',
  'No use contraseñas comunes ni secuencias simples.',
];

@Component({
  selector: 'app-change-password',
  imports: [ReactiveFormsModule, MatButtonModule, MatFormFieldModule, MatIconModule, MatInputModule],
  templateUrl: './change-password.component.html',
  styleUrl: './change-password.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ChangePasswordComponent {
  private readonly api = inject(ApiService);
  private readonly session = inject(SessionService);
  private readonly router = inject(Router);
  private readonly toast = inject(ToastService);

  protected readonly policy = POLICY;
  protected readonly user = this.session.user;
  protected readonly form = new FormGroup({
    oldPassword: new FormControl('', { nonNullable: true, validators: [Validators.required] }),
    newPassword1: new FormControl('', { nonNullable: true, validators: [Validators.required] }),
    newPassword2: new FormControl('', { nonNullable: true, validators: [Validators.required] }),
  });
  protected readonly show = signal<Record<string, boolean>>({});
  protected readonly busy = signal(false);
  protected readonly serverErrors = signal<Record<string, string[]>>({});
  protected readonly formError = signal('');
  private readonly typed = signal('');
  protected readonly strength = computed(() => passwordStrength(this.typed()));

  constructor() {
    this.form.controls.newPassword1.valueChanges.subscribe((v) => this.typed.set(v));
  }

  toggle(key: string): void {
    this.show.update((s) => ({ ...s, [key]: !s[key] }));
  }

  async submit(): Promise<void> {
    this.formError.set('');
    clearFieldErrors(this.form);
    this.serverErrors.set({});
    if (this.form.invalid) {
      this.formError.set('Complete todos los campos.');
      return;
    }
    this.busy.set(true);
    try {
      const res = await firstValueFrom(this.api.post<{ ok: true; message: string; session: SessionInfo }>('/api/auth/change-password', this.form.getRawValue()));
      await this.session.refresh();
      this.toast.ok(res.message);
      await this.router.navigateByUrl(this.session.home());
    } catch (err) {
      const fe = apiFieldErrors(err);
      this.serverErrors.set(fe);
      applyFieldErrors(this.form, fe);
      this.formError.set(apiMessage(err, 'No se pudo cambiar la contraseña. Revise los datos ingresados.'));
    } finally {
      this.busy.set(false);
    }
  }

  cancel(): void {
    void this.router.navigateByUrl(this.session.home());
  }

  errorsFor(key: 'oldPassword' | 'newPassword1' | 'newPassword2'): string {
    return this.serverErrors()[key]?.[0] ?? '';
  }
}
