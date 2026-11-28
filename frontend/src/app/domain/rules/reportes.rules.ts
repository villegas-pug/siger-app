// Cálculo de los tableros de Reportes y Estadísticas (réplica de apps/reportes/dashboards.py y views.py) sobre un dataset del periodo.
// Todas las funciones son puras: el componente aplica los filtros cruzados y vuelve a calcular KPIs, gráficos y tablas.
import { LabelN } from '../models/common.model';
import { addDays, diffDays } from '../../shared/utils/dates';
import { fold } from '../../shared/utils/text';

export interface EscritorioItem { fecha: string; nacionalidad: string; sexo: string; edad: number | null; ciudad: string; aerolinea: string; resultado: string; accion: string; alerta: string; analista: string; documento: string }
export interface EstandarItem { fecha: string; nacionalidad: string; sexo: string; conclusion: string; acciones: string; movimiento: string; motivo: string; documento: string; nombre: string; zona: string }
export interface SecundarioItem { fecha: string; nacionalidad: string; sexo: string; edad: number | null; origen: string; accion: string; aerolinea: string; ciudad: string; status: string; finalResult: string; riskEvaluation: string; minutos: number | null; alerta: boolean; comunicacion: boolean; inspector: string; documento: string }
export interface PasajeroItem { passengerId?: number; fecha: string; nacionalidad: string; nivel: string; score: number; sim: boolean; nombre: string; documento: string; vuelo: string }
export interface VueloItem { fecha: string; codigo: string; aerolinea: string; ruta: string; operacion: string; pax: number; nivel: string }
export interface CasoItem { fecha: string; tipo: string; nivel: string }

export interface ReportDataset {
  period: { from: string; to: string; days: number };
  escritorio: EscritorioItem[];
  estandar: EstandarItem[];
  secundario: SecundarioItem[];
  pasajeros: PasajeroItem[];
  vuelos: VueloItem[];
  casos: CasoItem[];
  anulaciones: number;
  equipos: LabelN[];
}

export interface Kpi { code: string; label: string; value: string; hint: string }

const pct = (n: number, d: number, dec = 2) => (d ? Math.round((n * 10 ** (dec + 2)) / d) / 10 ** dec : 0);
const fmtPct = (n: number) => `${n.toLocaleString('es-PE', { maximumFractionDigits: 2 })} %`;

export function countBy<T>(items: T[], key: (t: T) => string): LabelN[] {
  const m = new Map<string, number>();
  for (const it of items) {
    const k = key(it) || 'Sin dato';
    m.set(k, (m.get(k) ?? 0) + 1);
  }
  return [...m.entries()].map(([label, n]) => ({ label, n })).sort((a, b) => b.n - a.n);
}

/** Top N + "Otros" (dashboards.py). */
export function topWithOthers(list: LabelN[], n: number): LabelN[] {
  if (list.length <= n) return list;
  const rest = list.slice(n).reduce((s, x) => s + x.n, 0);
  return [...list.slice(0, n), { label: 'Otros', n: rest }];
}

export function daysOf(from: string, to: string): string[] {
  const out: string[] = [];
  for (let d = from; d <= to; d = addDays(d, 1)) out.push(d);
  return out;
}

export function dailySeries<T extends { fecha: string }>(items: T[], days: string[]): number[] {
  const m = new Map<string, number>();
  for (const it of items) m.set(it.fecha, (m.get(it.fecha) ?? 0) + 1);
  return days.map((d) => m.get(d) ?? 0);
}

export function ageBand(age: number | null): string {
  if (age === null || Number.isNaN(age)) return 'Sin edad';
  if (age < 18) return '<18';
  if (age <= 22) return '18–22';
  if (age <= 27) return '23–27';
  if (age <= 32) return '28–32';
  if (age <= 37) return '33–37';
  if (age <= 42) return '38–42';
  if (age <= 59) return '43–59';
  return '60+';
}
export const AGE_ORDER = ['<18', '18–22', '23–27', '28–32', '33–37', '38–42', '43–59', '60+', 'Sin edad'];

// ---------------- Escritorio (dashboards.py:215-397) ----------------
const ESC_RISK = new Set(['ALTO', 'RIESGO MEDIO', 'MEDIO', 'CON RIESGO', 'PERSONA DE RIESGO']);
export const escRisk = (r: EscritorioItem) => ESC_RISK.has(fold(r.resultado));
export const escDerivado = (r: EscritorioItem) => /SECUNDARIO|DERIV/.test(fold(r.accion)) || escRisk(r);
export const escAlerta = (r: EscritorioItem) => !!r.alerta && !['NO', 'N/A', '-', ''].includes(fold(r.alerta));

export function escritorioDashboard(rows: EscritorioItem[], actas: SecundarioItem[], days: string[]) {
  const risk = rows.filter(escRisk);
  const deriv = rows.filter(escDerivado);
  const derivDocs = new Set(deriv.map((r) => fold(r.documento)).filter(Boolean));
  const confirmed = new Set(actas.filter((a) => a.status === 'EMITIDA' && a.finalResult === 'PERSONA DE RIESGO' && derivDocs.has(fold(a.documento))).map((a) => fold(a.documento)));
  const analysts = countBy(rows, (r) => r.analista);
  const kpis: Kpi[] = [
    { code: 'ESC-01', label: 'Perfilamientos realizados', value: String(rows.length), hint: 'conteo de registros' },
    { code: 'ESC-02', label: 'Personas con riesgo', value: String(risk.length), hint: 'ALTO / RIESGO MEDIO' },
    { code: 'ESC-03', label: 'Tasa de riesgo', value: fmtPct(pct(risk.length, rows.length)), hint: '%' },
    { code: 'ESC-04', label: 'Derivados a Secundario', value: String(deriv.length), hint: 'inferido' },
    { code: 'ESC-05', label: 'Tasa confirmación Secundario', value: fmtPct(pct(confirmed.size, derivDocs.size)), hint: `${confirmed.size} confirmados` },
    { code: 'ESC-06', label: 'Alertas ATSG/migratorias', value: String(rows.filter(escAlerta).length), hint: 'con alerta registrada' },
    { code: 'ESC-07', label: 'Analistas activos', value: String(analysts.length), hint: 'productividad en tabla' },
    { code: 'ESC-08', label: 'Variación mens. volumen', value: monthlyVariation(rows), hint: 'mes actual vs anterior' },
  ];
  const productividad = analysts.slice(0, 12).map((a) => {
    const activeDays = new Set(rows.filter((r) => (r.analista || 'Sin dato') === a.label).map((r) => r.fecha)).size;
    return { analista: a.label, perfilamientos: a.n, dias: activeDays, porDia: activeDays ? Math.round((a.n / activeDays) * 10) / 10 : 0 };
  });
  return {
    kpis,
    riesgoVsNo: [{ label: 'Con riesgo', n: risk.length }, { label: 'Sin riesgo', n: rows.length - risk.length }],
    tendencia: dailySeries(rows, days),
    sexo: countBy(risk, (r) => r.sexo),
    ciudad: topWithOthers(countBy(risk, (r) => r.ciudad), 7),
    nacionalidad: topWithOthers(countBy(risk, (r) => r.nacionalidad), 8),
    edad: sortBands(countBy(risk, (r) => ageBand(r.edad))),
    aerolinea: countBy(risk, (r) => r.aerolinea).slice(0, 10),
    productividad,
    cruce: countBy(rows, (r) => `${r.nacionalidad || 'Sin dato'} · ${r.ciudad || 'Sin dato'}`).slice(0, 12),
  };
}

function monthlyVariation(rows: { fecha: string }[]): string {
  if (!rows.length) return '—';
  const months = [...new Set(rows.map((r) => r.fecha.slice(0, 7)))].sort();
  const cur = months[months.length - 1];
  const [y, m] = cur.split('-').map(Number);
  const prev = `${m === 1 ? y - 1 : y}-${String(m === 1 ? 12 : m - 1).padStart(2, '0')}`;
  const a = rows.filter((r) => r.fecha.startsWith(cur)).length;
  const b = rows.filter((r) => r.fecha.startsWith(prev)).length;
  if (!a && !b) return '—';
  if (!b) return '100 %';
  return fmtPct(pct(a - b, b));
}

function sortBands(list: LabelN[]): LabelN[] {
  return AGE_ORDER.map((b) => list.find((x) => x.label === b)).filter((x): x is LabelN => !!x);
}

// ---------------- Estándar (dashboards.py:400-552) ----------------
export function estandarLevel(conclusion: string): 'EXTREMO' | 'ALTO' | 'MEDIO' | 'BAJO' | 'SIN DATO' | 'OTRO' {
  const c = fold(conclusion);
  if (!c) return 'SIN DATO';
  if (c.includes('EXTREM')) return 'EXTREMO';
  if (c.includes('ALTO') || c === 'RELEVANTE') return 'ALTO';
  if (c.includes('MEDIO') || c.includes('OBSERVADO')) return 'MEDIO';
  if (c.includes('SIN RIESGO') || c.includes('BAJO') || c === 'PENDIENTE') return 'BAJO';
  return 'OTRO';
}
/** Derivado: acción de perfilamiento secundario. "NO DERIVAR…" no cuenta (DEV-22). */
export const estDerivado = (r: EstandarItem) => !fold(r.acciones).startsWith('NO ') && /SECUNDARIO|DERIV/.test(fold(r.acciones));

export function estandarDashboard(rows: EstandarItem[], actas: SecundarioItem[]) {
  const level = (r: EstandarItem) => estandarLevel(r.conclusion);
  const ae = rows.filter((r) => level(r) === 'ALTO' || level(r) === 'EXTREMO');
  const deriv = rows.filter(estDerivado);
  const aeDeriv = ae.filter(estDerivado);
  const derivDocs = new Set(deriv.map((r) => fold(r.documento)).filter(Boolean));
  const confirmed = new Set(actas.filter((a) => a.status === 'EMITIDA' && a.finalResult === 'PERSONA DE RIESGO' && derivDocs.has(fold(a.documento))).map((a) => fold(a.documento)));
  const movs = countBy(rows, (r) => r.movimiento);
  const kpis: Kpi[] = [
    { code: 'EST-01', label: 'Perfilamientos realizados', value: String(rows.length), hint: 'filas de cargas estándar' },
    { code: 'EST-02', label: 'Movimiento top', value: String(movs[0]?.n ?? 0), hint: movs[0]?.label ?? '—' },
    { code: 'EST-03', label: '% Bajo', value: fmtPct(pct(rows.filter((r) => level(r) === 'BAJO').length, rows.length)), hint: 'sin riesgo / bajo' },
    { code: 'EST-04', label: 'Alto + Extremo', value: String(ae.length), hint: 'conclusión' },
    { code: 'EST-05', label: 'Derivados a Secundario', value: String(deriv.length), hint: `${fmtPct(pct(deriv.length, rows.length))} del total` },
    { code: 'EST-06', label: 'Derivación Alto/Extremo', value: fmtPct(pct(aeDeriv.length, ae.length)), hint: `${aeDeriv.length}/${ae.length}` },
    { code: 'EST-07', label: 'Confirmación Secundario', value: fmtPct(pct(confirmed.size, derivDocs.size)), hint: `${confirmed.size} confirmados` },
    { code: 'EST-08', label: 'Entrevistas (aprox.)', value: String(rows.filter((r) => fold(r.acciones).includes('ENTREVIST')).length), hint: 'acciones con entrevista' },
  ];
  const levels = ['BAJO', 'MEDIO', 'ALTO', 'EXTREMO'];
  const movLabels = movs.map((m) => m.label);
  return {
    kpis,
    movimiento: movs,
    nivel: countBy(rows, (r) => level(r)).filter((x) => x.n > 0),
    derivados: [{ label: 'Derivados', n: deriv.length }, { label: 'No derivados', n: rows.length - deriv.length }],
    derivSexo: countBy(deriv, (r) => r.sexo),
    derivNacionalidad: topWithOthers(countBy(deriv, (r) => r.nacionalidad), 8),
    nivelMovimiento: { movimientos: movLabels, series: levels.map((l) => ({ name: l, data: movLabels.map((m) => rows.filter((r) => level(r) === l && (r.movimiento || 'Sin dato') === m).length) })) },
    motivosNoDerivacion: countBy(ae.filter((r) => !estDerivado(r)), (r) => r.motivo || 'Sin motivo registrado'),
    calidad: ae.filter((r) => !estDerivado(r)).slice(0, 40),
  };
}

// ---------------- Secundario (dashboards.py:555-734) ----------------
export const secRisk = (a: SecundarioItem) => a.finalResult === 'PERSONA DE RIESGO' || a.riskEvaluation === 'ALTO' || a.riskEvaluation === 'EXTREMO';

export function origenDe(request: string): string {
  const r = fold(request);
  if (!r) return 'Sin origen';
  if (r.includes('ESCRITORIO')) return 'Escritorio';
  if (r.includes('ESTANDAR') || r.includes('CAMPO')) return 'Estándar';
  if (r.includes('ATENAS')) return 'Punto Atenas';
  if (r.includes('HIT')) return 'HIT / alerta';
  if (r.includes('SEGURIDAD')) return 'Fuentes de seguridad';
  return 'Otras fuentes';
}

export function secundarioDashboard(rows: SecundarioItem[], days: string[]) {
  const risk = rows.filter(secRisk);
  const origenes = countBy(rows, (r) => r.origen);
  const porOrigen = origenes.map((o) => {
    const items = rows.filter((r) => r.origen === o.label);
    return { label: o.label, casos: items.length, tasa: pct(items.filter(secRisk).length, items.length) };
  });
  const best = [...porOrigen].sort((a, b) => b.tasa - a.tasa || b.casos - a.casos)[0];
  const tiempos = rows.map((r) => r.minutos).filter((m): m is number => m !== null);
  const kpis: Kpi[] = [
    { code: 'SEC-01', label: 'Perfilamientos secundarios', value: String(rows.length), hint: 'actas del periodo' },
    { code: 'SEC-02', label: 'Personas de riesgo', value: String(risk.length), hint: 'resultado o evaluación' },
    { code: 'SEC-03', label: 'Tasa de riesgo', value: fmtPct(pct(risk.length, rows.length)), hint: '%' },
    { code: 'SEC-04', label: 'Orígenes distintos', value: String(origenes.length), hint: 'solicitud de perfilamiento' },
    { code: 'SEC-05', label: 'Mejor tasa por origen', value: best ? fmtPct(best.tasa) : '—', hint: best?.label ?? '—' },
    { code: 'SEC-06', label: 'Tipos de acción', value: String(countBy(rows, (r) => r.accion).length), hint: 'acciones adoptadas' },
    { code: 'SEC-07', label: 'Tiempo medio (min)', value: tiempos.length ? String(Math.round(tiempos.reduce((s, x) => s + x, 0) / tiempos.length)) : '—', hint: 'creación → emisión' },
    { code: 'SEC-08', label: 'Alertas / comunicaciones', value: String(rows.filter((r) => r.alerta).length), hint: `${rows.filter((r) => r.comunicacion).length} comunicaciones aprox.` },
  ];
  return {
    kpis,
    riesgoVsNo: [{ label: 'Con riesgo', n: risk.length }, { label: 'Sin riesgo', n: rows.length - risk.length }],
    porOrigen,
    sexo: countBy(risk, (r) => r.sexo),
    nacionalidad: topWithOthers(countBy(rows, (r) => r.nacionalidad), 6),
    acciones: countBy(rows, (r) => r.accion),
    aerolinea: countBy(rows, (r) => r.aerolinea).slice(0, 10),
    edad: sortBands(countBy(risk, (r) => ageBand(r.edad))),
    tendencia: dailySeries(rows, days),
    procedencia: countBy(rows, (r) => `${r.ciudad || 'Sin dato'} → ${r.nacionalidad || 'Sin dato'}`).slice(0, 15),
  };
}

// ---------------- Riesgo ATSG, Volúmenes y Estadísticas (views.py:110-284) ----------------
export function riesgoAtsg(ds: ReportDataset) {
  const lvl = (n: string) => ds.pasajeros.filter((p) => p.nivel === n).length;
  return {
    kpis: [
      { code: 'R-1', label: 'Riesgo extremo', value: String(lvl('EXTREMO')), hint: 'Pasajeros priorizados' },
      { code: 'R-2', label: 'Riesgo alto', value: String(lvl('ALTO')), hint: 'Requieren control' },
      { code: 'R-3', label: 'Riesgo medio', value: String(lvl('MEDIO')), hint: 'Monitoreo' },
      { code: 'R-4', label: 'Riesgo bajo', value: String(lvl('BAJO')), hint: 'Sin incidencias' },
      { code: 'R-5', label: 'Alertas SIM', value: String(ds.pasajeros.filter((p) => p.sim).length), hint: 'Pasajeros con alerta' },
      { code: 'R-6', label: 'Casos ATSG/SIM', value: String(ds.casos.length), hint: `${ds.anulaciones} anulaciones SIM` },
    ] satisfies Kpi[],
    priorizados: [...ds.pasajeros].sort((a, b) => b.score - a.score).slice(0, 12),
    nacionalidadesAlto: countBy(ds.pasajeros.filter((p) => p.nivel === 'ALTO' || p.nivel === 'EXTREMO'), (p) => p.nacionalidad).slice(0, 10),
    vuelosRiesgo: ds.vuelos.filter((v) => v.nivel === 'ALTO' || v.nivel === 'EXTREMO').sort((a, b) => b.pax - a.pax).slice(0, 12),
    casosTipo: countBy(ds.casos, (c) => c.tipo).slice(0, 10),
  };
}

export function volumenes(ds: ReportDataset, days: string[]) {
  const emitidas = ds.secundario.filter((a) => a.status === 'EMITIDA');
  const estAlto = ds.estandar.filter((r) => ['ALTO', 'EXTREMO'].includes(estandarLevel(r.conclusion))).length;
  const inspectores = countBy(ds.secundario, (a) => a.inspector).slice(0, 8).map((x) => ({ responsable: x.label, origen: 'Acta / secundario', cantidad: x.n }));
  const equipos = ds.equipos.slice(0, 8).map((x) => ({ responsable: x.label || 'Sala API', origen: 'Perfilamiento estándar', cantidad: x.n }));
  return {
    kpis: [
      { code: 'V-1', label: 'Escritorio', value: String(ds.escritorio.length), hint: `${ds.escritorio.filter(escRisk).length} con riesgo` },
      { code: 'V-2', label: 'Estándar API', value: String(ds.estandar.length), hint: `${ds.estandar.filter((r) => estandarLevel(r.conclusion) !== 'SIN DATO').length} con conclusión` },
      { code: 'V-3', label: 'Secundario', value: String(ds.secundario.length), hint: `${ds.secundario.filter((a) => a.origen === 'Estándar').length} derivados desde estándar` },
      { code: 'V-4', label: 'Actas emitidas', value: String(emitidas.length), hint: 'solo EMITIDAS' },
      { code: 'V-5', label: 'Alto en estándar', value: String(estAlto), hint: 'alto + extremo' },
      { code: 'V-6', label: 'Pasajeros ATSG', value: String(ds.pasajeros.length), hint: `${ds.vuelos.length} vuelos` },
    ] satisfies Kpi[],
    diaria: days.map((d) => ({
      fecha: d,
      escritorio: ds.escritorio.filter((r) => r.fecha === d).length,
      estandar: ds.estandar.filter((r) => r.fecha === d).length,
      secundario: ds.secundario.filter((r) => r.fecha === d).length,
      actas: emitidas.filter((r) => r.fecha === d).length,
    })),
    resultadoActas: countBy(emitidas, (a) => a.finalResult),
    responsables: [...inspectores, ...equipos],
  };
}

export function estadisticas(ds: ReportDataset, days: string[]) {
  const scored = ds.pasajeros.filter((p) => p.score > 0);
  const avg = scored.length ? Math.round((scored.reduce((s, p) => s + p.score, 0) / scored.length) * 10) / 10 : 0;
  const emitidas = ds.secundario.filter((a) => a.status === 'EMITIDA');
  const altoDia = (d: string) => ds.pasajeros.filter((p) => p.fecha === d && (p.nivel === 'ALTO' || p.nivel === 'EXTREMO')).length;
  const band = (s: number) => (s >= 80 ? '80+' : s >= 50 ? '50-79' : s >= 20 ? '20-49' : s >= 1 ? '1-19' : 'Sin score');
  return {
    kpis: [
      { code: 'G-1', label: 'Pasajeros', value: String(ds.pasajeros.length), hint: `Score promedio ${avg} · cobertura ${pct(scored.length, ds.pasajeros.length, 1)} %` },
      { code: 'G-2', label: 'Vuelos', value: String(ds.vuelos.length), hint: `${ds.vuelos.filter((v) => v.nivel === 'ALTO' || v.nivel === 'EXTREMO').length} con riesgo alto` },
      { code: 'G-3', label: 'Perfilamientos', value: String(ds.escritorio.length + ds.estandar.length), hint: 'escritorio + estándar' },
      { code: 'G-4', label: 'Secundario / actas', value: String(ds.secundario.length), hint: `${emitidas.length} emitidas` },
      { code: 'G-5', label: 'Casos de riesgo', value: String(ds.casos.length), hint: `${ds.pasajeros.filter((p) => p.sim).length} alertas SIM` },
      { code: 'G-6', label: 'Anulaciones SIM', value: String(ds.anulaciones), hint: 'movimientos anulados' },
    ] satisfies Kpi[],
    tendencia: { dias: days, pasajeros: dailySeries(ds.pasajeros, days), alto: days.map(altoDia), actas: dailySeries(emitidas, days) },
    distribucion: ['EXTREMO', 'ALTO', 'MEDIO', 'BAJO'].map((l) => ({ label: l, n: ds.pasajeros.filter((p) => p.nivel === l).length })),
    volumenes: [
      { label: 'Escritorio', n: ds.escritorio.length },
      { label: 'Estándar', n: ds.estandar.length },
      { label: 'Secundario', n: ds.secundario.length },
      { label: 'Actas', n: emitidas.length },
    ],
    resultadoActas: countBy(emitidas, (a) => a.finalResult),
    rangosScore: ['80+', '50-79', '20-49', '1-19', 'Sin score'].map((b) => ({ label: b, n: ds.pasajeros.filter((p) => band(p.score) === b).length })),
    nacionalidades: countBy(ds.pasajeros, (p) => p.nacionalidad).slice(0, 10),
    casosTipo: countBy(ds.casos, (c) => c.tipo),
  };
}

/** Periodo de reportes (views.py:21-45): desde > hasta se intercambian y el rango se limita a 90 días. */
export function clampReportPeriod(from: string, to: string): { from: string; to: string; clamped: boolean } {
  let a = from, b = to;
  if (a > b) [a, b] = [b, a];
  if (diffDays(a, b) > 90) return { from: addDays(b, -90), to: b, clamped: true };
  return { from: a, to: b, clamped: false };
}
