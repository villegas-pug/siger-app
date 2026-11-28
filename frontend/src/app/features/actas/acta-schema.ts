// Esquema declarativo del wizard de Acta Digital PS (acta-digital-wizard.js / acta_digital_form.html).
// Cada campo usa la misma clave que `formData` de la v1. Los pasos especiales (impedimentos, evidencias, vista previa) se renderizan aparte.
import { ActaFormKey } from '../../domain/models/actas.model';

export type FieldType = 'text' | 'textarea' | 'date' | 'datetime' | 'select' | 'readonly' | 'number' | 'staff-api' | 'staff-pcm';

export interface FieldDef {
  key: ActaFormKey;
  label: string;
  type: FieldType;
  options?: readonly string[];
  /** Obligatorio al emitir (mandatoryBase). */
  required?: boolean;
  /** Obligatorio solo si `when` se cumple. */
  requiredWhen?: { key: ActaFormKey; in: string[] } | { key: ActaFormKey; notIn: string[] };
  /** Se muestra solo si se cumple la condición. */
  showWhen?: { key: ActaFormKey; in: string[] };
  hint?: string;
  placeholder?: string;
  wide?: boolean;
  /** Fuente de la precarga ATSG (solo informativo). */
  source?: string;
}

export interface StepDef {
  title: string;
  intro?: string;
  fields: FieldDef[];
  special?: 'impedimentos' | 'evidencias' | 'vista-previa' | 'suscripcion';
}

const SI_NO = ['NO', 'SI'] as const;

export const ACTA_STEPS: StepDef[] = [
  {
    title: 'Operación',
    intro: 'Información operativa',
    fields: [
      { key: 'actaNo', label: 'Número de acta', type: 'readonly' },
      { key: 'date', label: 'Fecha', type: 'readonly' },
      { key: 'time', label: 'Hora', type: 'readonly' },
      { key: 'status', label: 'Estado', type: 'readonly' },
      { key: 'area', label: 'Área', type: 'select', options: ['LLEGADA', 'SALIDA', 'TRÁNSITO'], required: true },
      { key: 'operator', label: 'Operador API', type: 'staff-api', required: true },
      { key: 'inspector', label: 'Inspector PCM - Control Secundario', type: 'staff-pcm', requiredWhen: { key: 'area', notIn: ['TRÁNSITO'] }, hint: 'Obligatorio para llegada o salida' },
      { key: 'inspectorModule', label: 'Inspector PCM - Módulo', type: 'text', requiredWhen: { key: 'area', notIn: ['TRÁNSITO'] }, placeholder: 'Ejemplo: MÓDULO 11' },
      { key: 'operationalGroup', label: 'Grupo Operativo', type: 'select', options: ['GRUPO A', 'GRUPO B', 'GRUPO C', 'GRUPO D'], required: true },
      { key: 'shift', label: 'Turno', type: 'select', options: ['MAÑANA', 'NOCHE'], required: true },
      { key: 'traveler', label: 'Tipo de viajero', type: 'select', options: ['PAX', 'CREW'], required: true },
    ],
  },
  {
    title: 'Pasajero',
    intro: 'Datos del pasajero',
    fields: [
      { key: 'names', label: 'Nombres', type: 'text', required: true, source: 'API' },
      { key: 'last1', label: 'Primer apellido', type: 'text', required: true, source: 'API' },
      { key: 'last2', label: 'Segundo apellido', type: 'text', source: 'API' },
      { key: 'birth', label: 'Fecha de nacimiento', type: 'date', source: 'API' },
      { key: 'age', label: 'Edad', type: 'readonly', source: 'ATSG' },
      { key: 'sex', label: 'Sexo', type: 'select', options: ['MASCULINO', 'FEMENINO'], source: 'API' },
      { key: 'civil', label: 'Estado civil', type: 'select', options: ['SOLTERO', 'CASADO', 'DIVORCIADO', 'VIUDO'] },
      { key: 'nationality', label: 'Nacionalidad', type: 'text', required: true, source: 'API' },
      { key: 'nationality2', label: 'Segunda nacionalidad', type: 'text' },
      { key: 'docType', label: 'Tipo de documento', type: 'text', required: true, source: 'ATSG' },
      { key: 'docNo', label: 'Número de documento', type: 'text', required: true, source: 'ATSG' },
      { key: 'email', label: 'Correo(s) ATSG asociados', type: 'textarea', source: 'PNR' },
      { key: 'emailManifest', label: 'Correo que manifiesta el pasajero', type: 'textarea', placeholder: 'Opcional. Puede escribir un correo, Desconoce o No recuerda.' },
      { key: 'phone', label: 'Teléfono(s) ATSG asociados', type: 'textarea', source: 'PNR' },
    ],
  },
  {
    title: 'Vuelo',
    intro: 'Información del vuelo',
    fields: [
      { key: 'airline', label: 'Aerolínea', type: 'text', source: 'ATSG' },
      { key: 'flight', label: 'Número de vuelo', type: 'text', required: true, source: 'ATSG' },
      { key: 'etaDate', label: 'Fecha ETA', type: 'datetime' },
      { key: 'etdDate', label: 'Fecha ETD', type: 'datetime' },
      { key: 'origin', label: 'Origen', type: 'text', required: true },
      { key: 'destination', label: 'Destino', type: 'text', required: true },
      { key: 'routeIata', label: 'Ruta IATA', type: 'text', source: 'ATSG' },
      { key: 'routeCountry', label: 'Ruta por países', type: 'text', source: 'ATSG' },
      { key: 'seat', label: 'Asiento', type: 'text', source: 'ATSG' },
      { key: 'pnrRecord', label: 'Localizador PNR', type: 'text', source: 'PNR' },
      { key: 'purchase', label: 'Fecha de reserva (Booked)', type: 'datetime', source: 'PNR' },
      { key: 'ticketNumbers', label: 'Número(s) de ticket', type: 'text', source: 'PNR' },
      { key: 'agency', label: 'Agencia de viajes', type: 'text', source: 'PNR' },
      { key: 'agencyIata', label: 'IATA de la agencia', type: 'text', source: 'PNR' },
      { key: 'agencyLocation', label: 'Ciudad / país de la agencia', type: 'text', source: 'PNR' },
      { key: 'agencyPhone', label: 'Teléfono de la agencia', type: 'text', source: 'PNR' },
      { key: 'buyer', label: 'Quién compró el boleto', type: 'text' },
      { key: 'payment', label: 'Forma de pago', type: 'select', options: ['TARJETA', 'EFECTIVO', 'TERCEROS', 'OTRO'] },
      { key: 'cost', label: 'Costo del pasaje', type: 'text' },
      { key: 'bagCount', label: 'Cantidad de equipajes asociados al PNR', type: 'text', source: 'PNR' },
      { key: 'bagTags', label: 'Etiquetas de equipaje', type: 'text', wide: true, source: 'PNR' },
      { key: 'bagKilos', label: 'Peso total en kilos', type: 'text', source: 'PNR' },
      { key: 'bagPounds', label: 'Peso total en libras', type: 'text', source: 'PNR' },
      { key: 'bagLocation', label: 'Ciudad(es) / país(es) del equipaje', type: 'text', source: 'PNR' },
    ],
  },
  {
    title: 'Entrevista',
    intro: 'Entrevista migratoria',
    fields: [
      { key: 'reason', label: 'Motivo del viaje', type: 'select', options: ['TURISMO', 'TRABAJO', 'NEGOCIOS', 'ESTUDIOS', 'FAMILIAR', 'OTRO'], required: true },
      { key: 'reasonDetail', label: 'Detalle del motivo', type: 'textarea', required: true, wide: true },
      { key: 'stay', label: 'Tiempo de permanencia', type: 'text', required: true },
      { key: 'city', label: 'Ciudad / lugar del viaje', type: 'text' },
      { key: 'address', label: 'Dirección de alojamiento', type: 'textarea', required: true, wide: true },
      { key: 'occupation', label: 'Profesión / ocupación', type: 'text', required: true },
      { key: 'company', label: 'Situación laboral / empresa', type: 'text', placeholder: 'Nombre de empresa o INDEPENDIENTE' },
      { key: 'income', label: 'Ingreso mensual', type: 'text' },
      { key: 'fundType', label: 'Bolsa de viaje', type: 'select', options: ['EFECTIVO', 'DIGITAL', 'EFECTIVO Y DIGITAL'] },
      { key: 'fundAmount', label: 'Monto total de bolsa de viaje', type: 'text', required: true },
      { key: 'currency', label: 'Moneda', type: 'text' },
      { key: 'returnTicket', label: '¿Tiene boleto de retorno?', type: 'select', options: ['SI', 'NO'] },
      { key: 'returnDate', label: 'Fecha de retorno declarada', type: 'date', requiredWhen: { key: 'returnTicket', in: ['SI'] }, showWhen: { key: 'returnTicket', in: ['SI'] } },
      { key: 'atsgReturn', label: 'Retorno identificado en ATSG', type: 'text', showWhen: { key: 'returnTicket', in: ['SI'] }, placeholder: 'Pendiente de regla de enlace ATSG' },
    ],
  },
  {
    title: 'Historial',
    intro: 'Historial migratorio',
    fields: [
      { key: 'resides', label: '¿Reside en el Perú?', type: 'select', options: SI_NO },
      { key: 'resType', label: 'Tipo de residencia / calidad migratoria', type: 'text', requiredWhen: { key: 'resides', in: ['SI'] }, showWhen: { key: 'resides', in: ['SI'] }, source: 'SIM' },
      { key: 'resDate', label: 'Fecha de residencia', type: 'date', showWhen: { key: 'resides', in: ['SI'] } },
      { key: 'traveled', label: '¿Viajó anteriormente?', type: 'select', options: SI_NO },
      { key: 'prevCountry', label: 'País visitado', type: 'text', requiredWhen: { key: 'traveled', in: ['SI'] }, showWhen: { key: 'traveled', in: ['SI'] } },
      { key: 'prevDate', label: 'Fecha aproximada', type: 'text', requiredWhen: { key: 'traveled', in: ['SI'] }, showWhen: { key: 'traveled', in: ['SI'] } },
      { key: 'refused', label: '¿Fue inadmitido anteriormente?', type: 'select', options: SI_NO },
      { key: 'refCountry', label: 'País de inadmisión', type: 'text', requiredWhen: { key: 'refused', in: ['SI'] }, showWhen: { key: 'refused', in: ['SI'] } },
      { key: 'refDate', label: 'Fecha de inadmisión', type: 'date', showWhen: { key: 'refused', in: ['SI'] } },
      { key: 'refReason', label: 'Motivo de inadmisión', type: 'textarea', requiredWhen: { key: 'refused', in: ['SI'] }, showWhen: { key: 'refused', in: ['SI'] }, wide: true },
    ],
  },
  {
    title: 'Familia',
    intro: 'Grupo familiar y acompañantes',
    fields: [
      { key: 'accompanied', label: 'Viaja acompañado', type: 'select', options: SI_NO },
      { key: 'compName', label: 'Nombres y apellidos del acompañante', type: 'text', requiredWhen: { key: 'accompanied', in: ['SI'] }, showWhen: { key: 'accompanied', in: ['SI'] } },
      { key: 'compNat', label: 'Nacionalidad del acompañante', type: 'text', requiredWhen: { key: 'accompanied', in: ['SI'] }, showWhen: { key: 'accompanied', in: ['SI'] }, source: 'API' },
      { key: 'compRel', label: 'Parentesco', type: 'text', requiredWhen: { key: 'accompanied', in: ['SI'] }, showWhen: { key: 'accompanied', in: ['SI'] } },
      { key: 'compHow', label: '¿Cuándo y cómo se conocieron?', type: 'textarea', showWhen: { key: 'accompanied', in: ['SI'] }, wide: true },
      { key: 'family', label: 'Carga familiar', type: 'text' },
    ],
  },
  {
    title: 'Antecedentes',
    fields: [
      { key: 'hasBg', label: '¿Cuenta con antecedentes?', type: 'select', options: SI_NO },
      { key: 'bgCountry', label: 'País', type: 'text', requiredWhen: { key: 'hasBg', in: ['SI'] }, showWhen: { key: 'hasBg', in: ['SI'] } },
      { key: 'bgType', label: 'Tipo', type: 'text', requiredWhen: { key: 'hasBg', in: ['SI'] }, showWhen: { key: 'hasBg', in: ['SI'] } },
      { key: 'bgStatus', label: 'Estado', type: 'select', options: ['VIGENTE', 'EN TRÁMITE', 'TERMINADO', 'OTRO'], showWhen: { key: 'hasBg', in: ['SI'] } },
      { key: 'bgReason', label: 'Motivo', type: 'textarea', requiredWhen: { key: 'hasBg', in: ['SI'] }, showWhen: { key: 'hasBg', in: ['SI'] }, wide: true },
    ],
  },
  {
    title: 'Hallazgos',
    intro: 'Hallazgos por fuente',
    fields: [
      { key: 'xPassenger', label: 'De la información manifestada por el pasajero', type: 'textarea', wide: true },
      { key: 'xPcm', label: 'De las preguntas realizadas por el PCM', type: 'textarea', wide: true },
      { key: 'xSystems', label: 'De los sistemas institucionales [SIM/RIM]', type: 'textarea', wide: true },
      { key: 'xAtsg', label: 'Del sistema ATSG', type: 'textarea', wide: true, placeholder: 'Registrar el hallazgo correspondiente. Este campo inicia en blanco.' },
      { key: 'xAtenas', label: 'De la Red Punto Atenas', type: 'textarea', wide: true },
      { key: 'xOpen', label: 'De fuentes abiertas', type: 'textarea', wide: true },
      { key: 'xSocial', label: 'De redes sociales', type: 'textarea', wide: true },
      { key: 'xOperator', label: 'De OSIPTEL / SUNAT / OTRAS FUENTES', type: 'textarea', wide: true },
    ],
  },
  {
    title: 'Riesgo',
    intro: 'Evaluación de riesgo',
    fields: [
      { key: 'riskAtsgText', label: 'Riesgo inicial ATSG', type: 'readonly' },
      { key: 'riskScoreText', label: 'Puntaje ATSG', type: 'readonly' },
      { key: 'riskAlertText', label: 'SIM-ALERTA', type: 'readonly' },
      { key: 'finalRisk', label: 'Riesgo final (posterior al perfilamiento)', type: 'select', options: ['ALTO', 'MEDIO', 'BAJO'], required: true },
      { key: 'justification', label: 'Motivos del riesgo', type: 'textarea', required: true, wide: true, placeholder: 'Describa los hechos y hallazgos que sustentan el nivel de riesgo determinado.' },
    ],
  },
  {
    title: 'Resultado',
    intro: 'Resultado y decisión operativa',
    special: 'impedimentos',
    fields: [
      { key: 'apiResult', label: 'Resultado del perfilamiento', type: 'select', options: ['PERSONA DE RIESGO', 'PERSONA SIN RIESGO'], required: true },
      { key: 'request', label: 'Solicitud de perfilamiento', type: 'select', options: ['ESCRITORIO', 'ESTÁNDAR (CAMPO)', 'PCM - AIJCH', 'FUENTES DE SEGURIDAD', 'HIT', 'OTRO'], required: true },
      { key: 'validacionAdmitido', label: 'Validación admitido', type: 'select', options: ['ADMITIDO', 'NO ADMITIDO'], required: true },
      { key: 'observaciones', label: 'Observaciones', type: 'textarea', wide: true, requiredWhen: { key: 'validacionAdmitido', in: ['NO ADMITIDO'] } },
    ],
  },
  { title: 'Vista previa', intro: 'Revise el formato reducido oficial en pantalla.', fields: [], special: 'vista-previa' },
  {
    title: 'Suscripción',
    intro: 'Ingrese los nombres que aparecerán en las firmas del PDF.',
    special: 'suscripcion',
    fields: [
      { key: 'signApiName', label: 'Nombre y apellido — Servidor de la Sala API', type: 'staff-api', required: true },
      { key: 'signPcmName', label: 'Nombre y apellido — PCM (Control Secundario)', type: 'staff-pcm', requiredWhen: { key: 'area', notIn: ['TRÁNSITO'] } },
      { key: 'inspectorModuleConfirm', label: 'Módulo PCM', type: 'text', requiredWhen: { key: 'area', notIn: ['TRÁNSITO'] }, placeholder: 'Ejemplo: MÓDULO 11' },
    ],
  },
];

/** Las 17 opciones de los artículos 48 y 49 (document.py:10-28), agrupadas. */
export { ART_GROUPS as IMPEDIMENT_GROUPS, ART_LABELS as IMPEDIMENT_LABELS } from '../../domain/rules/acta.rules';
