// Auditoría, sincronización, alertas y dashboard.
import { LabelN, RiskLevel } from './common.model';
import { Flight } from './flights.model';

export type AuditAction =
  | 'LOGIN'
  | 'LOGIN_FALLIDO'
  | 'LOGOUT'
  | 'CONSULTA'
  | 'BUSQUEDA'
  | 'ALTA'
  | 'EDICION'
  | 'ELIMINACION'
  | 'DESCARGA'
  | 'ACCESO_DENEGADO'
  | 'CAMBIO_PASSWORD'
  | 'SINCRONIZACION';

export interface AuditEvent {
  id: number;
  createdAt: string;
  actorUsername: string;
  actorName: string;
  actorRole: string;
  action: AuditAction;
  module: string;
  method: string;
  path: string;
  statusCode: number | null;
  ipAddress: string;
  targetType: string;
  targetId: string;
  targetLabel: string;
  summary: string;
  queryText: string;
  extra: Record<string, unknown>;
}

export interface AuditListResponse {
  items: AuditEvent[];
  total: number;
  page: number;
  pages: number;
  pageSize: number;
  counters: { filtered: number; today: number; failedToday: number; deniedToday: number };
}

export type SyncModule = 'VUELOS' | 'SCORE' | 'ENRICH' | 'SCORE_ATSG' | 'CASOS' | 'PNR' | 'SIM' | 'FULL';
export type SyncStatus = 'QUEUED' | 'RUNNING' | 'SUCCESS' | 'ERROR' | 'CANCELLED';

export interface SyncJob {
  id: number;
  module: SyncModule;
  moduleLabel: string;
  status: SyncStatus;
  records: number;
  progressCurrent: number;
  progressTotal: number;
  progressPct: number;
  error: string;
  window: 'hoy_manana' | 'hoy';
  label: string;
  queuedAt: string;
  startedAt: string | null;
  finishedAt: string | null;
  message?: string;
}

export interface SyncJobsResponse {
  jobs: SyncJob[];
  active: SyncJob[];
  windowDefault: 'hoy_manana';
  windowLabel: string;
}

export interface Alert {
  title: string;
  detail: string;
  level: 'ALTO' | 'MEDIO' | 'BAJO';
  tag: 'RIESGO' | 'MEDIO' | 'SYNC' | 'PNR' | 'SIM';
  href: string;
  queryParams?: Record<string, string>;
}

export interface AlertsResponse {
  count: number;
  alerts: Alert[];
}

export interface TopPassengerCard {
  id: number;
  fullName: string;
  documentType: string;
  documentNumber: string;
  riskLevel: RiskLevel;
  score: number;
  factors: string[];
  flightCode: string;
  route: string;
  departure: string | null;
  flightsToday: number;
}

export interface DashboardResponse {
  period: { from: string; to: string };
  kpis: { alto: number; medio: number; bajo: number; extremo: number; total: number; flights: number; coverage: number };
  lastScore: { statusLabel: string; records: number } | null;
  nationalities: { label: string; n: number; pct: number }[];
  topPassengers: TopPassengerCard[];
  operationalDay: string;
  flights: Flight[];
  distribution: LabelN[];
}
