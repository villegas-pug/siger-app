// Sincronización manual ATSG (solo administrador): encola trabajos y sondea su avance cada 2,5 s (static/siger-admin-sync.js).
import { Injectable, computed, inject, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { ApiService, apiMessage } from '../api/api.service';
import { ToastService } from '../ui/toast.service';
import { SyncJob, SyncJobsResponse, SyncModule } from '../../domain/models/platform.model';

const POLL_MS = 2500;
/** DEV-06: el panel queda visible en error (12 s) y se oculta tras el éxito (8 s); la v1 lo hacía al revés. */
const HIDE_OK_MS = 8000;

export const SYNC_LABELS: Record<string, string> = {
  VUELOS: 'Vuelos y pasajeros ATSG',
  SCORE: 'Cálculo de scores',
};

@Injectable({ providedIn: 'root' })
export class SyncService {
  private readonly api = inject(ApiService);
  private readonly toast = inject(ToastService);

  readonly job = signal<SyncJob | null>(null);
  readonly busy = signal(false);
  readonly message = signal('');
  readonly panelVisible = signal(false);
  /** Resumen del estado: "{label}: {estado}" */
  readonly statusLine = computed(() => {
    const j = this.job();
    return j ? `${j.moduleLabel || j.module}: ${STATUS_LABEL[j.status] ?? j.status}` : this.message() || 'Listo para sincronizar';
  });
  readonly detailLine = computed(() => {
    const j = this.job();
    if (!j) return 'Misma ventana del cron: hoy + mañana · worker en segundo plano';
    const parts: string[] = [];
    parts.push(j.window === 'hoy_manana' ? 'Ventana: hoy + mañana' : `Ventana: ${j.window}`);
    if (j.records) parts.push(`${j.records.toLocaleString('es-PE')} registros`);
    if (j.progressTotal) parts.push(`${j.progressCurrent}/${j.progressTotal}`);
    if (j.error) parts.push(j.error.slice(0, 120));
    return parts.join(' · ');
  });
  readonly progressPct = computed(() => {
    const j = this.job();
    return j ? Math.max(j.status === 'QUEUED' ? 8 : 0, j.progressPct) : 0;
  });

  private tracked = new Set<number>();
  private timer: ReturnType<typeof setInterval> | null = null;
  private hideTimer: ReturnType<typeof setTimeout> | null = null;

  /** Reanuda trabajos activos al iniciar la sesión de un administrador. */
  async resume(): Promise<void> {
    try {
      const res = await firstValueFrom(this.api.get<SyncJobsResponse>('/api/sync/jobs'));
      const active = res.active ?? [];
      if (!active.length) return;
      active.forEach((j) => this.tracked.add(j.id));
      this.job.set(active[0]);
      this.panelVisible.set(true);
      this.startPolling();
    } catch {
      /* sin trabajos que reanudar */
    }
  }

  async trigger(module: SyncModule, label = SYNC_LABELS[module] ?? module): Promise<void> {
    this.busy.set(true);
    this.panelVisible.set(true);
    this.job.set(null);
    this.message.set(`Encolando ${label}…`);
    try {
      const job = await firstValueFrom(this.api.post<SyncJob>('/api/sync/jobs', { module, window: 'hoy_manana', label }));
      this.job.set(job);
      this.toast.info(job.message || `${label} encolado (#${job.id})`);
      this.tracked.add(job.id);
      this.startPolling();
    } catch (err) {
      this.busy.set(false);
      const msg = apiMessage(err, 'Error al disparar sincronización');
      this.message.set('No se pudo iniciar la carga');
      this.toast.error(msg);
      this.scheduleHide(false);
    }
  }

  dismiss(): void {
    this.panelVisible.set(false);
  }

  private startPolling(): void {
    this.busy.set(true);
    if (this.timer) clearInterval(this.timer);
    void this.pollOnce();
    this.timer = setInterval(() => void this.pollOnce(), POLL_MS);
  }

  private async pollOnce(): Promise<void> {
    const finished: number[] = [];
    for (const id of this.tracked) {
      try {
        const job = await firstValueFrom(this.api.get<SyncJob>('/api/sync/jobs', { id }));
        this.job.set(job);
        this.panelVisible.set(true);
        if (job.status === 'SUCCESS' || job.status === 'ERROR' || job.status === 'CANCELLED') {
          finished.push(id);
          if (job.status === 'SUCCESS') {
            this.toast.ok(`${job.moduleLabel || job.module} completado (${job.records.toLocaleString('es-PE')} reg.)`);
            this.scheduleHide(true);
          } else {
            this.toast.error(`${job.moduleLabel || job.module}: ${job.error || job.status}`);
            this.scheduleHide(false);
          }
        }
      } catch {
        finished.push(id);
      }
    }
    finished.forEach((id) => this.tracked.delete(id));
    if (!this.tracked.size) {
      if (this.timer) clearInterval(this.timer);
      this.timer = null;
      this.busy.set(false);
    }
  }

  private scheduleHide(ok: boolean): void {
    if (this.hideTimer) clearTimeout(this.hideTimer);
    // Éxito: se oculta; error: permanece visible para que el administrador lo lea (DEV-06).
    if (ok) this.hideTimer = setTimeout(() => !this.busy() && this.panelVisible.set(false), HIDE_OK_MS);
  }
}

const STATUS_LABEL: Record<string, string> = {
  QUEUED: 'En cola',
  RUNNING: 'Ejecutando',
  SUCCESS: 'Completado',
  ERROR: 'Error',
  CANCELLED: 'Cancelado',
};
