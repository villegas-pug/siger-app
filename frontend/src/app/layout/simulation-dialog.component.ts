// Panel de simulación del prototipo: latencia, inyección de fallos por servicio y restablecimiento de los datos demo.
// No existe en la v1: es una herramienta de validación para probar estados de carga y error (se retira junto con el mock).
import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { MatDialogModule } from '@angular/material/dialog';
import { MatButtonModule } from '@angular/material/button';
import { MatCheckboxModule } from '@angular/material/checkbox';
import { MatSelectModule } from '@angular/material/select';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MOCK_FAULTS_KEY, MOCK_LATENCY_KEY } from '../mock/api/mock-backend.interceptor';
import { MockDb } from '../mock/db/mock-db';
import { buildSeed } from '../mock/seed';
import { ToastService } from '../core/ui/toast.service';

interface FaultTarget {
  path: string;
  label: string;
}

const TARGETS: FaultTarget[] = [
  { path: '/api/dashboard', label: 'Dashboard y Radar LIM' },
  { path: '/api/vuelos', label: 'Vuelos' },
  { path: '/api/pasajeros', label: 'Pasajeros' },
  { path: '/api/riesgo', label: 'Casos de riesgo' },
  { path: '/api/actas', label: 'Actas' },
  { path: '/api/escritorio', label: 'Perfilamiento de Escritorio' },
  { path: '/api/estandar', label: 'Perfilamiento Estándar' },
  { path: '/api/reportes', label: 'Reportes y Estadísticas' },
  { path: '/api/usuarios', label: 'Administración de usuarios' },
  { path: '/api/auditoria', label: 'Bitácora de auditoría' },
  { path: '/api/search', label: 'Búsqueda global' },
  { path: '/api/alerts', label: 'Alertas' },
];

const LATENCIES = [
  { value: '', label: 'Aleatoria (250–600 ms)' },
  { value: '0', label: 'Sin latencia' },
  { value: '1500', label: 'Lenta (1,5 s)' },
  { value: '4000', label: 'Muy lenta (4 s)' },
];

function read(key: string): string {
  try {
    return localStorage.getItem(key) ?? '';
  } catch {
    return '';
  }
}

function write(key: string, value: string): void {
  try {
    if (value) localStorage.setItem(key, value);
    else localStorage.removeItem(key);
  } catch {
    /* sin almacenamiento */
  }
}

@Component({
  selector: 'app-simulation-dialog',
  imports: [MatDialogModule, MatButtonModule, MatCheckboxModule, MatSelectModule, MatFormFieldModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <h2 mat-dialog-title>Simulación del servicio (prototipo)</h2>
    <mat-dialog-content>
      <p class="muted small">
        Herramienta de validación: permite forzar errores del servicio y latencia para comprobar los estados de carga y error. Los
        cambios se guardan en este navegador.
      </p>

      <mat-form-field appearance="outline" class="full">
        <mat-label>Latencia de respuesta</mat-label>
        <mat-select [value]="latency()" (selectionChange)="setLatency($event.value)" aria-label="Latencia de respuesta">
          @for (l of latencies; track l.value) {
            <mat-option [value]="l.value">{{ l.label }}</mat-option>
          }
        </mat-select>
      </mat-form-field>

      <h3>Fallos inyectados (error 500)</h3>
      <div class="faults">
        @for (t of targets; track t.path) {
          <mat-checkbox [checked]="isFaulty(t.path)" (change)="toggle(t.path, $event.checked)">{{ t.label }}</mat-checkbox>
        }
      </div>

      <h3>Datos demo</h3>
      <p class="muted small">Restablece usuarios, vuelos, pasajeros, actas y registros al estado inicial y cierra la sesión.</p>
      <button mat-stroked-button type="button" (click)="reset()" [disabled]="busy()">
        {{ busy() ? 'Restableciendo…' : 'Restablecer datos demo' }}
      </button>
    </mat-dialog-content>
    <mat-dialog-actions align="end">
      <button mat-button type="button" (click)="clearAll()">Quitar fallos</button>
      <button mat-flat-button color="primary" type="button" mat-dialog-close>Cerrar</button>
    </mat-dialog-actions>
  `,
  styles: [
    `
      .full { width: 100%; }
      .faults { display: grid; grid-template-columns: repeat(auto-fill, minmax(210px, 1fr)); }
      h3 { margin: 12px 0 4px; font-size: 0.95rem; }
    `,
  ],
})
export class SimulationDialogComponent {
  private readonly db = inject(MockDb);
  private readonly toast = inject(ToastService);

  protected readonly targets = TARGETS;
  protected readonly latencies = LATENCIES;
  protected readonly latency = signal(read(MOCK_LATENCY_KEY));
  protected readonly faults = signal<string[]>(this.readFaults());
  protected readonly busy = signal(false);

  protected isFaulty(path: string): boolean {
    return this.faults().includes(path);
  }

  protected setLatency(value: string): void {
    this.latency.set(value);
    write(MOCK_LATENCY_KEY, value);
  }

  protected toggle(path: string, on: boolean): void {
    const next = on ? [...this.faults(), path] : this.faults().filter((p) => p !== path);
    this.faults.set(next);
    write(MOCK_FAULTS_KEY, next.length ? JSON.stringify(next) : '');
  }

  protected clearAll(): void {
    this.faults.set([]);
    write(MOCK_FAULTS_KEY, '');
    this.toast.info('Fallos inyectados retirados.');
  }

  protected async reset(): Promise<void> {
    if (!confirm('Se perderán todos los cambios hechos en este navegador y se cerrará la sesión. ¿Restablecer los datos demo?')) return;
    this.busy.set(true);
    try {
      await this.db.reset(() => buildSeed());
      write('siger-token', '');
      location.assign('/login');
    } catch {
      this.busy.set(false);
      this.toast.error('No se pudieron restablecer los datos demo.');
    }
  }

  private readFaults(): string[] {
    try {
      const v = JSON.parse(read(MOCK_FAULTS_KEY) || '[]') as unknown;
      return Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : [];
    } catch {
      return [];
    }
  }
}
