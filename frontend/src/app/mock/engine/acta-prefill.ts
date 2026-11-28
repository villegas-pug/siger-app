// Precarga del acta desde un pasajero ATSG (acta-digital-wizard.js:applyPassengerRecord + actas/views.py:_passenger_payload).
import { ActaForm } from '../../domain/models/actas.model';
import { ContactHistoryRow, Flight, Passenger } from '../../domain/models/flights.model';
import { ageAt, limaDate, toLocalInput } from '../../shared/utils/dates';

export function passengerPrefill(p: Passenger, f: Flight | null, history: ContactHistoryRow[], emails: string[], phones: string[]): Partial<ActaForm> {
  const lastParts = p.lastName.trim().split(/\s+/).filter(Boolean);
  const op = (f?.operationType ?? '').toUpperCase();
  const fop = (p.formOfPayment || '').toUpperCase();
  const r = p.reservation;
  const age = ageAt(p.birthDate, limaDate());
  return {
    last1: lastParts.shift() ?? '',
    last2: lastParts.join(' '),
    names: [p.firstName, p.middleName].filter(Boolean).join(' '),
    nationality: p.nationality,
    birth: (p.birthDate ?? '').slice(0, 10),
    age: age === null ? '' : String(age),
    sex: p.sex === 'Masculino' ? 'MASCULINO' : p.sex === 'Femenino' ? 'FEMENINO' : '',
    docType: p.documentType.toUpperCase().includes('PAS') ? 'PASAPORTE' : p.documentType.toUpperCase(),
    docNo: p.documentNumber,
    email: emails.join(' | '),
    phone: phones.join(' | '),
    contactHistoryJson: JSON.stringify(history),
    area: op.includes('LLEG') ? 'LLEGADA' : op.includes('SAL') ? 'SALIDA' : 'TRÁNSITO',
    traveler: p.passengerType === 'CREW' ? 'CREW' : 'PAX',
    airline: f?.carrierCode ?? '',
    flight: f ? f.flightCode.slice(f.carrierCode.length) : '',
    etaDate: toLocalInput(f?.arrivalTime),
    etdDate: toLocalInput(f?.departureTime),
    origin: f?.originCode ?? '',
    destination: f?.destinationCode ?? '',
    routeIata: r.routeIata || (f ? `${f.originCode} → ${f.destinationCode}` : ''),
    routeCountry: r.routeCountry,
    seat: p.seat,
    pnrRecord: p.pnr,
    purchase: toLocalInput(p.bookedAt),
    ticketNumbers: r.ticketNumbers,
    agency: r.agencyNames,
    agencyIata: r.agencyIata,
    agencyLocation: [r.agencyCities, r.agencyCountries].filter(Boolean).join(' / '),
    agencyPhone: r.agencyPhones,
    bagCount: String(r.bagCount ?? ''),
    bagTags: r.bagTags,
    bagKilos: r.bagKilos === null ? '' : String(r.bagKilos),
    bagPounds: r.bagPounds === null ? '' : String(r.bagPounds),
    bagLocation: [r.bagCities, r.bagCountries].filter(Boolean).join(' / '),
    payment: fop === 'CASH' ? 'EFECTIVO' : fop.includes('CARD') || fop.includes('CC') ? 'TARJETA' : 'OTRO',
    riskAtsgText: p.riskLevel || '—',
    riskScoreText: String(p.score ?? ''),
    riskAlertText: p.simAlertState ? 'SÍ' : 'PENDIENTE SIM-ALERTA',
    finalRisk: ['ALTO', 'MEDIO', 'BAJO'].includes(p.riskLevel) ? p.riskLevel : p.riskLevel === 'EXTREMO' ? 'ALTO' : '',
    xSystems: `SIM-ALERTA: ${p.simAlertState ? p.simAlertDetail || 'SÍ' : 'PENDIENTE DE INTEGRACIÓN'}.`,
    xAtsg: '',
    justification: '',
  };
}
