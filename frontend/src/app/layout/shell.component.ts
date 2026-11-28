// Shell autenticado: sidebar por secciones y permisos, topbar con búsqueda global, periodo, alertas y menú de usuario.
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { BreakpointObserver } from '@angular/cdk/layout';
import { toSignal } from '@angular/core/rxjs-interop';
import { RouterLink, RouterLinkActive, RouterOutlet, Router } from '@angular/router';
import { MatIconModule } from '@angular/material/icon';
import { MatButtonModule } from '@angular/material/button';
import { MatDialog } from '@angular/material/dialog';
import { MatMenuModule } from '@angular/material/menu';
import { MatSidenavModule } from '@angular/material/sidenav';
import { MatTooltipModule } from '@angular/material/tooltip';
import { SessionService } from '../core/auth/session.service';
import { map } from 'rxjs';
import { TopbarToolsComponent } from './topbar-tools.component';
import { SimulationDialogComponent } from './simulation-dialog.component';

@Component({
  selector: 'app-shell',
  imports: [RouterOutlet, RouterLink, RouterLinkActive, MatIconModule, MatButtonModule, MatMenuModule, MatSidenavModule, MatTooltipModule, TopbarToolsComponent],
  templateUrl: './shell.component.html',
  styleUrl: './shell.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ShellComponent {
  protected readonly session = inject(SessionService);
  private readonly router = inject(Router);
  private readonly dialog = inject(MatDialog);
  private readonly breakpoints = inject(BreakpointObserver);

  /** Escritorio ≥1024 px: sidebar fijo; por debajo, drawer (como la v1 a ≤900 px). */
  protected readonly isDesktop = toSignal(this.breakpoints.observe('(min-width: 1024px)').pipe(map((r) => r.matches)), { initialValue: true });
  protected readonly collapsed = signal(this.readCollapsed());
  protected readonly drawerOpen = signal(false);
  protected readonly menu = this.session.menu;
  protected readonly user = this.session.user;
  protected readonly initials = computed(() => {
    const u = this.user();
    return u ? `${u.firstName.charAt(0)}${u.lastName.charAt(0)}`.toUpperCase() : '';
  });

  toggleCollapsed(): void {
    const next = !this.collapsed();
    this.collapsed.set(next);
    try {
      localStorage.setItem('siger-sidebar-collapsed', next ? '1' : '0');
    } catch {
      /* sin almacenamiento */
    }
  }

  navigate(): void {
    this.drawerOpen.set(false);
  }

  async logout(): Promise<void> {
    await this.session.logout();
  }

  goChangePassword(): void {
    void this.router.navigateByUrl('/cuenta/cambiar-password');
  }

  openSimulation(): void {
    this.dialog.open(SimulationDialogComponent, { width: '560px', maxWidth: '96vw' });
  }

  private readCollapsed(): boolean {
    try {
      return localStorage.getItem('siger-sidebar-collapsed') === '1';
    } catch {
      return false;
    }
  }
}
