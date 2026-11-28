// Dataset de Reportes y Estadísticas para el periodo (reportes/views.py). El cálculo de indicadores ocurre en domain/rules/reportes.rules.ts.
import { ReportDataset, origenDe } from '../../domain/rules/reportes.rules';
import { clampReportPeriod } from '../../domain/rules/reportes.rules';
import { addDays, ageAt, dateOf, diffDays, parseFlexibleDate } from '../../shared/utils/dates';
import { MockCtx, RouteDef } from './mock-http';
import { flightMoment } from './flight-moment';

const SEX: Record<string, string> = { F: 'Femenino', M: 'Masculino', FEMENINO: 'Femenino', MASCULINO: 'Masculino', Femenino: 'Femenino', Masculino: 'Masculino' };

function parseDmy(v: string): string | null {
  const m = (v || '').match(/^(\d{2})\/(\d{2})\/(\d{4})/);
  return m ? `${m[3]}-${m[2]}-${m[1]}` : null;
}

function inRange(d: string | null, from: string, to: string): d is string {
  return !!d && d >= from && d <= to;
}

function dataset(ctx: MockCtx): ReportDataset {
  const today = ctx.today;
  const rawFrom = parseFlexibleDate(ctx.q('from')) ?? addDays(today, -6);
  const rawTo = parseFlexibleDate(ctx.q('to')) ?? today;
  const { from, to } = clampReportPeriod(rawFrom, rawTo);
  const d = ctx.data;
  const flights = new Map(d.flights.map((f) => [f.id, f]));
  const batches = new Map(d.escBatches.map((b) => [b.id, b]));
  const estBatches = new Map(d.estBatches.map((b) => [b.id, b]));
  const flightByCode = new Map(d.flights.map((f) => [f.flightCode, f]));

  const escritorio = d.escRows.flatMap((r) => {
    const b = batches.get(r.batchId);
    const fecha = b?.sendDate ?? dateOf(b?.createdAt);
    if (!inRange(fecha, from, to)) return [];
    const f = r.fields;
    if (!f['numero_documento'] && !f['nombres'] && !f['apellido1']) return [];
    const birth = parseDmy(f['fecha_nacimiento']);
    const edad = f['edad'] ? +f['edad'] : birth ? ageAt(birth, to) : null;
    return [{
      fecha, nacionalidad: f['nacionalidad1'], sexo: SEX[f['sexo']] ?? f['sexo'], edad, ciudad: (f['procedencia_destino'] || '').split(/\/|→|->|-/)[0].trim(),
      aerolinea: f['empresa_transporte'], resultado: f['resultado_escritorio'], accion: f['accion_recomendada'], alerta: f['tipo_alerta_migratoria'] || f['descripcion_alerta_migratoria'],
      analista: f['servidor_perfilamiento'], documento: f['numero_documento'],
    }];
  });

  const estandar = d.estRows.flatMap((r) => {
    const b = estBatches.get(r.batchId);
    const fecha = dateOf(b?.createdAt);
    if (!inRange(fecha, from, to)) return [];
    const f = r.fields;
    const fl = r.flightId ? flights.get(r.flightId) : flightByCode.get(f['vuelo_codnum']);
    const op = fl?.operationType;
    return [{
      fecha, nacionalidad: f['nacionalidad'], sexo: SEX[f['sexo']] ?? f['sexo'], conclusion: f['conclusion_perfilamiento'], acciones: f['acciones_perfilamiento'],
      movimiento: op === 'LLEGADA' ? 'Llegadas' : op === 'SALIDA' ? 'Salidas' : op ? 'Tránsito' : 'Sin dato', motivo: f['motivo_riesgo'],
      documento: f['numero_documento'], nombre: `${f['apellidos_pax']}, ${f['nombre_pax']}`, zona: f['area_perfilamiento'],
    }];
  });

  const secundario = d.actas.flatMap((a) => {
    const fecha = dateOf(a.createdAt);
    if (!inRange(fecha, from, to)) return [];
    const f = a.form;
    const adm = (f.validacionAdmitido || '').toUpperCase();
    const minutos = a.issuedAt ? Math.round((new Date(a.issuedAt).getTime() - new Date(a.createdAt).getTime()) / 60000) : null;
    return [{
      fecha, nacionalidad: a.passengerNationality, sexo: SEX[f.sex] ?? f.sex, edad: f.age ? +f.age : null, origen: origenDe(f.request),
      accion: adm === 'ADMITIDO' ? 'Ingreso autorizado / admitido' : adm === 'NO ADMITIDO' ? 'Inadmisión' : a.finalResult,
      aerolinea: f.airline, ciudad: f.origin, status: a.status, finalResult: a.finalResult, riskEvaluation: a.riskEvaluation,
      minutos: minutos !== null && minutos >= 0 && minutos <= 1440 ? minutos : null, alerta: f.riskAlertText === 'SÍ',
      comunicacion: !!(f.xAtenas || f.xOpen), inspector: a.inspectorName || 'Sin inspector', documento: a.passengerDocument,
    }];
  });

  const vuelos = d.flights.flatMap((f) => {
    const fecha = dateOf(flightMoment(f));
    if (!inRange(fecha, from, to)) return [];
    return [{ fecha, codigo: f.flightCode, aerolinea: f.airline, ruta: `${f.originCode}-${f.destinationCode}`, operacion: f.operationType, pax: f.passengerCount, nivel: f.riskLevel }];
  });
  const vueloIds = new Set(d.flights.filter((f) => inRange(dateOf(flightMoment(f)), from, to)).map((f) => f.id));
  const pasajeros = d.passengers.flatMap((p) => {
    if (!p.flightId || !vueloIds.has(p.flightId)) return [];
    const f = flights.get(p.flightId)!;
    return [{ fecha: dateOf(flightMoment(f))!, passengerId: p.id, nacionalidad: p.nationality, nivel: p.riskLevel, score: p.score, sim: p.simAlertState, nombre: p.fullName, documento: p.documentNumber, vuelo: f.flightCode }];
  });

  const caseTypeLabel: Record<string, string> = {
    CONTACTO_TELEFONO: 'Teléfono PNR compartido', CONTACTO_CORREO: 'Correo PNR compartido', RUTA_RECURRENTE: 'Ruta recurrente (30 días)',
    VIAJES_COINCIDENTES: 'Viajes coincidentes', SIM_ANULACION: 'Movimiento migratorio anulado SIM',
  };
  const casos = d.cases.flatMap((c) => {
    const fecha = dateOf(c.lastDate ?? c.firstDate);
    return inRange(fecha, from, to) ? [{ fecha, tipo: caseTypeLabel[c.caseType] ?? c.caseType, nivel: c.linkLevel }] : [];
  });
  const anulaciones = d.sim.filter((s) => inRange(dateOf(s.annulmentDate), from, to)).length;
  const equipos = (() => {
    const m = new Map<string, number>();
    for (const r of estandar) m.set(r.zona || 'Sala API', (m.get(r.zona || 'Sala API') ?? 0) + 1);
    return [...m.entries()].map(([label, n]) => ({ label, n })).sort((a, b) => b.n - a.n);
  })();

  return { period: { from, to, days: diffDays(from, to) + 1 }, escritorio, estandar, secundario, pasajeros, vuelos, casos, anulaciones, equipos };
}

export const REPORTES_ROUTES: RouteDef[] = [
  { method: 'GET', pattern: '/api/reportes/datos', access: ['reportes', 'estadisticas'], handler: dataset },
];
