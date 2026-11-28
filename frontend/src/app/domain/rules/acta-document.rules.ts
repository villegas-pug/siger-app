// Contenido del acta en formato oficial reducido (réplica de apps/actas/document.py:179-388 y de la vista previa del wizard).
import { ActaForm } from '../models/actas.model';
import { conclusionHallazgo } from './acta.rules';
import { nationalityLabel } from './countries';
import { fmtDate } from '../../shared/utils/dates';

const SIN = 'SIN REGISTRO';

function v(f: ActaForm, k: keyof ActaForm, fallback = SIN): string {
  const s = String(f[k] ?? '').trim();
  return s ? s.toUpperCase() : fallback;
}

export interface ActaDocumentSection {
  title: string;
  lines: { label: string; value: string }[];
}

export interface ActaDocument {
  actaNo: string;
  intro: string;
  sections: ActaDocumentSection[];
  findings: { label: string; value: string }[];
  conclusion: string;
  admitido: string;
  observations: string;
  signers: { role: string; name: string }[];
  area: string;
  moduleLabel: string;
  callao: string;
}

/** Construye el documento oficial a partir del formulario. `blank` = acta manual en blanco. */
export function buildActaDocument(f: ActaForm, opts: { blank: boolean; actaNo: string; issuedAt?: string | null }): ActaDocument {
  const blank = opts.blank;
  const area = f.area === 'LLEGADA' ? 'LLEGADAS INTERNACIONALES' : f.area === 'SALIDA' ? 'SALIDAS INTERNACIONALES' : f.area ? `${f.area}` : 'LLEGADAS INTERNACIONALES';
  const fullName = [f.last1, f.last2, f.names].filter(Boolean).join(' ').toUpperCase() || (blank ? SIN : 'SIN NOMBRE');
  const admitido = f.validacionAdmitido === 'ADMITIDO' ? 'ADMITIDO' : f.validacionAdmitido === 'NO ADMITIDO' ? 'NO ADMITIDO' : '';

  const travel = [
    ['Tipo de documento', v(f, 'docType')],
    ['Número de documento', v(f, 'docNo')],
    ['Correo electrónico', v(f, 'email')],
    ['Correo que manifiesta el pasajero', v(f, 'emailManifest')],
    ['Número telefónico', v(f, 'phone')],
    ['Quién compró el pasaje', v(f, 'buyer', blank ? SIN : 'DESCONOCE')],
    ['Aerolínea', v(f, 'airline')],
    ['Número de vuelo', v(f, 'flight')],
    ['Procedencia / Destino', f.origin || f.destination ? `${f.origin} / ${f.destination}`.toUpperCase() : SIN],
    ['Ruta', v(f, 'routeCountry') !== SIN ? v(f, 'routeCountry') : v(f, 'routeIata')],
    ['Medio de pago del pasaje aéreo', v(f, 'payment', blank ? SIN : 'DESCONOCE')],
    ['Fecha de compra del pasaje aéreo', f.purchase ? f.purchase.replace('T', ' ') : blank ? SIN : 'DESCONOCE'],
    ['Cuánto costó el pasaje aéreo', f.cost ? `${f.cost.toUpperCase()}${f.currency ? ' · Moneda: ' + f.currency.toUpperCase() : ''}` : SIN],
  ].map(([label, value]) => ({ label, value }));

  const bags = v(f, 'bagCount', '0');
  const profile = [
    ['Motivo de viaje por el cual ingresó al Perú', v(f, 'reason')],
    ['Detalle del motivo de viaje', v(f, 'reasonDetail')],
    ['Tiempo de estadía en el Perú', v(f, 'stay')],
    ['Tiene boleto retorno / reserva de retorno', f.returnTicket === 'SI' ? `SI${f.returnDate ? '. ' + fmtDate(f.returnDate) : ''}` : f.returnTicket === 'NO' ? 'NO' : SIN],
    ['Dirección del alojamiento / residencia', v(f, 'address')],
    ['Cuenta con reserva de tours turístico', 'NO'],
    ['Profesión / oficio / ocupación', v(f, 'occupation')],
    ['Ingreso promedio', f.income ? `${f.income.toUpperCase()}${f.currency ? ' · Moneda: ' + f.currency.toUpperCase() : ''}` : SIN],
    ['Bolsa de viaje', v(f, 'fundType')],
    ['Monto total de la bolsa de viaje', v(f, 'fundAmount')],
    ['Viajó anteriormente', f.traveled === 'SI' ? `SI · País que visitó: ${v(f, 'prevCountry', '—')} · Fecha aproximada: ${v(f, 'prevDate', '—')}` : 'NO'],
    ['Reside en nuestro país', f.resides === 'SI' ? `SI · ${v(f, 'resType', '—')}` : 'NO'],
    ['Carga familiar', v(f, 'family', '—')],
    ['Equipaje', `${bags} BULTO(S)${f.bagTags ? ' · ETIQUETAS: ' + f.bagTags.toUpperCase() : ''}${f.bagKilos ? ' · ' + f.bagKilos + ' KG' : ''}`],
    ['Viaja acompañado', f.accompanied === 'SI' ? `SI · Parentesco: ${v(f, 'compRel', '—')}` : 'NO'],
    ['Nombres y apellidos del acompañante', v(f, 'compName', '—')],
    ['Nacionalidad del acompañante', nationalityLabel(f.compNat) || '—'],
    ['¿Cuándo y cómo se conocieron?', v(f, 'compHow', '—')],
    ['Cuenta con antecedentes', f.hasBg === 'SI' ? `SI · ${v(f, 'bgType', '—')}` : 'NO CUENTA CON ANTECEDENTES (Información declarada por el administrado)'],
    ['País de antecedentes', v(f, 'bgCountry', '—')],
    ['Estado del antecedente', v(f, 'bgStatus', '—')],
    ['Fue inadmitido anteriormente en otro país', f.refused === 'SI' ? `SI · ${v(f, 'refCountry', '—')} · ${v(f, 'refDate', '—')}` : 'NO'],
  ].map(([label, value]) => ({ label, value }));

  const findings = [
    ['DE LA INFORMACIÓN MANIFESTADA POR EL PASAJERO', v(f, 'xPassenger')],
    ['DE LAS PREGUNTAS REALIZADAS POR EL PCM', v(f, 'xPcm')],
    ['DE LA INFORMACIÓN OBTENIDA DE LOS SISTEMAS QUE MANEJA MIGRACIONES', v(f, 'xSystems')],
    ['DE LA INFORMACIÓN OBTENIDA DEL SISTEMA ATSG', v(f, 'xAtsg', 'SE CUENTA CON INFORMACIÓN DEL PASAJERO, DATOS COMPLETOS Y RESERVAS DE VUELOS.')],
    ['DE LA INFORMACIÓN QUE PROPORCIONA LA RED PUNTO ATENAS', v(f, 'xAtenas')],
    ['DE LA INFORMACIÓN OBTENIDA DE FUENTES ABIERTAS', v(f, 'xOpen', 'SIN INFORMACIÓN')],
    ['DE LA INFORMACIÓN OBTENIDA DE REDES SOCIALES', v(f, 'xSocial', 'SIN INFORMACIÓN')],
    ...(f.xOperator ? [['DE OSIPTEL / SUNAT / OTRAS FUENTES', v(f, 'xOperator')] as [string, string]] : []),
  ].map(([label, value]) => ({ label, value }));

  const signApi = (f.signApiName || f.operator || '').toUpperCase() || SIN;
  const signPcm = (f.signPcmName || f.inspector || '').toUpperCase() || SIN;
  const moduleName = (f.inspectorModuleConfirm || f.inspectorModule || '').toUpperCase();

  return {
    actaNo: opts.actaNo || 'BORRADOR — SIN NÚMERO ASIGNADO',
    intro: `Conste por el presente, el perfilamiento realizado por el servidor ${signApi} de la Sala de Alertas API del SCM al ciudadano ${fullName}, estado civil ${v(f, 'civil')}, fecha de nacimiento ${f.birth ? fmtDate(f.birth) : 'SIN FECHA'}, de nacionalidad ${nationalityLabel(f.nationality).toUpperCase() || SIN}, en el área de ${area}.`,
    sections: [
      { title: '1. DATOS DEL DOCUMENTO DE VIAJE Y VUELO', lines: travel },
      { title: '2. PERFILAMIENTO', lines: profile },
    ],
    findings,
    conclusion: conclusionHallazgo(f, blank),
    admitido,
    observations: admitido === 'NO ADMITIDO' ? (f.observaciones || '') : '',
    signers: [
      { role: 'SERVIDOR DE LA SALA API', name: signApi },
      ...(f.area !== 'TRÁNSITO' ? [{ role: 'PCM', name: signPcm }] : []),
    ],
    area,
    moduleLabel: moduleName ? `MÓDULO ${moduleName.replace(/^MÓDULO\s*/i, '')}` : SIN,
    callao: `Callao, ${opts.issuedAt ? fmtDate(opts.issuedAt) : fmtDate(new Date().toISOString().slice(0, 10))}`,
  };
}

