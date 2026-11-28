// Acta Digital PS y Perfilamiento Secundario (apps/actas).
import { RoleCode } from './access.model';
import { ContactHistoryRow } from './flights.model';

export type ActaStatus = 'BORRADOR' | 'EMITIDA';
export type ActaWorkflow = 'BORRADOR' | 'EMITIDA' | 'COMPLETA';
export type FinalResult =
  | 'AUTORIZADO'
  | 'INADMISIBLE'
  | 'RETENIDO'
  | 'INVESTIGACION'
  | 'PERSONA DE RIESGO'
  | 'PERSONA SIN RIESGO';

/** Formulario del wizard: claves idénticas a `formData` de la v1 (acta-digital-wizard.js). */
export interface ActaForm {
  actaNo: string; date: string; time: string; status: string;
  area: string; operator: string; inspector: string; inspectorModule: string;
  operationalGroup: string; shift: string; traveler: string;
  names: string; last1: string; last2: string; birth: string; age: string; sex: string; civil: string;
  nationality: string; nationality2: string; docType: string; docNo: string;
  email: string; emailManifest: string; phone: string; contactHistoryJson: string;
  airline: string; flight: string; etaDate: string; etdDate: string; origin: string; destination: string;
  routeIata: string; routeCountry: string; seat: string; pnrRecord: string; purchase: string; ticketNumbers: string;
  agency: string; agencyIata: string; agencyLocation: string; agencyPhone: string; buyer: string; payment: string;
  cost: string; bagCount: string; bagTags: string; bagKilos: string; bagPounds: string; bagLocation: string;
  reason: string; reasonDetail: string; stay: string; city: string; address: string; occupation: string;
  company: string; income: string; fundType: string; fundAmount: string; currency: string;
  returnTicket: string; returnDate: string; atsgReturn: string;
  resides: string; resType: string; resDate: string; traveled: string; prevCountry: string; prevDate: string;
  refused: string; refCountry: string; refDate: string; refReason: string;
  accompanied: string; compName: string; compNat: string; compRel: string; compHow: string; family: string;
  hasBg: string; bgCountry: string; bgType: string; bgStatus: string; bgReason: string;
  xPassenger: string; xPcm: string; xSystems: string; xAtsg: string; xAtenas: string; xOpen: string; xSocial: string; xOperator: string;
  riskAtsgText: string; riskScoreText: string; riskAlertText: string; finalRisk: string; justification: string;
  apiResult: string; request: string; impedimentsJson: string; artCause: string; legal: string;
  validacionAdmitido: string; observaciones: string; recommendation: string;
  signApiName: string; signPcmName: string; inspectorConfirm: string; inspectorModuleConfirm: string;
}

export type ActaFormKey = keyof ActaForm;

export interface Impediment {
  code: string;
  label: string;
}

export interface ActaMeta {
  passengerId: number | null;
  atsgId: number | null;
  userId: number;
  username: string;
  manualBlank: boolean;
  contactHistory: ContactHistoryRow[];
  riskAtsg: string;
  riskScore: number | null;
  riskAlert: string;
}

export interface SecondaryActa {
  id: string;
  submissionKey: string | null;
  actaNumber: string;
  draftId: string;
  status: ActaStatus;
  pdfFormat: 'reducida';
  inspectorName: string;
  inspectorBadge: string;
  operatorName: string;
  location: string;
  passengerId: number | null;
  passengerName: string;
  passengerDocument: string;
  passengerNationality: string;
  flightCode: string;
  route: string;
  interventionReason: string;
  riskEvaluation: string;
  evidenceNotes: string;
  interviewSummary: string;
  finalResult: FinalResult;
  form: ActaForm;
  meta: ActaMeta;
  createdById: number;
  createdByName: string;
  validationCode: string;
  issuedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

/** Vista de lista/detalle con campos derivados. */
export interface ActaView extends SecondaryActa {
  hasSignedPdf: boolean;
  evidenceCount: number;
  isCompleta: boolean;
  workflow: ActaWorkflow;
  workflowLabel: '1. BORRADOR' | '2. EMITIDA' | '3. COMPLETA';
  expedienteLabel: string;
  correctionCount: number;
  purgeKind: 'borrador' | 'antigua' | null;
  finalResultLabel: string;
}

export interface ActaAttachment {
  id: string;
  actaId: string;
  kind: 'signed' | 'evidence';
  kindLabel: string;
  name: string;
  description: string;
  contentType: string;
  size: number;
  source: 'ARCHIVO' | 'CAMARA';
  uploadedBy: string;
  createdAt: string;
}

export interface ActaCorrectionChange {
  field: string;
  label: string;
  before: string;
  after: string;
}

export interface ActaCorrection {
  id: string;
  actaId: string;
  editorUsername: string;
  editorName: string;
  editorRole: RoleCode;
  editorRoleLabel: string;
  reason: string;
  changes: ActaCorrectionChange[];
  createdAt: string;
}

export type StaffRole = 'INSPECTOR_PCM' | 'OPERADOR_API';

export interface ActaStaffMember {
  id: number;
  name: string;
  role: StaffRole;
  active: boolean;
}

export interface ActaListResponse {
  items: ActaView[];
  total: number;
  page: number;
  pages: number;
  pageSize: number;
  counts: { all: number; borrador: number; emitida: number; completa: number };
  canCorrect: boolean;
  canDeleteDrafts: boolean;
  isAdmin: boolean;
}

export interface ActaDetailResponse {
  acta: ActaView;
  corrections: ActaCorrection[];
  canCorrect: boolean;
}

export interface ActaSaveRequest {
  status: ActaStatus;
  actaId: string | null;
  draftId: string;
  passengerId: number | null;
  manualBlank: boolean;
  correctionReason: string;
  formData: ActaForm;
}

export interface ActaSaveResponse {
  ok: true;
  acta: ActaView;
  created: boolean;
  message: string;
}

export interface AttachmentListResponse {
  actaId: string;
  actaNumber: string;
  status: ActaStatus;
  passengerName: string;
  hasSignedPdf: boolean;
  evidenceCount: number;
  isCompleta: boolean;
  expedienteLabel: string;
  attachments: ActaAttachment[];
}

export interface FlightLookupResponse {
  ok: true;
  found: boolean;
  matchCount: number;
  flight: {
    flightCode: string;
    carrier: string;
    etaDate: string;
    etdDate: string;
    origin: string;
    destination: string;
    routeIata: string;
    routeCountry: string;
    area: string;
    departure: string;
    arrival: string;
  } | null;
}

export interface CorrelativoCheck {
  ok: boolean;
  available?: boolean;
  unchanged?: boolean;
  normalized?: string;
  currentNumber?: string;
  message: string;
}
