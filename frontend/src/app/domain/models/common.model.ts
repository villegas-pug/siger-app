// Tipos comunes compartidos por todos los módulos.

export type RiskLevel = 'EXTREMO' | 'ALTO' | 'MEDIO' | 'BAJO';
export type LinkLevel = 'PRIORITARIO' | 'RELEVANTE' | 'INFORMATIVO' | 'ALTO' | 'MEDIO' | 'BAJO';

/** Respuesta paginada con el mismo contrato para todas las listas. */
export interface Page<T> {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
  pages: number;
}

export interface LabelN {
  label: string;
  n: number;
}

/** Error estándar del backend (mock y futuro Spring Boot). */
export interface ApiErrorBody {
  ok?: false;
  error: string;
  details?: string[];
  validation?: boolean;
}

export interface OkMessage {
  ok: true;
  message: string;
}
