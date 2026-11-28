// Consolidación de correos y teléfonos por documento (réplica de apps/vuelos/contacts.py:72-192).
import { ContactHistoryRow, Passenger } from '../../domain/models/flights.model';
import { fmtDateTime } from '../../shared/utils/dates';
import { MockData } from '../db/mock-db';

const INVALID_DOCS = new Set(['S/N', 'SN', '-', 'N/A', 'NA', 'SIN DOCUMENTO', 'SINDATO', '']);

function splitBlob(v: string): string[] {
  return (v || '').split('|').map((s) => s.trim()).filter(Boolean);
}

export function consolidateContacts(data: MockData, p: Passenger): { emails: string[]; phones: string[]; history: ContactHistoryRow[] } {
  const doc = (p.documentNumber || '').toUpperCase();
  const related = INVALID_DOCS.has(doc) ? [p] : data.passengers.filter((x) => x.documentNumber.toUpperCase() === doc);
  const ids = new Set(related.map((x) => x.id));
  const flights = new Map(data.flights.map((f) => [f.id, f]));
  const history: ContactHistoryRow[] = [];
  const emails = new Map<string, string>();
  const phones = new Map<string, string>();
  const addEmail = (e: string) => {
    if (e.includes('@') && !emails.has(e.toLowerCase())) emails.set(e.toLowerCase(), e);
  };
  const addPhone = (ph: string) => {
    const digits = ph.replace(/\D/g, '');
    if (digits.length >= 6 && !phones.has(digits)) phones.set(digits, ph);
  };
  for (const r of related) {
    const f = r.flightId ? flights.get(r.flightId) : undefined;
    const route = f ? `${f.originCode}-${f.destinationCode}` : '';
    for (const e of splitBlob(r.email)) {
      addEmail(e);
      history.push({ type: 'CORREO', value: e, pnr: r.pnr, flight: f?.flightCode ?? '', route, date: fmtDateTime(f?.operationalDate), source: 'Reserva' });
    }
    for (const ph of splitBlob(r.phone)) {
      addPhone(ph);
      history.push({ type: 'TELEFONO', value: ph, pnr: r.pnr, flight: f?.flightCode ?? '', route, date: fmtDateTime(f?.operationalDate), source: 'Reserva' });
    }
  }
  for (const c of data.contacts) {
    if (!ids.has(c.passengerId)) continue;
    const f = flights.get(c.flightId);
    if (c.contactType === 'CORREO') addEmail(c.contactValue);
    else addPhone(c.contactValue);
    history.push({ type: c.contactType, value: c.contactValue, pnr: c.recordLocator, flight: f?.flightCode ?? '', route: f ? `${f.originCode}-${f.destinationCode}` : '', date: fmtDateTime(c.operationalDate), source: 'PNR' });
  }
  for (const rc of data.cases) {
    if (!(rc.caseType === 'CONTACTO_CORREO' || rc.caseType === 'CONTACTO_TELEFONO')) continue;
    if (!rc.passengerIds.some((id) => ids.has(id))) continue;
    const type = rc.caseType === 'CONTACTO_CORREO' ? 'CORREO' : 'TELEFONO';
    history.push({ type, value: rc.sharedData, pnr: '', flight: '', route: rc.route, date: fmtDateTime(rc.lastDate), source: 'Caso' });
  }
  const seen = new Set<string>();
  const unique = history.filter((h) => {
    const k = `${h.type}|${h.value.toLowerCase()}|${h.pnr}|${h.flight}|${h.source}`;
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
  unique.sort((a, b) => b.date.split(' ')[0].split('/').reverse().join('').localeCompare(a.date.split(' ')[0].split('/').reverse().join('')));
  return { emails: [...emails.values()], phones: [...phones.values()], history: unique };
}
