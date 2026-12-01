// Base de datos en memoria del backend simulado, persistida en IndexedDB por colección.
import { Injectable } from '@angular/core';
import { RoleModuleAccess, UserAdminEvent, UserRecord } from '../../domain/models/access.model';
import { ActaAttachment, ActaCorrection, ActaStaffMember, SecondaryActa } from '../../domain/models/actas.model';
import { Flight, Passenger, PassengerManifest, PnrContact, PnrRecord } from '../../domain/models/flights.model';
import { AtenasRegistro, CampoOcurrencia, EscritorioBatch, EscritorioRow, EstandarBatch, EstandarRow } from '../../domain/models/operaciones.model';
import { AuditEvent, SyncJob } from '../../domain/models/platform.model';
import { RiskCase, SIMAnnulment } from '../../domain/models/risk.model';
import { limaDate } from '../../shared/utils/dates';
import { idbStore } from './idb-store';

export interface MockSession {
  token: string;
  userId: number;
  createdAt: string;
}

export interface MockData {
  users: UserRecord[];
  roleAccess: RoleModuleAccess[];
  sessions: MockSession[];
  flights: Flight[];
  passengers: Passenger[];
  manifests: PassengerManifest[];
  pnrs: PnrRecord[];
  contacts: PnrContact[];
  cases: RiskCase[];
  sim: SIMAnnulment[];
  actas: SecondaryActa[];
  actaSeq: { year: number; lastValue: number }[];
  attachments: ActaAttachment[];
  corrections: ActaCorrection[];
  staff: ActaStaffMember[];
  atenas: AtenasRegistro[];
  campo: CampoOcurrencia[];
  escBatches: EscritorioBatch[];
  escRows: EscritorioRow[];
  estBatches: EstandarBatch[];
  estRows: EstandarRow[];
  audit: AuditEvent[];
  adminEvents: UserAdminEvent[];
  syncJobs: SyncJob[];
  seq: Record<string, number>;
}

export type CollectionName = keyof MockData;

export interface SeedOutput {
  data: MockData;
  blobs: { id: string; blob: Blob }[];
}

/** Cambiar al modificar la forma del seed para forzar una regeneración. */
export const SEED_VERSION = 'siger-seed-v2';
const META_KEY = '__meta__';
const IMMEDIATE = new Set<CollectionName>(['sessions', 'users', 'seq']);

@Injectable({ providedIn: 'root' })
export class MockDb {
  private state!: MockData;
  private dirty = new Set<CollectionName>();
  private flushTimer: ReturnType<typeof setTimeout> | null = null;
  private ready = false;

  get data(): MockData {
    return this.state;
  }

  get isReady(): boolean {
    return this.ready;
  }

  /** Carga desde IndexedDB o genera el seed determinista. */
  async init(seed: () => Promise<SeedOutput>): Promise<void> {
    if (this.ready) return;
    const meta = await idbStore.get<{ version: string; keys: CollectionName[]; seedDay?: string }>('collections', META_KEY);
    // El seed ancla los vuelos a «ahora» (Radar LIM, vuelos del periodo): si es de otro día de Lima, se regenera.
    if (meta?.version === SEED_VERSION && meta.seedDay === limaDate()) {
      const loaded: Partial<MockData> = {};
      let complete = true;
      for (const key of meta.keys) {
        const value = await idbStore.get<unknown>('collections', key);
        if (value === undefined) {
          complete = false;
          break;
        }
        (loaded as Record<string, unknown>)[key] = value;
      }
      if (complete) {
        this.state = loaded as MockData;
        this.ready = true;
        return;
      }
    }
    await this.applySeed(await seed());
    this.ready = true;
  }

  async reset(seed: () => Promise<SeedOutput>): Promise<void> {
    await idbStore.clear('collections');
    await idbStore.clear('blobs');
    await this.applySeed(await seed());
  }

  private async applySeed(out: SeedOutput): Promise<void> {
    this.state = out.data;
    for (const b of out.blobs) await idbStore.set('blobs', b.id, b.blob);
    await this.persistAll();
  }

  nextId(name: string): number {
    const n = (this.state.seq[name] ?? 0) + 1;
    this.state.seq[name] = n;
    this.touch('seq');
    return n;
  }

  /** Marca colecciones como modificadas. Las de sesión se escriben de inmediato para sobrevivir a una recarga. */
  touch(...names: CollectionName[]): void {
    for (const n of names) this.dirty.add(n);
    if (names.some((n) => IMMEDIATE.has(n))) {
      void this.flush();
      return;
    }
    if (this.flushTimer) clearTimeout(this.flushTimer);
    this.flushTimer = setTimeout(() => void this.flush(), 250);
  }

  /** Escribe de inmediato las colecciones pendientes en IndexedDB. */
  flushPending(): Promise<void> {
    return this.flush();
  }

  async flush(): Promise<void> {
    const names = [...this.dirty];
    this.dirty.clear();
    for (const n of names) await idbStore.set('collections', n, this.state[n]);
  }

  async putBlob(id: string, blob: Blob): Promise<void> {
    await idbStore.set('blobs', id, blob);
  }

  getBlob(id: string): Promise<Blob | undefined> {
    return idbStore.get<Blob>('blobs', id);
  }

  deleteBlob(id: string): Promise<unknown> {
    return idbStore.del('blobs', id);
  }

  /** Vacía lo pendiente al ocultar la página para no perder cambios recientes. */
  installUnloadFlush(): void {
    if (typeof window === 'undefined') return;
    window.addEventListener('pagehide', () => void this.flush());
  }

  private async persistAll(): Promise<void> {
    const keys = Object.keys(this.state) as CollectionName[];
    for (const k of keys) await idbStore.set('collections', k, this.state[k]);
    await idbStore.set('collections', META_KEY, { version: SEED_VERSION, keys, seedDay: limaDate() });
  }
}
