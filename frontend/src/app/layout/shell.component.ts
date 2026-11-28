// Shell autenticado: sidebar por secciones y permisos, topbar con búsqueda global, periodo, alertas y menú de usuario.
import { ChangeDetectionStrategy, Component, ElementRef, afterRenderEffect, computed, inject, linkedSignal, signal, viewChild } from '@angular/core';
import { BreakpointObserver } from '@angular/cdk/layout';
import { CdkScrollable } from '@angular/cdk/scrolling';
import { toSignal } from '@angular/core/rxjs-interop';
import { PRIMARY_OUTLET, RouterLink, RouterOutlet, Router } from '@angular/router';
import { MatIconModule } from '@angular/material/icon';
import { MatButtonModule } from '@angular/material/button';
import { MatDialog } from '@angular/material/dialog';
import { MatMenuModule } from '@angular/material/menu';
import { MatSidenavModule } from '@angular/material/sidenav';
import { MatTooltipModule } from '@angular/material/tooltip';
import { SessionService } from '../core/auth/session.service';
import { map } from 'rxjs';
import { MODULE_BY_KEY, moduleForPath } from '../domain/rules/access.rules';
import { TopbarToolsComponent } from './topbar-tools.component';
import { SimulationDialogComponent } from './simulation-dialog.component';

@Component({
  selector: 'app-shell',
  imports: [CdkScrollable, RouterOutlet, RouterLink, MatIconModule, MatButtonModule, MatMenuModule, MatSidenavModule, MatTooltipModule, TopbarToolsComponent],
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
  protected readonly isRail = computed(() => this.isDesktop() && this.collapsed());
  private readonly shortViewport = toSignal(
    this.breakpoints.observe('(max-height: 820px)').pipe(map((result) => result.matches)),
    { initialValue: false },
  );
  private readonly contentScroller = viewChild<unknown, ElementRef<HTMLElement>>('contentScroller', { read: ElementRef });
  private readonly navigation = this.router.lastSuccessfulNavigation;
  private readonly currentPath = computed(() => {
    const segments = this.navigation()?.finalUrl?.root.children[PRIMARY_OUTLET]?.segments ?? [];
    return '/' + segments.map((segment) => segment.path).join('/');
  });
  private readonly radarActive = computed(() =>
    this.currentPath() === '/' && this.navigation()?.finalUrl?.fragment === 'radar',
  );
  protected readonly activeModule = computed(() =>
    this.radarActive() ? 'mapa' : moduleForPath(this.currentPath()),
  );
  private readonly groupOverrides = linkedSignal({
    source: this.activeModule,
    computation: (key, previous): Record<string, boolean> => {
      const overrides = { ...previous?.value };
      if (key) delete overrides[MODULE_BY_KEY[key].section];
      return overrides;
    },
  });
  protected readonly user = this.session.user;
  protected readonly initials = computed(() => {
    const u = this.user();
    return u ? `${u.firstName.charAt(0)}${u.lastName.charAt(0)}`.toUpperCase() : '';
  });

  constructor() {
    afterRenderEffect((onCleanup) => {
      const path = this.currentPath();
      const radar = this.radarActive();
      const scroller = this.contentScroller()?.nativeElement;
      if (!scroller || radar) return;
      const frame = requestAnimationFrame(() => {
        if (path === this.currentPath() && !this.radarActive()) scroller.scrollTop = 0;
      });
      onCleanup(() => cancelAnimationFrame(frame));
    });
  }

  groupOpen(section: string): boolean {
    const key = this.activeModule();
    return this.isRail() || section === 'Inicio' || (
      this.groupOverrides()[section] ??
      ((!this.shortViewport() && this.isDesktop()) || (key !== null && MODULE_BY_KEY[key].section === section))
    );
  }

  toggleGroup(section: string): void {
    const open = this.groupOpen(section);
    this.groupOverrides.update((overrides) => ({ ...overrides, [section]: !open }));
  }

  toggleCollapsed(): void {
    const next = !this.collapsed();
    this.collapsed.set(next);
    try {
      localStorage.setItem('siger-sidebar-collapsed', next ? '1' : '0');
    } catch {
      /* sin almacenamiento */
    }
  }

  navigate(event: MouseEvent, fragment?: string): void {
    if (!event.altKey && !event.ctrlKey && !event.metaKey && !event.shiftKey) {
      this.drawerOpen.set(false);
      if (fragment === 'radar' && this.radarActive()) {
        this.contentScroller()?.nativeElement.querySelector('#radar')?.scrollIntoView({ block: 'start' });
      }
    }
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
