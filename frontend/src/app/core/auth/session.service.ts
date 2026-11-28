// Sesión del usuario actual (signals). El token va en localStorage: es una conveniencia del prototipo, no un mecanismo de seguridad.
import { Injectable, computed, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { ApiService } from '../api/api.service';
import { ModuleKey, SessionInfo, User } from '../../domain/models/access.model';
import { MODULE_CATALOG, SECTIONS, moduleForPath } from '../../domain/rules/access.rules';
import { ToastService } from '../ui/toast.service';

const TOKEN_KEY = 'siger-token';

/** Módulos con pantalla implementada en el prototipo. El menú solo muestra estos (evita enlaces sin destino). */
export const IMPLEMENTED_MODULES: ModuleKey[] = ['dashboard', 'mapa', 'vuelos', 'pasajeros', 'casos_riesgo', 'escritorio', 'estandar', 'secundario', 'actas', 'atenas', 'campo', 'reportes', 'estadisticas', 'usuarios', 'auditoria'];

@Injectable({ providedIn: 'root' })
export class SessionService {
  private readonly api = inject(ApiService);
  private readonly router = inject(Router);
  private readonly toast = inject(ToastService);

  readonly session = signal<SessionInfo | null>(null);
  readonly user = computed<User | null>(() => this.session()?.user ?? null);
  readonly isAdmin = computed(() => !!this.session()?.isAdmin);
  readonly canCorrectIssued = computed(() => !!this.session()?.canCorrectIssued);
  readonly canDeleteDrafts = computed(() => !!this.session()?.canDeleteDrafts);
  readonly mustChangePassword = computed(() => !!this.user()?.mustChangePassword);

  /** Menú agrupado por sección, solo con módulos permitidos. */
  readonly menu = computed(() =>
    SECTIONS.map((section) => ({
      section,
      items: MODULE_CATALOG.filter((m) => m.section === section && IMPLEMENTED_MODULES.includes(m.key) && this.can(m.key)),
    })).filter((g) => g.items.length > 0),
  );

  can(key: ModuleKey): boolean {
    const s = this.session();
    if (!s) return false;
    if (key === 'dashboard' || key === 'mapa') return true;
    return s.isAdmin || s.modules.includes(key);
  }

  token(): string | null {
    try {
      return localStorage.getItem(TOKEN_KEY);
    } catch {
      return null;
    }
  }

  setToken(t: string | null): void {
    try {
      if (t) localStorage.setItem(TOKEN_KEY, t);
      else localStorage.removeItem(TOKEN_KEY);
    } catch {
      /* almacenamiento bloqueado: la sesión dura solo en memoria */
    }
  }

  async restore(): Promise<void> {
    if (!this.token()) return;
    try {
      this.session.set(await firstValueFrom(this.api.get<SessionInfo>('/api/auth/me')));
    } catch {
      this.setToken(null);
      this.session.set(null);
    }
  }

  async login(username: string, password: string): Promise<void> {
    const res = await firstValueFrom(this.api.post<{ token: string; session: SessionInfo; message: string }>('/api/auth/login', { username, password }));
    this.setToken(res.token);
    this.session.set(res.session);
    this.toast.ok(res.message);
  }

  async logout(): Promise<void> {
    try {
      if (this.token()) await firstValueFrom(this.api.post('/api/auth/logout'));
    } catch {
      /* sesión ya expirada */
    }
    this.setToken(null);
    this.session.set(null);
    this.toast.info('Ha cerrado su sesión de manera segura.');
    void this.router.navigateByUrl('/login');
  }

  async refresh(): Promise<void> {
    if (this.token()) this.session.set(await firstValueFrom(this.api.get<SessionInfo>('/api/auth/me')));
  }

  home(): string {
    return this.session()?.home ?? '/login';
  }

  /** Acceso a una ruta según su módulo (el backend lo vuelve a comprobar). */
  routeAllowed(url: string): boolean {
    const key = moduleForPath(url);
    return !key || this.can(key);
  }
}
