// Momento operativo de un vuelo (operación, salida o llegada), igual que vuelos/period.py.
import { Flight } from '../../domain/models/flights.model';

export function flightMoment(f: Flight): string | null {
  return f.operationalDate || f.departureTime || f.arrivalTime;
}
