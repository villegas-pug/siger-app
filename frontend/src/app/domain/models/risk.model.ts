// Casos de riesgo ATSG y anulaciones SIM (apps/riesgo).
import { LinkLevel } from './common.model';

export type CaseType =
  | 'CONTACTO_TELEFONO'
  | 'CONTACTO_CORREO'
  | 'RUTA_RECURRENTE'
  | 'VIAJES_COINCIDENTES'
  | 'SIM_ANULACION';

export type CaseTab = 'contactos' | 'rutas' | 'coincidentes' | 'sim';

export interface CaseContactDetail {
  passengerId: number;
  passengerName: string;
  nationality: string;
  recordLocator: string;
  flightId: number;
  flightCode: string;
  origin: string;
  destination: string;
  operationalDate: string | null;
}

export interface RiskCase {
  id: number;
  caseType: CaseType;
  caseKey: string;
  title: string;
  description: string;
  sharedData: string;
  linkLevel: LinkLevel;
  occurrences: number;
  passengerCount: number;
  pnrCount: number;
  flightCount: number;
  route: string;
  firstDate: string | null;
  lastDate: string | null;
  passengerName: string;
  passengerNamesRaw: string;
  passengerIds: number[];
  flightId: number | null;
  contactDetails: CaseContactDetail[];
  source: 'ATSG' | 'DEMO';
}

export interface SIMAnnulment {
  id: number;
  movementId: string;
  personId: string;
  passengerName: string;
  nationalityCode: string;
  nationality: string;
  documentType: string;
  documentNumber: string;
  controlDatetime: string | null;
  annulmentDate: string;
  movementCode: 'E' | 'S';
  movementType: 'ENTRADA' | 'SALIDA' | 'OTRO';
  countryCode: string;
  countryName: string;
  postName: string;
  inspectorLogin: string;
  inspectorName: string;
  transportCompany: string;
  stayDays: number | null;
  destinationAddress: string;
  observations: string;
  reason: string;
  personAnnulmentsInPeriod: number;
  reviewLevel: 'PRIORITARIO' | 'RELEVANTE' | 'INFORMATIVO';
  riskCaseLabel: string;
}

export interface CasesResponse {
  tab: CaseTab;
  counts: Record<CaseTab, number>;
  window: { from: string; to: string };
  total: number;
  page: number;
  pages: number;
  pageSize: number;
  cases: RiskCase[];
  sim: SIMAnnulment[];
}

export interface CaseDetailRow {
  passengerId: number | null;
  passenger: string;
  document: string;
  nationality: string;
  pnr: string;
  seat: string;
  flight: string;
  route: string;
  date: string | null;
}

export interface CaseDetail {
  kind: 'caso';
  mode: 'vuelo' | 'caso';
  id: number;
  title: string;
  level: string;
  levelCode: LinkLevel;
  summary: string;
  shared: string;
  route: string;
  occurrences: number;
  passengers: number;
  pnr: number;
  flights: number;
  first: string | null;
  last: string | null;
  names: string;
  key: string;
  rows: CaseDetailRow[];
  rowsTotal: number;
}
