import { riskClass } from '../../domain/rules/score.rules';
import { fold } from '../utils/text';

type Tone = 'extreme' | 'high' | 'medium' | 'low' | 'info' | 'teal' | 'gray' | 'indigo';
export type BadgeKind = 'risk' | 'status' | 'result' | 'type' | 'alert';
type BadgeAppearance = readonly [icon: string, tone: Tone, label?: string];

const RISK: Record<string, BadgeAppearance> = {
  extreme: ['crisis_alert', 'extreme'],
  high: ['warning', 'high'],
  medium: ['visibility', 'medium'],
  low: ['shield', 'low'],
  gray: ['help', 'gray'],
};

const STATUS: Record<string, BadgeAppearance> = {
  'EN OPERACION': ['flight', 'teal', 'En operación'],
  PROGRAMADO: ['schedule', 'info', 'Programado'],
  COMPLETADO: ['task_alt', 'low', 'Completado'],
  BORRADOR: ['edit_note', 'medium', 'Borrador'],
  EMITIDA: ['description', 'info', 'Emitida'],
  COMPLETA: ['task_alt', 'low', 'Completa'],
  REGISTRADO: ['how_to_reg', 'info', 'Registrado'],
  ANULADO: ['block', 'gray', 'Anulado'],
  ACTIVO: ['check_circle', 'low', 'Activo'],
  INACTIVO: ['person_off', 'gray', 'Inactivo'],
  PROCESADO: ['task_alt', 'low', 'Procesado'],
  PARCIAL: ['pending', 'medium', 'Parcial'],
  ERROR: ['error', 'extreme', 'Error'],
  VALIDADA: ['fact_check', 'teal', 'Validada'],
  GUARDADA: ['task_alt', 'low', 'Guardada'],
  PENDIENTE: ['schedule', 'gray', 'Pendiente'],
  'SIN DATOS': ['help', 'gray', 'Sin datos'],
};

const RESULT: Record<string, BadgeAppearance> = {
  AUTORIZADO: ['check_circle', 'low', 'Autorizado'],
  AUTENTICO: ['verified', 'low', 'Auténtico'],
  FALSO: ['cancel', 'extreme', 'Falso'],
  SOSPECHOSO: ['warning', 'high', 'Sospechoso'],
  INADMISIBLE: ['block', 'extreme', 'Inadmisible'],
  RETENIDO: ['pause_circle', 'high', 'Retenido'],
  INVESTIGACION: ['search', 'medium', 'Investigación'],
  'PERSONA DE RIESGO': ['gpp_maybe', 'high', 'Persona de riesgo'],
  'PERSONA SIN RIESGO': ['verified_user', 'low', 'Persona sin riesgo'],
  'INGRESO/SALIDA AUTORIZADA': ['check_circle', 'low'],
  'REEMBARQUE / INADMISIBLE': ['block', 'extreme'],
  'RETENCION PREVENTIVA / PUESTO A DISPOSICION': ['pause_circle', 'high'],
  'INVESTIGACION COMPLEMENTARIA': ['search', 'medium'],
  'CON RIESGO': ['gpp_maybe', 'high', 'Con riesgo'],
  'SIN RIESGO': ['verified_user', 'low', 'Sin riesgo'],
  'NO DETERMINADO': ['help', 'gray', 'No determinado'],
  'SIN RESULTADO': ['help', 'gray', 'Sin resultado'],
  PENDIENTE: STATUS['PENDIENTE'],
  OTRO: ['more_horiz', 'gray', 'Otro'],
};

const TYPES: Record<string, BadgeAppearance> = {
  LLEGADA: ['flight_land', 'info', 'Llegada'],
  ENTRADA: ['flight_land', 'info', 'Entrada'],
  SALIDA: ['flight_takeoff', 'info', 'Salida'],
  TRANSITO: ['connecting_airports', 'info', 'Tránsito'],
  PASAJERO: ['person', 'info', 'Pasajero'],
  TRIPULANTE: ['badge', 'info', 'Tripulante'],
  PASAPORTE: ['book', 'info', 'Pasaporte'],
  DNI: ['badge', 'info', 'DNI'],
  CE: ['badge', 'info', 'CE'],
  PTP: ['badge', 'info', 'PTP'],
  CIP: ['badge', 'info', 'CIP'],
  CARNET: ['badge', 'info', 'Carnet'],
  CEDULA: ['badge', 'info', 'Cédula'],
  'CARNET DE RESIDENCIA': ['badge', 'info', 'Carnet de residencia'],
  VISA: ['assignment_ind', 'info', 'Visa'],
  HIT: ['crisis_alert', 'extreme', 'Hit'],
  INADMITIDOS: ['block', 'extreme', 'Inadmitidos'],
  COORDINACION: ['handshake', 'info', 'Coordinación'],
  'PERSONA DE RIESGO': RESULT['PERSONA DE RIESGO'],
  OTRO: RESULT['OTRO'],
  OTROS: ['more_horiz', 'gray', 'Otros'],
  TELEFONO: ['call', 'info', 'Teléfono'],
  CORREO: ['mail', 'info', 'Correo'],
  CONTACTO_TELEFONO: ['call', 'info', 'Teléfono PNR compartido'],
  CONTACTO_CORREO: ['mail', 'info', 'Correo PNR compartido'],
  RUTA_RECURRENTE: ['route', 'info', 'Ruta recurrente (30 días)'],
  VIAJES_COINCIDENTES: ['group', 'info', 'Viajes coincidentes'],
  SIM_ANULACION: ['event_busy', 'info', 'Movimiento migratorio anulado SIM'],
};

const TYPE_ALIASES: Record<string, string> = {
  'TELEFONO PNR COMPARTIDO': 'CONTACTO_TELEFONO',
  'CORREO PNR COMPARTIDO': 'CONTACTO_CORREO',
  'RUTA RECURRENTE (30 DIAS)': 'RUTA_RECURRENTE',
  'VIAJES COINCIDENTES': 'VIAJES_COINCIDENTES',
  'MOVIMIENTO MIGRATORIO ANULADO SIM': 'SIM_ANULACION',
  PAX: 'PASAJERO',
  CREW: 'TRIPULANTE',
};

const ALERTS: Record<string, BadgeAppearance> = {
  RIESGO: ['warning', 'high', 'Riesgo'],
  MEDIO: ['visibility', 'medium', 'Riesgo medio'],
  SYNC: ['sync_problem', 'extreme', 'Sincronización'],
  PNR: ['contact_page', 'medium'],
  SIM: ['flag', 'info'],
};

export function resultTone(value: string): Tone {
  return RESULT[fold(value)]?.[1] ?? 'gray';
}

export function riskTone(value: string): Tone {
  const key = fold(value);
  if (key === 'CON RIESGO' || (key.includes('ALTO') && key.includes('EXTREMO'))) return 'high';
  if (key === 'SIN RIESGO') return 'low';
  return RISK[riskClass(key.replace(/^RIESGO /, ''))][1];
}

export function badgeAppearance(kind: BadgeKind, value: string | null | undefined, label?: string) {
  const key = fold(value);
  let appearance: BadgeAppearance | undefined;
  switch (kind) {
    case 'risk': appearance = RISK[riskTone(key)]; break;
    case 'status': appearance = STATUS[key]; break;
    case 'result': appearance = RESULT[key] ?? RISK[riskTone(key)]; break;
    case 'type': appearance = TYPES[TYPE_ALIASES[key] ?? key]; break;
    case 'alert': appearance = ALERTS[key]; break;
  }
  const [icon, tone, display] = appearance ?? ['label', 'gray'];
  return { icon, tone, label: label || display || value?.trim() || 'Sin dato' };
}
