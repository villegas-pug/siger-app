// Periodo operativo global (barra superior de la v1). Se guarda en localStorage con las mismas claves.
import { Injectable, signal } from '@angular/core';
import { addDays, isValidIsoDate, todayLima } from '../../shared/utils/dates';

const FROM_KEY = 'siger-period-from';
const TO_KEY = 'siger-period-to';

@Injectable({ providedIn: 'root' })
export class PeriodService {
  readonly from = signal(this.read(FROM_KEY, todayLima()));
  readonly to = signal(this.read(TO_KEY, addDays(todayLima(), 1)));

  /** Aplica el periodo. Devuelve un mensaje de error de validación si no es válido (texto de la v1). */
  apply(from: string, to: string): string | null {
    if (!from || !to) return 'Seleccione fecha de inicio y fin.';
    if (!isValidIsoDate(from) || !isValidIsoDate(to)) return 'Seleccione fecha de inicio y fin.';
    if (from > to) return 'El periodo es inválido: la fecha inicial no puede ser mayor que la final.';
    this.from.set(from);
    this.to.set(to);
    this.write(FROM_KEY, from);
    this.write(TO_KEY, to);
    return null;
  }

  reset(): void {
    this.apply(todayLima(), addDays(todayLima(), 1));
  }

  private read(key: string, fallback: string): string {
    try {
      const v = localStorage.getItem(key);
      return v && isValidIsoDate(v) ? v : fallback;
    } catch {
      return fallback;
    }
  }

  private write(key: string, value: string): void {
    try {
      localStorage.setItem(key, value);
    } catch {
      /* sin almacenamiento */
    }
  }
}
