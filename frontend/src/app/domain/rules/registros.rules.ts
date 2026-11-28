// Reglas de los registros Atenas y Campo (apps/atenas/forms.py + models.py; apps/campo/forms.py + models.py).
import { AtenasPayload, CampoPayload } from '../models/operaciones.model';
import { upperClean, collapse } from '../../shared/utils/text';

export type FieldErrors = Record<string, string[]>;

export const ATENAS_REQUIRED: (keyof AtenasPayload)[] = ['fecha', 'servidor_a_cargo', 'tipo_documento', 'numero_identidad', 'nombres', 'primer_apellido'];
const ATENAS_UPPER: (keyof AtenasPayload)[] = [
  'servidor_a_cargo', 'autoridad_requiriente', 'pais', 'provincia', 'localidad', 'requiriente_primer_apellido', 'requiriente_segundo_apellido',
  'requiriente_nombres', 'carne_profesional', 'telefono', 'pais_emite_documento', 'tipo_documento', 'numero_identidad', 'numero_soporte',
  'nacionalidad', 'nombres', 'primer_apellido', 'segundo_apellido', 'ruta', 'pais_red_atenas', 'resultado', 'numero_ni_informe', 'acciones_resultado',
];

export const ATENAS_DEFAULTS: Partial<AtenasPayload> = {
  estado: 'REGISTRADO', autoridad_requiriente: 'RED ATENAS', pais: 'PERÚ', provincia: 'CALLAO', localidad: 'AIJCH', medio: 'IN SITU',
  conoce_documento: 'SI', resultado: 'AUTÉNTICO', consulta_red_atenas: 'NO', detenido: 'NO', interceptado: 'NO', informe_tecnico: 'NO',
  acciones_resultado: 'PROSIGUE SU VIAJE',
};

export function normalizeAtenas(p: AtenasPayload): AtenasPayload {
  const out = { ...p } as Record<string, unknown>;
  for (const k of ATENAS_UPPER) out[k] = upperClean(out[k] as string);
  out['comentarios'] = collapse(p.comentarios);
  out['observaciones'] = collapse(p.observaciones);
  if (!p.fecha) out['fecha'] = '';
  return out as unknown as AtenasPayload;
}

export function validateAtenas(p: AtenasPayload): FieldErrors {
  const e: FieldErrors = {};
  const add = (k: string, m: string) => (e[k] = [...(e[k] ?? []), m]);
  for (const k of ATENAS_REQUIRED) if (!String((p as Record<string, unknown>)[k] ?? '').trim()) add(k, 'Este campo es obligatorio.');
  if (p.resultado === 'FALSO' && !String(p.acciones_resultado ?? '').trim()) add('acciones_resultado', 'Indique la acción tomada ante documento falso.');
  return e;
}

export const CAMPO_UPPER: (keyof CampoPayload)[] = ['ubicacion', 'nombre_completo', 'nacionalidad', 'documento', 'numero_informe'];

export function normalizeCampo(p: CampoPayload): CampoPayload {
  const out = { ...p } as Record<string, unknown>;
  for (const k of CAMPO_UPPER) out[k] = upperClean(out[k] as string) || (typeof out[k] === 'string' ? (out[k] as string).trim().toUpperCase() : '');
  out['personal_campo'] = String(p.personal_campo ?? '').trim();
  out['detalle_ocurrencia'] = String(p.detalle_ocurrencia ?? '').trim();
  return out as unknown as CampoPayload;
}

export function validateCampo(p: CampoPayload): FieldErrors {
  const e: FieldErrors = {};
  const add = (k: string, m: string) => (e[k] = [...(e[k] ?? []), m]);
  if (!p.fecha) add('fecha', 'Este campo es obligatorio.');
  if (!String(p.ubicacion ?? '').trim()) add('ubicacion', 'Este campo es obligatorio.');
  if (!p.tipo_ocurrencia) add('tipo_ocurrencia', 'Este campo es obligatorio.');
  if (!String(p.detalle_ocurrencia ?? '').trim()) add('detalle_ocurrencia', 'Indique un breve resumen de la ocurrencia.');
  if (p.tipo_ocurrencia === 'INADMITIDOS' && !String(p.nombre_completo ?? '').trim()) {
    add('nombre_completo', 'Obligatorio para ocurrencias de tipo Inadmitidos.');
  }
  return e;
}

export const TIPO_CAMPO_CLASS: Record<string, string> = {
  'PERSONA DE RIESGO': 'extreme',
  INADMITIDOS: 'high',
  HIT: 'pink',
};
