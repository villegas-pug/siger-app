// Login institucional (core/views.py:38-72, templates/core/login.html). Mensajes y comportamiento de la v1.
import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { SessionService } from '../../core/auth/session.service';
import { apiMessage } from '../../core/api/api.service';
import { DEMO_ACCOUNTS } from './demo-accounts';
import { AutofocusDirective } from '../../shared/ui/autofocus.directive';

@Component({
  selector: 'app-login',
  imports: [AutofocusDirective, ReactiveFormsModule, MatButtonModule, MatFormFieldModule, MatIconModule, MatInputModule],
  templateUrl: './login.component.html',
  styleUrl: './login.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class LoginComponent {
  private readonly session = inject(SessionService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);

  protected readonly accounts = DEMO_ACCOUNTS;
  protected readonly form = new FormGroup({
    username: new FormControl('', { nonNullable: true, validators: [Validators.required] }),
    password: new FormControl('', { nonNullable: true, validators: [Validators.required] }),
  });
  protected readonly showPwd = signal(false);
  protected readonly busy = signal(false);
  protected readonly message = signal<{ tone: 'error' | 'info' | 'warn'; text: string } | null>(null);

  async submit(): Promise<void> {
    if (this.busy()) return;
    const { username, password } = this.form.getRawValue();
    if (!username.trim() || !password) {
      this.message.set({ tone: 'error', text: 'Ingrese usuario y contraseña para continuar.' });
      return;
    }
    this.busy.set(true);
    this.message.set(null);
    try {
      await this.session.login(username.trim(), password);
      const next = this.route.snapshot.queryParamMap.get('next');
      const target = this.session.mustChangePassword() ? '/cuenta/cambiar-password' : next && next.startsWith('/') ? next : this.session.home();
      await this.router.navigateByUrl(target);
    } catch (err) {
      this.message.set({ tone: 'error', text: apiMessage(err, 'Usuario o contraseña incorrectos. Por favor verifique sus credenciales.') });
      this.form.controls.password.reset('');
    } finally {
      this.busy.set(false);
    }
  }

  useAccount(username: string): void {
    this.form.patchValue({ username, password: 'Siger2026demo' });
  }
}
