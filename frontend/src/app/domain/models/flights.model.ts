// Vuelos, pasajeros, manifiestos, PNR y contactos (apps/vuelos).
import { RiskLevel } from './common.model';

export type OperationType = 'LLEGADA' | 'SALIDA' | 'TRANSITO' | 'OTRO';
export type FlightStatus = 'PROGRAMADO' | 'EN OPERACIÓN' | 'COMPLETADO';
export type Sex = 'Masculino' | 'Femenino' | 'Otro';

export interface Flight {
  id: number;
  atsgId: number;
  flightCode: string;
  airline: string;
  carrierCode: string;
  originCode: string;
  originCity: string;
  originCountry: string;
  destinationCode: string;
  destinationCity: string;
  destinationCountry: string;
  flightDate: string | null;
  departureTime: string | null;
  arrivalTime: string | null;
  operationalDate: string | null;
  operationType: OperationType;
  status: FlightStatus;
  passengerCount: number;
  riskLevel: RiskLevel;
  deleted: boolean;
}

export interface ScoreDetail {
  factors: string[];
  totalScore: number;
  hitCount: number;
  ruleTitle: string;
  atsgCaseTitle: string;
}

export interface ReservationDetails {
  routeIata: string;
  routeCountry: string;
  seat: string;
  ticketNumbers: string;
  agencyNames: string;
  agencyIata: string;
  agencyCities: string;
  agencyCountries: string;
  agencyPhones: string;
  bagCount: number;
  bagTags: string;
  bagKilos: number | null;
  bagPounds: number | null;
  bagCities: string;
  bagCountries: string;
}

export interface Passenger {
  id: number;
  atsgId: number;
  firstName: string;
  middleName: string;
  lastName: string;
  fullName: string;
  passengerType: 'PAX' | 'CREW';
  documentType: string;
  documentNumber: string;
  nationality: string;
  nationalityCode: string;
  birthDate: string | null;
  birthCountry: string;
  residencyCountry: string;
  sex: Sex;
  ageAtTravel: number | null;
  embarkation: string;
  debarkation: string;
  flightId: number | null;
  pnr: string;
  seat: string;
  email: string;
  phone: string;
  formOfPayment: string;
  bookedAt: string | null;
  isOneWay: boolean | null;
  ingresosPeru30d: number;
  bagCount: number;
  ticketCount: number;
  reservation: ReservationDetails;
  riskLevel: RiskLevel;
  score: number;
  scoreDetail: ScoreDetail;
  simQuality: string;
  simAlertState: boolean;
  simAlertDetail: string;
}

export interface PassengerManifest {
  id: number;
  passengerId: number;
  flightId: number;
  seat: string;
  pnr: string;
  operationalDate: string | null;
  score: number;
  riskLevel: RiskLevel;
}

export interface PnrRecord {
  id: number;
  recordLocator: string;
  bookedAt: string | null;
  departureDate: string | null;
  formOfPayment: string;
  passengerIds: number[];
  flightIds: number[];
}

export interface PnrContact {
  id: number;
  contactType: 'TELEFONO' | 'CORREO';
  contactValue: string;
  passengerId: number;
  flightId: number;
  recordLocator: string;
  operationalDate: string | null;
}

export interface ContactHistoryRow {
  type: 'CORREO' | 'TELEFONO';
  value: string;
  pnr: string;
  flight: string;
  route: string;
  date: string;
  source: 'Reserva' | 'PNR' | 'Caso';
}

/** Fila de la lista de vuelos (con índice absoluto). */
export type FlightRow = Flight;

export interface FlightDetail {
  flight: Flight;
  passengers: (Pick<Passenger, 'id' | 'fullName' | 'documentType' | 'documentNumber' | 'nationality' | 'riskLevel' | 'score'> & {
    seat: string;
    pnr: string;
  })[];
}

export interface PassengerRow {
  id: number;
  fullName: string;
  documentType: string;
  documentNumber: string;
  nationality: string;
  flightCode: string;
  pnr: string;
  seat: string;
  riskLevel: RiskLevel;
  score: number;
}

export interface PassengerCard {
  passenger: Passenger;
  flight: Flight | null;
}

export interface PassengerFicha extends PassengerCard {
  factors: string[];
}

export interface ItineraryRow {
  passengerId: number;
  flightCode: string;
  route: string;
  operationalDate: string | null;
  seat: string;
  pnr: string;
  score: number;
  riskLevel: RiskLevel;
}

export interface PassengerSummary {
  passenger: Passenger;
  flight: Flight | null;
  riskLevel: RiskLevel | 'PENDIENTE';
  scoreValue: number | null;
  scoreDesc: string;
  scoreBar: number;
  factors: string[];
  emails: string[];
  phones: string[];
  contactHistory: ContactHistoryRow[];
  itinerary: ItineraryRow[];
  pnr: PnrRecord | null;
}

/** Resultados de la búsqueda global (`/api/search`). */
export interface SearchPassengerHit {
  id: number;
  fullName: string;
  documentNumber: string;
  documentType: string;
  pnr: string;
  nationality: string;
  riskLevel: RiskLevel;
  score: number;
  flightCode: string;
  route: string;
  match: string;
}

export interface SearchFlightHit {
  id: number;
  flightCode: string;
  airline: string;
  origin: string;
  destination: string;
  originCity: string;
  destinationCity: string;
  riskLevel: RiskLevel;
  passengerCount: number;
  departureTime: string | null;
  match: string;
}

export interface SearchResponse {
  query: string;
  passengers: SearchPassengerHit[];
  flights: SearchFlightHit[];
  passengerTotal: number;
  flightTotal: number;
}

export interface Airport {
  code: string;
  name: string;
  city: string;
  country: string;
  lat: number;
  lng: number;
}

export interface LiveArrival {
  id: number;
  flight: string;
  airline: string;
  carrier: string;
  origin: string;
  originName: string;
  originCountry: string;
  destination: 'LIM';
  operation: OperationType;
  status: FlightStatus;
  risk: RiskLevel;
  scope: 'internacional' | 'nacional';
  passengers: number;
  eta: string | null;
  etd: string | null;
  minutesToLanding: number | null;
  progress: number;
  lat: number;
  lng: number;
  heading: number;
  originLat: number;
  originLng: number;
  destLat: number;
  destLng: number;
}

export interface LiveArrivalsResponse {
  ok: true;
  generatedAt: string;
  scope: 'internacional' | 'nacional';
  hub: Airport;
  limit: number;
  count: number;
  counts: { internacional: number; nacional: number };
  stats: { flights: number; passengers: number; highRisk: number; inOperation: number };
  flights: LiveArrival[];
}
