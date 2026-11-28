// Pantalla "Sin módulos asignados" (core/views.py:306-323).
import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { SessionService } from '../../core/auth/session.service';

@Component({
  selector: 'app-sin-acceso',
  imports: [RouterLink, MatButtonModule],
  template: `
    <div class="page">
      <section class="panel">
        <h1>Sin módulos asignados</h1>
        <p>
          Su perfil ({{ session.user()?.roleLabel }}) no tiene pantallas habilitadas. Solicite al <strong>Administrador</strong> que active los
          módulos correspondientes en <strong>Usuarios → Accesos por perfil</strong>.
        </p>
        <div class="row">
          <a mat-stroked-button routerLink="/cuenta/cambiar-password">Cambiar contraseña</a>
          <button mat-flat-button color="primary" type="button" (click)="session.logout()">Cerrar sesión</button>
        </div>
      </section>
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SinAccesoComponent {
  protected readonly session = inject(SessionService);
}
