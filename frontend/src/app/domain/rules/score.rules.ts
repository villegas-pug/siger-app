// Motor de score SIGER "criterios v3.3.53" (réplica de apps/riesgo/services.py:69-139).
import { RiskLevel } from '../models/common.model';
import { dateOf, diffDays } from '../../shared/utils/dates';

export const NATIONALITIES_HIGH_RISK = new Set(['CO', 'COL', 'EC', 'ECU', 'DO', 'DOM', 'BO', 'BOL', 'MX', 'MEX']);
export const CARRIERS_HIGH_RISK = ['LA', 'AV', 'CM', 'DM', 'H2', 'JA'];
export const CARRIERS_MEDIUM_RISK = ['AF', 'EB', 'IB', 'KL', 'PU', 'UX'];

export interface ScoreInput {
  ingresos30d: number;
  nationalityCode: string;
  nationality: string;
  flightPassengerCount: number | null;
  formOfPayment: string;
  pnr: string;
  operationalDate: string | null;
  bookedAt: string | null;
  age: number | null;
  isOneWay: boolean | null;
  hasAtsgHit: boolean;
  simAlertState: boolean;
  carrier: string | null;
}

export interface ScoreResult {
  total: number;
  level: RiskLevel;
  factors: string[];
}

/** services.py:36-41 — ≥9 ALTO, ≥5 MEDIO, si no BAJO. Nunca produce EXTREMO. */
export function riskLevelForScore(total: number): RiskLevel {
  if (total >= 9) return 'ALTO';
  if (total >= 5) return 'MEDIO';
  return 'BAJO';
}

export function scorePassenger(p: ScoreInput): ScoreResult {
  const factors: string[] = [];
  let total = 0;

  if (p.ingresos30d === 1) {
    total += 2;
    factors.push('Frecuencia de ingresos a Perú en 30 días (+2)');
  } else if (p.ingresos30d >= 2) {
    total += 1;
    factors.push(`Frecuencia de ingresos a Perú en 30 días (+1, total ${p.ingresos30d})`);
  }

  const nat = (p.nationalityCode || p.nationality || '').toUpperCase().trim();
  if (NATIONALITIES_HIGH_RISK.has(nat)) {
    total += 2;
    factors.push(`Nacionalidad de riesgo (${nat}) (+2)`);
  }

  if (p.flightPassengerCount !== null) {
    if (p.flightPassengerCount === 1) {
      total += 2;
      factors.push('Viaja solo (+2)');
    } else if (p.flightPassengerCount >= 2) {
      total += 1;
      factors.push('Viaja acompañado (+1)');
    }
  }

  const payment = (p.formOfPayment || p.pnr || '').toUpperCase();
  if (payment.includes('CASH') || payment.includes('EFECTIVO')) {
    total += 2;
    factors.push('Pago efectivo (+2)');
  }

  const op = dateOf(p.operationalDate);
  const booked = dateOf(p.bookedAt);
  if (op && booked) {
    const delta = diffDays(booked, op);
    if (delta === 0) {
      total += 3;
      factors.push('Reserva el mismo día (+3)');
    } else if (delta >= 1 && delta <= 7) {
      total += 2;
      factors.push('Reserva reciente (+2)');
    } else if (delta >= 8 && delta <= 30) {
      total += 1;
      factors.push('Reserva 8-30 días (+1)');
    }
  }

  // models.py:145-154 — edad desconocida se asume 30.
  const age = p.age ?? 30;
  if (age && age >= 18 && age <= 40) {
    total += 1;
    factors.push(`Edad ${age} años (rango 18-40) (+1)`);
  }

  if (p.isOneWay) {
    total += 2;
    factors.push('Sin retorno / OneWay (+2)');
  }

  if (p.hasAtsgHit || p.simAlertState) {
    total += 9;
    factors.push('Hit de regla ATSG / Alerta (+9)');
  }

  if (p.carrier !== null) {
    const carrier = p.carrier.toUpperCase().trim();
    const matches = (list: string[]) => list.some((c) => c === carrier || carrier.startsWith(c));
    if (carrier && matches(CARRIERS_HIGH_RISK)) {
      total += 2;
      factors.push(`Aerolínea de interés (${carrier}) (+2)`);
    } else if (carrier && matches(CARRIERS_MEDIUM_RISK)) {
      total += 1;
      factors.push(`Aerolínea de transmisión PNR (${carrier}) (+1)`);
    }
  }

  return { total, level: riskLevelForScore(total), factors };
}

/** Rango de color/orden de un nivel (siger-sortable-tables.js). */
export const RISK_RANK: Record<string, number> = {
  EXTREMO: 5, PRIORITARIO: 5, ALTO: 4, RELEVANTE: 3, MEDIO: 2, INFORMATIVO: 1, BAJO: 0,
};

/** Clase visual de un nivel; EXTREMO usa el color extremo (DEV-04). */
export function riskClass(level: string | null | undefined): string {
  switch ((level || '').toUpperCase()) {
    case 'EXTREMO':
    case 'PRIORITARIO':
      return 'extreme';
    case 'ALTO':
      return 'high';
    case 'MEDIO':
    case 'RELEVANTE':
      return 'medium';
    case 'BAJO':
    case 'INFORMATIVO':
      return 'low';
    default:
      return 'gray';
  }
}

/** Texto del score en el resumen del pasajero (vuelos/views.py:256-302). */
export function scoreDescription(score: number | null, level: string): string {
  if (score === null) return 'El pasajero todavía no dispone de SCORE ATSG.';
  if (score >= 9 || level === 'ALTO' || level === 'EXTREMO') return 'Revisión prioritaria: PuntajeTotal ATSG mayor o igual a 9.';
  if (score >= 5 || level === 'MEDIO') return 'Revisión recomendada: PuntajeTotal ATSG entre 5 y 8.';
  return 'Riesgo bajo: PuntajeTotal ATSG menor a 5.';
}
