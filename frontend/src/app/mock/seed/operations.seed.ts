// Seed de Grupo Atenas, Equipo de Campo, Perfilamiento Escritorio y Estándar (datos ficticios).
import { Flight, Passenger } from '../../domain/models/flights.model';
import { AtenasRegistro, CampoOcurrencia, EscritorioBatch, EscritorioRow, EstandarBatch, EstandarRow, TipoOcurrencia } from '../../domain/models/operaciones.model';
import { ESCRITORIO_KEYS } from '../../domain/rules/escritorio-import.rules';
import { ESTANDAR_KEYS, estandarFieldErrors, mapDocType, paxType, sexLabel } from '../../domain/rules/estandar.rules';
import { addDays, fmtDate, fmtDateTime, limaInstant } from '../../shared/utils/dates';
import { Rng } from './rng';

const SERVIDORES = ['ROSA ELENA QUISPE HUAMÁN', 'MARCO ANTONIO SALAS VERA', 'LUCÍA FERNANDA PAZ ROJAS', 'JORGE IVÁN CANO MELGAR'];

export function seedAtenas(rng: Rng, passengers: Passenger[], today: string): AtenasRegistro[] {
  const out: AtenasRegistro[] = [];
  const sample = rng.sample(passengers, 42);
  sample.forEach((p, i) => {
    const day = i < 6 ? 0 : -rng.int(1, 20);
    const fecha = addDays(today, day);
    const resultado = rng.chance(0.68) ? 'AUTÉNTICO' : rng.chance(0.5) ? 'FALSO' : rng.pick(['SOSPECHOSO', 'NO DETERMINADO'] as const);
    const falso = resultado === 'FALSO';
    const h = rng.int(6, 21);
    const created = limaInstant(fecha, h, rng.int(0, 59));
    out.push({
      id: i + 1, codigo: '', item: 0, estado: i === 7 ? 'ANULADO' : i === 9 ? 'BORRADOR' : 'REGISTRADO', fecha,
      hora_inicio_atencion: `${String(h).padStart(2, '0')}:${String(rng.int(0, 50)).padStart(2, '0')}`,
      hora_fin_atencion: `${String(Math.min(23, h + 1)).padStart(2, '0')}:${String(rng.int(0, 59)).padStart(2, '0')}`,
      servidor_a_cargo: rng.pick(SERVIDORES), autoridad_requiriente: 'RED ATENAS', pais: 'PERÚ', provincia: 'CALLAO', localidad: 'AIJCH',
      medio: rng.pick(['IN SITU', 'IN SITU', 'REMOTO', 'TELEFONICO'] as const), requiriente_primer_apellido: rng.pick(['PRADO', 'LEÓN', 'ARCE']),
      requiriente_segundo_apellido: rng.pick(['SOTO', 'MEZA', '']), requiriente_nombres: rng.pick(['CARLOS', 'MARÍA', 'JULIO']),
      carne_profesional: `CP${rng.digits(5)}`, telefono: `9${rng.digits(8)}`, conoce_documento: 'SI', pais_emite_documento: p.nationality,
      tipo_documento: p.documentType === 'DNI' ? 'DNI' : 'PASAPORTE', numero_identidad: p.documentNumber === 'S/N' ? `X${rng.digits(7)}` : p.documentNumber,
      numero_soporte: rng.chance(0.5) ? rng.letters(3) + rng.digits(6) : '', nacionalidad: p.nationality, anio_expedicion: rng.int(2016, 2025),
      sexo: p.sex === 'Femenino' ? 'F' : 'M', nombres: [p.firstName, p.middleName].filter(Boolean).join(' '),
      primer_apellido: p.lastName.split(' ')[0], segundo_apellido: p.lastName.split(' ')[1] ?? '', fecha_nacimiento: p.birthDate ?? '',
      comentarios: falso ? 'Alteración en microtextos y reacción UV irregular.' : 'Fondo offset y microtextos conformes.',
      ruta: rng.pick(['BOG-LIM', 'MAD-LIM', 'LIM-MIA', 'PTY-LIM']), consulta_red_atenas: rng.chance(0.3) ? 'SI' : 'NO',
      pais_red_atenas: rng.chance(0.3) ? 'COLOMBIA' : '', resultado, detenido: falso && rng.chance(0.5) ? 'SI' : 'NO',
      interceptado: falso ? 'SI' : 'NO', informe_tecnico: falso ? 'SI' : 'NO', numero_ni_informe: falso ? `NI-${rng.digits(3)}-2026` : '',
      acciones_resultado: falso ? 'PUESTO A DISPOSICIÓN DE LA PNP' : 'PROSIGUE SU VIAJE', observaciones: rng.chance(0.3) ? 'Sala de embarque internacional.' : '',
      created_by: 'atenas', updated_by: 'atenas', created_at: created, updated_at: created,
    });
  });
  // Código ATN-{año}-{item:04d} correlativo por año de la fecha (atenas/models.py:156-167).
  out.sort((a, b) => a.fecha.localeCompare(b.fecha) || a.id - b.id);
  const perYear = new Map<number, number>();
  for (const r of out) {
    const y = +r.fecha.slice(0, 4);
    const n = (perYear.get(y) ?? 0) + 1;
    perYear.set(y, n);
    r.item = n;
    r.codigo = `ATN-${y}-${String(n).padStart(4, '0')}`;
  }
  return out;
}

const UBICACIONES = ['RECINTO DE LLEGADAS-10', 'RECINTO DE SALIDAS P30', 'PUERTA 14 - MANGA', 'ZONA DE EQUIPAJE', 'CONTROL MIGRATORIO 3'];
const TIPOS: TipoOcurrencia[] = ['PERSONA DE RIESGO', 'INADMITIDOS', 'HIT', 'COORDINACION', 'OTROS', 'OTRO'];

export function seedCampo(rng: Rng, passengers: Passenger[], today: string): CampoOcurrencia[] {
  const out: CampoOcurrencia[] = [];
  const sample = rng.sample(passengers, 36);
  sample.forEach((p, i) => {
    const fecha = addDays(today, i < 5 ? 0 : -rng.int(1, 18));
    const tipo = rng.pick(TIPOS);
    const person = tipo === 'INADMITIDOS' || tipo === 'PERSONA DE RIESGO' || rng.chance(0.4);
    const created = limaInstant(fecha, rng.int(5, 22), rng.int(0, 59));
    out.push({
      id: i + 1, codigo: '', item: 0, estado: i === 4 ? 'ANULADO' : i === 11 ? 'BORRADOR' : 'REGISTRADO', fecha,
      hora: `${String(rng.int(0, 23)).padStart(2, '0')}:${String(rng.int(0, 59)).padStart(2, '0')}`,
      personal_campo: rng.sample(SERVIDORES, rng.int(1, 2)).join('\n'), grupo_operativo: rng.pick(['A', 'B', 'C', 'D'] as const),
      ubicacion: rng.pick(UBICACIONES), tipo_ocurrencia: tipo,
      detalle_ocurrencia: `Vuelo ${rng.pick(['LA2565', 'AV51', 'IB6659', 'CM311'])}: ${tipo === 'INADMITIDOS' ? 'pasajero inadmitido por no justificar actividades.' : 'coordinación con Sala API y verificación documental.'}`,
      nombre_completo: person ? p.fullName : '', nacionalidad: person ? p.nationality : '', fecha_nacimiento: person ? p.birthDate ?? '' : '',
      documento: person ? p.documentNumber : '', numero_informe: rng.chance(0.4) ? `INFORME N° ${rng.int(1, 90)}-2026 DEL ${fmtDate(fecha).replace(/\//g, '')}` : '',
      created_by: 'campo', updated_by: 'campo', created_at: created, updated_at: created,
    });
  });
  out.sort((a, b) => a.fecha.localeCompare(b.fecha) || a.id - b.id);
  const perYear = new Map<number, number>();
  for (const r of out) {
    const y = +r.fecha.slice(0, 4);
    const n = (perYear.get(y) ?? 0) + 1;
    perYear.set(y, n);
    r.item = n;
    r.codigo = `CMP-${y}-${String(n).padStart(4, '0')}`;
  }
  return out;
}

export function seedEscritorio(rng: Rng, passengers: Passenger[], flights: Map<number, Flight>, today: string): { batches: EscritorioBatch[]; rows: EscritorioRow[] } {
  const batches: EscritorioBatch[] = [];
  const rows: EscritorioRow[] = [];
  let rowId = 0;
  const groups = ['A', 'B', 'C', 'D'] as const;
  for (let b = 0; b < 5; b++) {
    const g = groups[b % 4];
    const send = addDays(today, -b * 2);
    const created = limaInstant(send, 19, 10 + b);
    const n = rng.int(18, 34);
    const sample = rng.sample(passengers, n);
    const batch: EscritorioBatch = {
      id: b + 1, fileName: `CONSOLIDADO GRUPO ${g} ${fmtDate(send).replace(/\//g, '-')}.xlsx`, originalName: '', sheetName: 'formato',
      groupCode: g, groupLabel: `GRUPO ${g}`, remitente: 'COORDINACIÓN SALA API', servidor: `GRUPO ${g}`, sendDate: send,
      periodLabel: '', shift: b % 2 ? 'TARDE' : 'MAÑANA', loadedUsername: 'inspector.api', status: 'PROCESADO', totalRows: n + 2,
      importedRows: n, skippedRows: 2, errorRows: 0, headersDetected: [], warnings: [], importedBy: 'Iván Torres · inspector.api',
      editedRows: 0, lastEditedBy: '', createdAt: created, updatedAt: created,
    };
    batch.originalName = batch.fileName;
    batches.push(batch);
    sample.forEach((p, i) => {
      const f = p.flightId ? flights.get(p.flightId) : undefined;
      const res = rng.chance(0.62) ? 'SIN RIESGO' : rng.chance(0.6) ? 'RIESGO MEDIO' : 'ALTO';
      const fields = Object.fromEntries(ESCRITORIO_KEYS.map((k) => [k, ''])) as Record<string, string>;
      Object.assign(fields, {
        nro: String(i + 1), perfilamiento_escritorio: 'PERFILAMIENTO AÉREO', fuente_documento_origen: 'ATSG',
        fecha_hora_arribo_salida: fmtDateTime(f?.arrivalTime), llegadas_salidas: f?.operationType === 'SALIDA' ? 'SALIDAS' : 'LLEGADAS',
        empresa_transporte: f?.airline.toUpperCase() ?? '', imo_vuelo: f?.flightCode ?? '', procedencia_destino: `${f?.originCity ?? ''} / ${f?.destinationCity ?? ''}`,
        apellido1: p.lastName.split(' ')[0], apellido2: p.lastName.split(' ')[1] ?? '', nombres: [p.firstName, p.middleName].filter(Boolean).join(' '),
        fecha_nacimiento: fmtDate(p.birthDate), edad: '', sexo: p.sex === 'Femenino' ? 'F' : 'M', tipo_documento: p.documentType,
        numero_documento: p.documentNumber, nacionalidad1: p.nationality, tipo_viajero: 'PASAJERO', nro_telefono: p.phone,
        correo_electronico: p.email, nro_hits: p.simAlertState ? '1' : '0', codigo_reserva_atsg: p.pnr,
        tipo_alerta_migratoria: rng.chance(0.12) ? 'ALERTA MIGRATORIA' : 'NO', descripcion_alerta_migratoria: '',
        fecha_analisis: fmtDate(send), resultado_escritorio: res,
        accion_recomendada: res === 'SIN RIESGO' ? 'CONTINUAR CONTROL' : res === 'ALTO' ? 'DERIVAR A PERFILAMIENTO SECUNDARIO' : 'ENTREVISTA',
        servidor_perfilamiento: rng.pick(['RQH', 'MSV', 'LPR', 'JCM', 'ATC']),
      });
      rows.push({ id: ++rowId, batchId: batch.id, rowIndex: i + 1, fields, loadedBy: batch.importedBy, loadedUsername: 'inspector.api', editedBy: '', updatedAt: created });
    });
  }
  return { batches, rows };
}

const AREAS = ['Sala de perfilamiento', 'Llegadas internacionales', 'Salidas internacionales'];
const MOTIVOS = ['RUTA DE INTERÉS', 'DOCUMENTO OBSERVADO', 'PERFIL DE VIAJE', 'HIT ATSG'];

export function seedEstandar(rng: Rng, passengers: Passenger[], flightsList: Flight[], today: string): { batches: EstandarBatch[]; rows: EstandarRow[] } {
  const batches: EstandarBatch[] = [];
  const rows: EstandarRow[] = [];
  let rowId = 0;
  const candidates = flightsList.filter((f) => f.status === 'COMPLETADO' && f.passengerCount >= 6).slice(-6);
  candidates.forEach((f, bi) => {
    const pax = passengers.filter((p) => p.flightId === f.id);
    const day = f.flightDate ?? today;
    const created = limaInstant(day, 20, bi * 5);
    let ready = 0, pending = 0, low = 0;
    const batchId = bi + 1;
    pax.forEach((p, i) => {
      const fields = Object.fromEntries(ESTANDAR_KEYS.map((k) => [k, ''])) as Record<string, string>;
      const complete = bi % 3 !== 2 || i % 3 !== 0;
      const conclusion = rng.chance(0.65) ? 'SIN RIESGO' : rng.chance(0.6) ? 'RIESGO MEDIO' : 'RIESGO ALTO';
      Object.assign(fields, {
        fecha_hora: fmtDateTime(f.departureTime), codigo_acta: '', link_acta: '', area_perfilamiento: rng.pick(AREAS),
        responsable: 'IVÁN TORRES', vuelo_codnum: f.flightCode, tipo_pax: paxType(p.passengerType), nombre_pax: [p.firstName, p.middleName].filter(Boolean).join(' '),
        apellidos_pax: p.lastName, sexo: sexLabel(p.sex === 'Femenino' ? 'F' : 'M'), tipo_documento: mapDocType(p.documentType),
        numero_documento: p.documentNumber === 'S/N' ? '' : p.documentNumber, nacionalidad: p.nationality,
        motivo_riesgo: conclusion === 'SIN RIESGO' ? '' : rng.pick(MOTIVOS),
        conclusion_perfilamiento: complete ? conclusion : '',
        acciones_perfilamiento: complete ? (conclusion === 'RIESGO ALTO' && rng.chance(0.7) ? 'PERFILAMIENTO SECUNDARIO' : 'NO DERIVAR A PERFILAMIENTO SECUNDARIO') : '',
      });
      if (estandarFieldErrors(fields).length) pending++;
      else ready++;
      if (fields['conclusion_perfilamiento'] === 'SIN RIESGO') low++;
      rows.push({ id: ++rowId, batchId, rowIndex: i + 1, passengerId: p.id, flightId: f.id, fields, loadedBy: 'Iván Torres · inspector.api', loadedUsername: 'inspector.api' });
    });
    batches.push({
      id: batchId, fileName: `VUELO ${f.flightCode} ${day}`, originalName: `Precarga ${f.flightCode} ${day}`, sheetName: 'vuelo', source: 'vuelo',
      flightCode: f.flightCode, flightDate: day, areaLabel: 'Sala de perfilamiento', periodLabel: day, shift: '', loadedUsername: 'inspector.api',
      importedBy: 'Iván Torres · inspector.api', status: pending ? 'PARCIAL' : 'PROCESADO', totalRows: pax.length, importedRows: pax.length,
      withConclusion: ready, withoutConclusion: pending, lowRisk: low, createdAt: created, updatedAt: created,
    });
  });
  return { batches, rows };
}
