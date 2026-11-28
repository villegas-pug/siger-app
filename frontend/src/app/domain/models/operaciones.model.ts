// Grupo Atenas, Equipo de Campo, Perfilamiento Escritorio y Estándar.

export type RegistroEstado = 'BORRADOR' | 'REGISTRADO' | 'ANULADO';
export type SiNo = '' | 'SI' | 'NO';
export type GroupCode = 'A' | 'B' | 'C' | 'D';
export type Shift = 'MAÑANA' | 'TARDE';
export type BatchStatus = 'PROCESADO' | 'PARCIAL' | 'ERROR';

// ---------- Grupo Atenas ----------
export interface AtenasRegistro {
  id: number;
  codigo: string;
  item: number;
  estado: RegistroEstado;
  fecha: string;
  hora_inicio_atencion: string;
  hora_fin_atencion: string;
  servidor_a_cargo: string;
  autoridad_requiriente: string;
  pais: string;
  provincia: string;
  localidad: string;
  medio: '' | 'IN SITU' | 'REMOTO' | 'TELEFONICO' | 'CORREO' | 'OTRO';
  requiriente_primer_apellido: string;
  requiriente_segundo_apellido: string;
  requiriente_nombres: string;
  carne_profesional: string;
  telefono: string;
  conoce_documento: SiNo;
  pais_emite_documento: string;
  tipo_documento: '' | 'PASAPORTE' | 'VISA' | 'CARNET DE RESIDENCIA' | 'DNI' | 'CE' | 'PTP' | 'OTRO';
  numero_identidad: string;
  numero_soporte: string;
  nacionalidad: string;
  anio_expedicion: number | null;
  sexo: '' | 'M' | 'F' | 'X';
  nombres: string;
  primer_apellido: string;
  segundo_apellido: string;
  fecha_nacimiento: string;
  comentarios: string;
  ruta: string;
  consulta_red_atenas: SiNo;
  pais_red_atenas: string;
  resultado: '' | 'AUTÉNTICO' | 'FALSO' | 'SOSPECHOSO' | 'NO DETERMINADO' | 'OTRO';
  detenido: SiNo;
  interceptado: SiNo;
  informe_tecnico: SiNo;
  numero_ni_informe: string;
  acciones_resultado: string;
  observaciones: string;
  created_by: string;
  updated_by: string;
  created_at: string;
  updated_at: string;
}

export type AtenasPayload = Omit<AtenasRegistro, 'id' | 'codigo' | 'item' | 'created_by' | 'updated_by' | 'created_at' | 'updated_at'>;

// ---------- Equipo de Campo ----------
export type TipoOcurrencia = '' | 'OTROS' | 'PERSONA DE RIESGO' | 'INADMITIDOS' | 'HIT' | 'COORDINACION' | 'OTRO';

export interface CampoOcurrencia {
  id: number;
  codigo: string;
  item: number;
  estado: RegistroEstado;
  fecha: string;
  hora: string;
  personal_campo: string;
  grupo_operativo: '' | GroupCode;
  ubicacion: string;
  tipo_ocurrencia: TipoOcurrencia;
  detalle_ocurrencia: string;
  nombre_completo: string;
  nacionalidad: string;
  fecha_nacimiento: string;
  documento: string;
  numero_informe: string;
  created_by: string;
  updated_by: string;
  created_at: string;
  updated_at: string;
}

export type CampoPayload = Omit<CampoOcurrencia, 'id' | 'codigo' | 'item' | 'created_by' | 'updated_by' | 'created_at' | 'updated_at'>;

export interface RegistroListResponse<T> {
  items: T[];
  total: number;
  page: number;
  pages: number;
  pageSize: number;
  kpis: { key: string; label: string; value: number }[];
}

// ---------- Perfilamiento Escritorio ----------
export interface EscritorioBatch {
  id: number;
  fileName: string;
  originalName: string;
  sheetName: string;
  groupCode: GroupCode | '';
  groupLabel: string;
  remitente: string;
  servidor: string;
  sendDate: string | null;
  periodLabel: string;
  shift: Shift | '';
  loadedUsername: string;
  status: BatchStatus;
  totalRows: number;
  importedRows: number;
  skippedRows: number;
  errorRows: number;
  headersDetected: string[];
  warnings: string[];
  importedBy: string;
  editedRows: number;
  lastEditedBy: string;
  createdAt: string;
  updatedAt: string;
}

export interface EscritorioRow {
  id: number;
  batchId: number;
  rowIndex: number;
  fields: Record<string, string>;
  loadedBy: string;
  loadedUsername: string;
  editedBy: string;
  updatedAt: string;
}

export interface EscritorioUploadResult {
  ok: true;
  message: string;
  batch: EscritorioBatch;
  warnings: string[];
}

// ---------- Perfilamiento Estándar ----------
export interface EstandarBatch {
  id: number;
  fileName: string;
  originalName: string;
  sheetName: string;
  source: 'vuelo';
  flightCode: string;
  flightDate: string;
  areaLabel: string;
  periodLabel: string;
  shift: Shift | '';
  loadedUsername: string;
  importedBy: string;
  status: BatchStatus;
  totalRows: number;
  importedRows: number;
  withConclusion: number;
  withoutConclusion: number;
  lowRisk: number;
  createdAt: string;
  updatedAt: string;
}

export interface EstandarRow {
  id: number;
  batchId: number;
  rowIndex: number;
  passengerId: number | null;
  flightId: number | null;
  fields: Record<string, string>;
  loadedBy: string;
  loadedUsername: string;
}

export interface EstandarPrecargaRow {
  passengerId: number | null;
  flightId: number | null;
  fields: Record<string, string>;
  errors: string[];
  saved: boolean;
  savedBy: string;
}

export interface EstandarPrecarga {
  total: number;
  truncated: boolean;
  missingDocs: number;
  enrichedDocs: number;
  batchId: number | null;
  docNote: string;
  flights: { id: number; flightCode: string; origin: string; destination: string; departure: string | null }[];
  rows: EstandarPrecargaRow[];
}
