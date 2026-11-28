// Reglas del Acta Digital PS (apps/actas: views.py, models.py, document.py, corrections.py; acta-digital-wizard.js).
import { ActaCorrectionChange, ActaForm, ActaFormKey, ActaWorkflow, FinalResult, Impediment } from '../models/actas.model';
import { compactDate } from '../../shared/utils/dates';
import { collapse, hex } from '../../shared/utils/text';

export const ART_LABELS: Record<string, string> = {
  '48.1.a': '48.1.a — Salida obligatoria o expulsión cuyo plazo no se ha cumplido',
  '48.1.b': '48.1.b — Peligro o amenaza para la seguridad, orden público, derechos o relaciones internacionales',
  '48.1.c': '48.1.c — Inclusión en listas de sanciones de las Naciones Unidas con impedimento de entrada o tránsito',
  '48.1.d': '48.1.d — Prófugo de la justicia por delitos comunes o graves',
  '48.1.e': '48.1.e — Información falsa o documentos falsos, adulterados o fraguados',
  '48.1.f': '48.1.f — Evasión del control migratorio o ingreso por lugar no habilitado',
  '48.1.g': '48.1.g — No justificar sus actividades en el Perú durante el control migratorio',
  '48.1.h': '48.1.h — Carecer de boleto de retorno cuando corresponda',
  '48.1.i': '48.1.i — No contar con el visado requerido, de corresponder',
  '48.2.a': '48.2.a — No cumplir las exigencias de ingreso establecidas en la legislación vigente',
  '48.2.b': '48.2.b — Riesgo para la salud pública determinado por la autoridad sanitaria',
  '48.2.c': '48.2.c — Información de inteligencia que califica a la persona como riesgosa para la seguridad nacional',
  '48.2.d': '48.2.d — Multa migratoria impuesta y no cancelada',
  '49.1': '49.1 — No portar el documento de viaje o intentar salir con uno distinto al utilizado para ingresar, salvo las excepciones previstas en el Reglamento.',
  '49.2': '49.2 — Registrar un impedimento de salida u orden de captura dispuesto por la autoridad judicial competente.',
  '49.3': '49.3 — Razones de sanidad.',
  '49.4': '49.4 — Incumplir las disposiciones del Decreto Legislativo de Migraciones y su Reglamento.',
};

export const ART_GROUPS: { label: string; codes: string[] }[] = [
  { label: '48.1 — MIGRACIONES impide el ingreso', codes: ['48.1.a', '48.1.b', '48.1.c', '48.1.d', '48.1.e', '48.1.f', '48.1.g', '48.1.h', '48.1.i'] },
  { label: '48.2 — MIGRACIONES puede impedir el ingreso', codes: ['48.2.a', '48.2.b', '48.2.c', '48.2.d'] },
  { label: '49 — Impedimentos de salida', codes: ['49.1', '49.2', '49.3', '49.4'] },
];

export const MAX_IMPEDIMENTS = 12;
export const OFFICIAL_FLOOR_2026 = 3238;
export const OFFICIAL_DELETABLE_THROUGH_2026 = 3153;
export const OFFICIAL_RE = /^(\d+)-(\d{4})-APIS-MIGRACIONES$/;
export const DEFAULT_LOCATION = 'Aeropuerto Internacional Jorge Chávez - Sala de Gestión de Riesgo';

export const FINAL_RESULT_LABELS: Record<FinalResult, string> = {
  AUTORIZADO: 'Ingreso/Salida Autorizada',
  INADMISIBLE: 'Reembarque / Inadmisible',
  RETENIDO: 'Retención Preventiva / Puesto a Disposición',
  INVESTIGACION: 'Investigación Complementaria',
  'PERSONA DE RIESGO': 'Persona de Riesgo',
  'PERSONA SIN RIESGO': 'Persona Sin Riesgo',
};

export const ACTA_FORM_KEYS: ActaFormKey[] = [
  'actaNo', 'date', 'time', 'status', 'area', 'operator', 'inspector', 'inspectorModule', 'operationalGroup', 'shift', 'traveler',
  'names', 'last1', 'last2', 'birth', 'age', 'sex', 'civil', 'nationality', 'nationality2', 'docType', 'docNo',
  'email', 'emailManifest', 'phone', 'contactHistoryJson',
  'airline', 'flight', 'etaDate', 'etdDate', 'origin', 'destination', 'routeIata', 'routeCountry', 'seat', 'pnrRecord', 'purchase',
  'ticketNumbers', 'agency', 'agencyIata', 'agencyLocation', 'agencyPhone', 'buyer', 'payment', 'cost', 'bagCount', 'bagTags',
  'bagKilos', 'bagPounds', 'bagLocation',
  'reason', 'reasonDetail', 'stay', 'city', 'address', 'occupation', 'company', 'income', 'fundType', 'fundAmount', 'currency',
  'returnTicket', 'returnDate', 'atsgReturn',
  'resides', 'resType', 'resDate', 'traveled', 'prevCountry', 'prevDate', 'refused', 'refCountry', 'refDate', 'refReason',
  'accompanied', 'compName', 'compNat', 'compRel', 'compHow', 'family',
  'hasBg', 'bgCountry', 'bgType', 'bgStatus', 'bgReason',
  'xPassenger', 'xPcm', 'xSystems', 'xAtsg', 'xAtenas', 'xOpen', 'xSocial', 'xOperator',
  'riskAtsgText', 'riskScoreText', 'riskAlertText', 'finalRisk', 'justification',
  'apiResult', 'request', 'impedimentsJson', 'artCause', 'legal', 'validacionAdmitido', 'observaciones', 'recommendation',
  'signApiName', 'signPcmName', 'inspectorConfirm', 'inspectorModuleConfirm',
];

/** Valores iniciales de los selects que no tienen opción vacía en la v1. */
const SELECT_DEFAULTS: Partial<ActaForm> = {
  area: 'LLEGADA', traveler: 'PAX', civil: 'SOLTERO', payment: 'TARJETA', reason: 'TURISMO', fundType: 'EFECTIVO',
  returnTicket: 'SI', resides: 'NO', traveled: 'NO', refused: 'NO', accompanied: 'NO', hasBg: 'NO', bgStatus: 'VIGENTE',
  finalRisk: 'ALTO', request: 'ESCRITORIO',
};

export function emptyActaForm(today: string, time: string, opts: { blank?: boolean } = {}): ActaForm {
  const f = Object.fromEntries(ACTA_FORM_KEYS.map((k) => [k, ''])) as unknown as ActaForm;
  f.actaNo = 'PENDIENTE';
  f.date = today;
  f.time = time;
  f.status = 'BORRADOR';
  if (!opts.blank) Object.assign(f, SELECT_DEFAULTS);
  return f;
}

export function newDraftId(today: string, rnd: () => number = Math.random): string {
  return `BOR-${compactDate(today)}-${hex(6, rnd)}`;
}

export function newValidationCode(rnd: () => number = Math.random): string {
  return `QR-MIGRA-${hex(8, rnd)}`;
}

export function officialNumber(seq: number, year: number): string {
  return `${String(seq).padStart(7, '0')}-${year}-APIS-MIGRACIONES`;
}

export function nextOfficialSequence(last: number, year: number): number {
  const floor = year === 2026 ? OFFICIAL_FLOOR_2026 : 0;
  return Math.max(last, floor) + 1;
}

/** views.py:805-832 */
export function normalizeOfficialNumber(raw: string, defaultYear: number): { value: string | null; error: string | null } {
  const text = collapse(raw).toUpperCase();
  if (!text) return { value: null, error: 'Ingrese el número correlativo del acta.' };
  let year = defaultYear;
  let seq: number;
  const full = text.match(OFFICIAL_RE);
  if (full) {
    seq = +full[1];
    year = +full[2];
  } else if (/^\d+$/.test(text)) {
    seq = +text;
  } else {
    const loose = text.match(/^(\d+)[\s\-/]+(\d{4})(?:[\s\-/]+APIS[\s\-/]*MIGRACIONES)?$/);
    if (!loose) {
      return { value: null, error: `Formato inválido. Use el correlativo (ej. 3239) o el número completo (ej. 0003239-${year}-APIS-MIGRACIONES).` };
    }
    seq = +loose[1];
    year = +loose[2];
  }
  if (seq < 1) return { value: null, error: 'El correlativo debe ser un número entero mayor a cero.' };
  if (year < 2000 || year > 2100) return { value: null, error: 'El año del acta no es válido.' };
  return { value: officialNumber(seq, year), error: null };
}

/** views.py:745-756 */
export function purgeKind(status: string, actaNumber: string): 'borrador' | 'antigua' | null {
  if ((status || '').toUpperCase() === 'BORRADOR') return 'borrador';
  const m = (actaNumber || '').trim().match(OFFICIAL_RE);
  if (!m) return 'antigua';
  if (+m[2] === 2026 && +m[1] <= OFFICIAL_DELETABLE_THROUGH_2026) return 'antigua';
  return null;
}

export function workflowOf(status: string, signed: boolean, evidence: number): ActaWorkflow {
  if (status === 'BORRADOR') return 'BORRADOR';
  return signed && evidence > 0 ? 'COMPLETA' : 'EMITIDA';
}

export function workflowLabel(w: ActaWorkflow): '1. BORRADOR' | '2. EMITIDA' | '3. COMPLETA' {
  return w === 'BORRADOR' ? '1. BORRADOR' : w === 'COMPLETA' ? '3. COMPLETA' : '2. EMITIDA';
}

/** models.py:105-117 */
export function expedienteLabel(status: string, signed: boolean, count: number): string {
  const s = count !== 1 ? 's' : '';
  if (status === 'BORRADOR') return 'Editable · sin anexos';
  if (signed && count) return `COMPLETA · ${count} evidencia${s}`;
  if (signed) return 'Firmada · falta evidencia';
  if (count) return `Sin firma · ${count} evidencia${s}`;
  return 'Emitida · pendiente anexos';
}

/** excel_final.py:288-296 */
export function actaFinalReadiness(status: string, signed: boolean, count: number): string | null {
  if (status !== 'EMITIDA') return 'El acta debe estar EMITIDA con su código oficial.';
  if (!signed) return 'Debe cargar primero el acta firmada (sello de recepción en PDF).';
  if (count < 1) return 'Debe cargar al menos una evidencia o fotografía.';
  return null;
}

/** acta-digital-wizard.js:668-673 */
export function normalizeAdmitido(raw: string): '' | 'ADMITIDO' | 'NO ADMITIDO' {
  const v = String(raw || '').trim().toUpperCase();
  if (['ADMITIDO', 'ADMITIDA', 'SI', 'SÍ', 'YES', 'ADMISION', 'ADMISIÓN'].includes(v)) return 'ADMITIDO';
  if (['NO ADMITIDO', 'NO ADMITIDA', 'NO', 'INADMISION', 'INADMISIÓN', 'NO ADMISION', 'NO ADMISIÓN'].includes(v)) return 'NO ADMITIDO';
  return '';
}

export function recommendationFor(admitido: string): string {
  const v = normalizeAdmitido(admitido);
  return v === 'ADMITIDO' ? 'ADMISIÓN' : v === 'NO ADMITIDO' ? 'INADMISIÓN' : '';
}

export function parseImpediments(form: Pick<ActaForm, 'impedimentsJson' | 'artCause' | 'legal'>): Impediment[] {
  try {
    const parsed = JSON.parse(form.impedimentsJson || '[]');
    if (Array.isArray(parsed) && parsed.length) {
      return parsed
        .filter((x) => x && typeof x.code === 'string' && x.code)
        .map((x) => ({ code: x.code, label: x.label || ART_LABELS[x.code] || x.code }));
    }
  } catch {
    /* compatibilidad: artCause */
  }
  const codes = String(form.artCause || '').split(/[;|]/).map((c) => c.trim()).filter(Boolean);
  const legal = String(form.legal || '').split('\n').map((l) => l.trim()).filter(Boolean);
  return codes.map((code, i) => ({ code, label: legal[i] && legal[i] !== code ? legal[i] : ART_LABELS[code] || code }));
}

export function serializeImpediments(list: Impediment[]): Pick<ActaForm, 'impedimentsJson' | 'artCause' | 'legal'> {
  const clean = list.filter((i) => i.code);
  return {
    impedimentsJson: JSON.stringify(clean.map((i) => ({ code: i.code, label: ART_LABELS[i.code] || i.label }))),
    artCause: clean.map((i) => i.code).join('; '),
    legal: clean.map((i) => ART_LABELS[i.code] || i.label).join('\n'),
  };
}

/** document.py:140-176 — texto del punto 4. */
export function conclusionHallazgo(form: ActaForm, blank: boolean): string {
  const apiResult = (form.apiResult || '').trim();
  if (blank && !apiResult) return 'SIN REGISTRO';
  if (apiResult !== 'PERSONA DE RIESGO') return 'SIN HALLAZGO';
  const motives = (form.justification || '').trim().toUpperCase();
  const entries = parseImpediments(form);
  if (!entries.length) return motives || 'CON HALLAZGO';
  const labels: string[] = [];
  const codes: string[] = [];
  for (const e of entries) {
    const text = (e.label || ART_LABELS[e.code] || e.code).trim();
    if (text && !labels.includes(text)) labels.push(text);
    if (e.code) codes.push(e.code);
  }
  const has48 = codes.some((c) => c.startsWith('48'));
  const has49 = codes.some((c) => c.startsWith('49'));
  const measure = has48 && !has49
    ? 'SE SUGIERE LA INADMISIÓN AL AMPARO DEL ARTÍCULO 48° DEL DECRETO LEGISLATIVO N.° 1350'
    : has49 && !has48
      ? 'SE SUGIERE EL IMPEDIMENTO DE SALIDA AL AMPARO DEL ARTÍCULO 49° DEL DECRETO LEGISLATIVO N.° 1350'
      : 'SE SUGIERE LA MEDIDA MIGRATORIA QUE CORRESPONDA AL AMPARO DE LOS ARTÍCULOS 48° Y 49° DEL DECRETO LEGISLATIVO N.° 1350';
  const lead = `${measure}, ${labels.length > 1 ? 'INCISOS' : 'INCISO'} ${labels.join('; ')}`;
  return motives ? `${lead}, EN ATENCIÓN A QUE ${motives}` : lead;
}

// ---------- Validación de emisión (acta-digital-wizard.js:648-728) ----------

export const MANDATORY_BASE: [ActaFormKey, string][] = [
  ['area', 'Área'], ['operator', 'Operador API'], ['operationalGroup', 'Grupo Operativo'], ['shift', 'Turno'], ['traveler', 'Tipo de viajero'],
  ['names', 'Nombres'], ['last1', 'Primer apellido'], ['nationality', 'Nacionalidad'],
  ['docType', 'Tipo de documento'], ['docNo', 'Número de documento'],
  ['flight', 'Número de vuelo'], ['origin', 'Origen'], ['destination', 'Destino'],
  ['reason', 'Motivo del viaje'], ['reasonDetail', 'Detalle del motivo'], ['stay', 'Tiempo de permanencia'],
  ['address', 'Dirección de alojamiento'], ['occupation', 'Profesión / ocupación'],
  ['fundAmount', 'Monto total de bolsa de viaje'], ['finalRisk', 'Riesgo final'], ['justification', 'Motivos del riesgo'],
  ['apiResult', 'Resultado del perfilamiento'], ['request', 'Solicitud de perfilamiento'], ['validacionAdmitido', 'Validación admitido'],
];

const CONDITIONAL: [ActaFormKey, string, [ActaFormKey, string][]][] = [
  ['returnTicket', 'SI', [['returnDate', 'Fecha de retorno']]],
  ['resides', 'SI', [['resType', 'Tipo de residencia / calidad migratoria']]],
  ['traveled', 'SI', [['prevCountry', 'País del viaje anterior'], ['prevDate', 'Fecha aproximada del viaje anterior']]],
  ['refused', 'SI', [['refCountry', 'País de inadmisión'], ['refReason', 'Motivo de inadmisión']]],
  ['accompanied', 'SI', [['compName', 'Nombre del acompañante'], ['compNat', 'Nacionalidad del acompañante'], ['compRel', 'Parentesco']]],
  ['hasBg', 'SI', [['bgCountry', 'País de antecedentes'], ['bgType', 'Tipo de antecedente'], ['bgReason', 'Motivo del antecedente']]],
];

export interface ActaValidation {
  ok: boolean;
  fieldErrors: Partial<Record<ActaFormKey, string>>;
  labels: string[];
  summary: string;
}

export function validateActaForIssue(f: ActaForm, blank: boolean): ActaValidation {
  const fieldErrors: Partial<Record<ActaFormKey, string>> = {};
  const labels: string[] = [];
  const v = (k: ActaFormKey) => String(f[k] ?? '').trim();
  const mark = (k: ActaFormKey, label: string, msg: string) => {
    labels.push(label);
    if (!fieldErrors[k]) fieldErrors[k] = msg;
  };
  if (blank) return { ok: true, fieldErrors, labels, summary: '' };
  for (const [k, label] of MANDATORY_BASE) if (!v(k)) mark(k, label, 'Campo obligatorio');
  const transit = v('area') === 'TRÁNSITO';
  if (!transit) {
    if (!v('inspector')) mark('inspector', 'Inspector PCM - Control Secundario', 'Obligatorio para llegada o salida');
    if (!v('inspectorModule')) mark('inspectorModule', 'Inspector PCM - Módulo', 'Obligatorio para llegada o salida');
  }
  for (const [trigger, expected, fields] of CONDITIONAL) {
    if (v(trigger) === expected) for (const [k, label] of fields) if (!v(k)) mark(k, label, 'Requerido por la respuesta seleccionada');
  }
  const admitido = normalizeAdmitido(v('validacionAdmitido'));
  if (!admitido) {
    if (!labels.includes('Validación admitido')) labels.push('Validación admitido');
    fieldErrors.validacionAdmitido = 'Seleccione ADMITIDO o NO ADMITIDO';
  } else if (admitido === 'NO ADMITIDO' && !v('observaciones')) {
    mark('observaciones', 'Observaciones', 'Obligatorio al marcar NO ADMITIDO');
  }
  if (!(v('signApiName') || v('operator'))) mark('signApiName', 'Nombre del Servidor Sala API', 'Registre el nombre del firmante API');
  if (!transit && !(v('signPcmName') || v('inspector'))) mark('signPcmName', 'Nombre del PCM', 'Registre el nombre del firmante PCM');
  if (!transit && !(v('inspectorModuleConfirm') || v('inspectorModule'))) mark('inspectorModuleConfirm', 'Módulo PCM', 'Indique el módulo');
  if (v('birth') && v('date') && v('birth') > v('date')) mark('birth', 'Fecha de nacimiento', 'No puede ser posterior a la fecha del acta');
  const unique = [...new Set(labels)];
  return {
    ok: unique.length === 0,
    fieldErrors,
    labels: unique,
    summary: unique.length ? `No se puede emitir el acta. Revise ${unique.length} campo(s): ${unique.join(', ')}.` : '',
  };
}

export function draftHasContent(f: ActaForm): boolean {
  const skip = new Set(['actaNo', 'date', 'time', 'status']);
  return (Object.keys(f) as ActaFormKey[]).some((k) => !skip.has(k) && String(f[k] ?? '').trim() !== '' && !(k in SELECT_DEFAULTS && f[k] === SELECT_DEFAULTS[k]));
}

// ---------- Correcciones (corrections.py) ----------

export const FIELD_LABELS: Record<string, string> = {
  actaNo: 'Número de acta', date: 'Fecha', time: 'Hora', area: 'Área', operator: 'Operador API', inspector: 'Inspector PCM',
  inspectorModule: 'Módulo PCM', operationalGroup: 'Grupo operativo', names: 'Nombres', last1: 'Primer apellido',
  last2: 'Segundo apellido', birth: 'Fecha de nacimiento', age: 'Edad', sex: 'Sexo', civil: 'Estado civil',
  docType: 'Tipo de documento', docNo: 'Documento', nationality: 'Nacionalidad', phone: 'Teléfono', email: 'Correo',
  reason: 'Motivo del viaje', reasonDetail: 'Detalle del motivo', stay: 'Tiempo de permanencia', city: 'Ciudad / lugar del viaje',
  address: 'Dirección de alojamiento', occupation: 'Profesión / ocupación', company: 'Situación laboral / empresa',
  income: 'Ingreso mensual', fundType: 'Bolsa de viaje', airline: 'Aerolínea', flight: 'Número de vuelo', etaDate: 'Fecha ETA',
  etdDate: 'Fecha ETD', origin: 'Origen', destination: 'Destino', routeIata: 'Ruta IATA', routeCountry: 'Ruta por país',
  pnr: 'PNR', pnrRecord: 'PNR', seat: 'Asiento', resides: 'Reside en el Perú', resType: 'Tipo de residencia',
  resDate: 'Fecha de residencia', traveled: 'Viajó anteriormente', prevCountry: 'País de viaje anterior',
  prevDate: 'Fecha de viaje anterior', refused: 'Inadmitido anteriormente', refCountry: 'País de inadmisión',
  accompanied: 'Viaja acompañado', compName: 'Acompañante', compNat: 'Nacionalidad del acompañante', compRel: 'Parentesco',
  compHow: 'Cómo se conocieron', family: 'Carga familiar', hasBg: 'Antecedentes', bgCountry: 'País del antecedente',
  bgType: 'Tipo de antecedente', bgStatus: 'Estado del antecedente', bgReason: 'Motivo del antecedente',
  xPassenger: 'Información del pasajero', xPcm: 'Preguntas del PCM', xSystems: 'Sistemas institucionales',
  xAtsg: 'Hallazgo ATSG', xAtenas: 'Red Punto Atenas', xOpen: 'Fuentes abiertas', xSocial: 'Redes sociales',
  xOperator: 'OSIPTEL / SUNAT / otras fuentes', finalRisk: 'Riesgo final', justification: 'Motivos del riesgo',
  apiResult: 'Resultado del perfilamiento', request: 'Solicitud de perfilamiento', validacionAdmitido: 'Validación admitido',
  observaciones: 'Observaciones', recommendation: 'Recomendación', legal: 'Fundamento legal', signApiName: 'Firma Sala API',
  signPcmName: 'Firma PCM', inspectorModuleConfirm: 'Módulo PCM de suscripción', bagCount: 'Cantidad de bultos',
  bagTags: 'Etiquetas de equipaje', bagKilos: 'Kilos de equipaje', bagLocation: 'Ubicación del equipaje',
  contactHistoryJson: 'Trazabilidad de contactos', impediments: 'Impedimentos',
};

export function fieldLabel(key: string): string {
  if (FIELD_LABELS[key]) return FIELD_LABELS[key];
  const text = key.replace(/([a-z])([A-Z])/g, '$1 $2').replace(/_/g, ' ').trim();
  return text ? text.charAt(0).toUpperCase() + text.slice(1) : key;
}

const SKIP_DIFF = new Set(['status', 'manualBlank', 'actaNo']);
const MAX_VALUE = 1200;
const MAX_CHANGES = 60;

function clip(t: string): string {
  const s = t.replace(/\r\n?/g, '\n');
  return s.length <= MAX_VALUE ? s : s.slice(0, MAX_VALUE) + '…';
}

export function formChanges(before: Partial<ActaForm>, after: Partial<ActaForm>): ActaCorrectionChange[] {
  const keys = [...new Set([...Object.keys(before), ...Object.keys(after)])].sort();
  const changes: ActaCorrectionChange[] = [];
  for (const key of keys) {
    if (!key || SKIP_DIFF.has(key) || key.startsWith('_')) continue;
    const old = String((before as Record<string, unknown>)[key] ?? '').trim();
    const neu = String((after as Record<string, unknown>)[key] ?? '').trim();
    if (old === neu) continue;
    changes.push({ field: key, label: fieldLabel(key), before: clip(old), after: clip(neu) });
    if (changes.length >= MAX_CHANGES) break;
  }
  return changes;
}

export function cleanCorrectionReason(raw: string): { reason: string; error: string | null } {
  const reason = collapse(raw);
  if (reason.length < 20) {
    return { reason: '', error: 'Escriba el sustento de la corrección (mínimo 20 caracteres). Quedará registrado con su usuario.' };
  }
  return { reason: reason.slice(0, 2000), error: null };
}

/** Nombre del pasajero en el acta: "last1 last2 names" (views.py:895+). */
export function actaPassengerName(f: ActaForm, blank: boolean): string {
  const name = collapse(`${f.last1} ${f.last2} ${f.names}`).toUpperCase();
  return name || (blank ? '' : 'SIN NOMBRE');
}

export function actaRoute(f: ActaForm): string {
  if (f.routeIata) return f.routeIata;
  if (f.routeCountry) return f.routeCountry;
  return f.origin || f.destination ? `${f.origin} → ${f.destination}` : '';
}
