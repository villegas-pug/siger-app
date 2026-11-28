// Pruebas unitarias de las reglas de dominio: deben reproducir el comportamiento de la v1 (ver referencias en cada bloque).
import { describe, expect, it } from 'vitest';
import { ConsolidadoValidationError, parseConsolidado, SheetInput } from './escritorio-import.rules';
import { conclusionHallazgo, expedienteLabel, normalizeOfficialNumber, purgeKind, normalizeAdmitido, recommendationFor, actaFinalReadiness, emptyActaForm, validateActaForIssue } from './acta.rules';
import { canCorrectIssuedActas, canDeleteDrafts, defaultModulesForRole, firstAllowedHome, MODULE_KEYS, moduleForPath, modulesForUser } from './access.rules';
import { newPasswordErrors, passwordStrength } from './password.rules';
import { queryKind } from './search.rules';
import { riskLevelForScore, scorePassenger } from './score.rules';
import { fold, compact } from '../../shared/utils/text';
import { normalizeAtenas, validateAtenas } from './registros.rules';
import { estandarFieldErrors, mapDocType, sexLabel } from './estandar.rules';
import { countryIso2, nationalityLabel } from './countries';
import { ATENAS_DEFAULTS } from './registros.rules';

describe('Motor de score v3.3.53 (riesgo/services.py)', () => {
  it('suma las reglas y clasifica: ingresos=1 (+2), CO (+2), viaja solo (+2), efectivo (+2), reserva mismo día (+3), edad 30 (+1), one-way (+2), LA (+2) = 16 ALTO', () => {
    const r = scorePassenger({
      ingresos30d: 1, nationalityCode: 'CO', nationality: 'COLOMBIA', flightPassengerCount: 1, formOfPayment: 'CASH', pnr: '',
      operationalDate: '2026-11-27T10:00:00Z', bookedAt: '2026-11-27T08:00:00Z', age: 30, isOneWay: true, hasAtsgHit: false,
      simAlertState: false, carrier: 'LA',
    });
    expect(r.total).toBe(16);
    expect(r.level).toBe('ALTO');
    expect(r.factors).toContain('Pago efectivo (+2)');
    expect(r.factors).toContain('Aerolínea de interés (LA) (+2)');
  });

  it('niveles: 9 ALTO, 5 MEDIO, 4 BAJO; nunca EXTREMO', () => {
    expect(riskLevelForScore(9)).toBe('ALTO');
    expect(riskLevelForScore(5)).toBe('MEDIO');
    expect(riskLevelForScore(4)).toBe('BAJO');
  });

  it('hit ATSG suma +9 aunque no haya otras reglas', () => {
    const r = scorePassenger({ ingresos30d: 0, nationalityCode: 'PE', nationality: 'PERU', flightPassengerCount: null, formOfPayment: '', pnr: '', operationalDate: null, bookedAt: null, age: 60, isOneWay: false, hasAtsgHit: true, simAlertState: false, carrier: null });
    expect(r.total).toBe(9);
    expect(r.level).toBe('ALTO');
  });
});

describe('Correlativo oficial (actas/views.py:805-832)', () => {
  it('acepta correlativo corto, año y número completo', () => {
    expect(normalizeOfficialNumber('3239', 2026).value).toBe('0003239-2026-APIS-MIGRACIONES');
    expect(normalizeOfficialNumber('3239-2026', 2026).value).toBe('0003239-2026-APIS-MIGRACIONES');
    expect(normalizeOfficialNumber('3239/2026', 2026).value).toBe('0003239-2026-APIS-MIGRACIONES');
    expect(normalizeOfficialNumber('0003239-2026-APIS-MIGRACIONES', 2026).value).toBe('0003239-2026-APIS-MIGRACIONES');
  });

  it('mensajes de error literales', () => {
    expect(normalizeOfficialNumber('', 2026).error).toBe('Ingrese el número correlativo del acta.');
    expect(normalizeOfficialNumber('abc', 2026).error).toContain('Formato inválido.');
    expect(normalizeOfficialNumber('0', 2026).error).toBe('El correlativo debe ser un número entero mayor a cero.');
    expect(normalizeOfficialNumber('5-1999', 2026).error).toBe('El año del acta no es válido.');
  });
});

describe('Hallazgo del acta (document.py:140-176)', () => {
  const base = emptyActaForm('2026-11-27', '10:00', { blank: true });
  it('en blanco sin resultado → SIN REGISTRO; no riesgo → SIN HALLAZGO', () => {
    expect(conclusionHallazgo(base, true)).toBe('SIN REGISTRO');
    expect(conclusionHallazgo({ ...base, apiResult: 'PERSONA SIN RIESGO' }, false)).toBe('SIN HALLAZGO');
  });
  it('solo 48 → inadmisión; solo 49 → impedimento de salida; mixto → medida combinada', () => {
    const f48 = { ...base, apiResult: 'PERSONA DE RIESGO', artCause: '48.1.g', legal: '', impedimentsJson: '[{"code":"48.1.g","label":"48.1.g — No justificar"}]' };
    expect(conclusionHallazgo(f48, false)).toMatch(/^SE SUGIERE LA INADMISIÓN AL AMPARO DEL ARTÍCULO 48°/);
    const f49 = { ...f48, impedimentsJson: '[{"code":"49.2","label":"49.2 — Impedimento"}]' };
    expect(conclusionHallazgo(f49, false)).toMatch(/^SE SUGIERE EL IMPEDIMENTO DE SALIDA/);
    const mix = { ...f48, impedimentsJson: '[{"code":"48.1.g","label":"a"},{"code":"49.2","label":"b"}]' };
    expect(conclusionHallazgo(mix, false)).toMatch(/^SE SUGIERE LA MEDIDA MIGRATORIA/);
  });
  it('motivos en mayúsculas se anexan con EN ATENCIÓN A QUE', () => {
    const f = { ...base, apiResult: 'PERSONA DE RIESGO', justification: 'no justifica actividad', impedimentsJson: '[{"code":"48.1.g","label":"x"}]' };
    expect(conclusionHallazgo(f, false)).toContain(', EN ATENCIÓN A QUE NO JUSTIFICA ACTIVIDAD');
  });
});

describe('Estados y purga de actas', () => {
  it('purgeKind: borrador, antigua (≤3153 en 2026 o sin formato oficial), null para oficial posterior', () => {
    expect(purgeKind('BORRADOR', 'BOR-20261127-AAA111')).toBe('borrador');
    expect(purgeKind('EMITIDA', '0003153-2026-APIS-MIGRACIONES')).toBe('antigua');
    expect(purgeKind('EMITIDA', 'ACTA-20260310-7F2A')).toBe('antigua');
    expect(purgeKind('EMITIDA', '0003239-2026-APIS-MIGRACIONES')).toBeNull();
  });
  it('etiqueta de expediente y listo para Acta Final', () => {
    expect(expedienteLabel('BORRADOR', false, 0)).toBe('Editable · sin anexos');
    expect(expedienteLabel('EMITIDA', true, 2)).toBe('COMPLETA · 2 evidencias');
    expect(expedienteLabel('EMITIDA', false, 0)).toBe('Emitida · pendiente anexos');
    expect(actaFinalReadiness('EMITIDA', false, 1)).toBe('Debe cargar primero el acta firmada (sello de recepción en PDF).');
    expect(actaFinalReadiness('EMITIDA', true, 0)).toBe('Debe cargar al menos una evidencia o fotografía.');
    expect(actaFinalReadiness('EMITIDA', true, 1)).toBeNull();
  });
  it('admitido y recomendación derivada', () => {
    expect(normalizeAdmitido('SÍ')).toBe('ADMITIDO');
    expect(normalizeAdmitido('inadmision')).toBe('NO ADMITIDO');
    expect(recommendationFor('ADMITIDO')).toBe('ADMISIÓN');
  });
  it('validación al emitir: NO ADMITIDO exige observaciones; tránsito no exige PCM', () => {
    const f = { ...emptyActaForm('2026-11-27', '10:00'), area: 'TRÁNSITO', validacionAdmitido: 'NO ADMITIDO' };
    const v = validateActaForIssue(f, false);
    expect(v.ok).toBe(false);
    expect(v.fieldErrors.observaciones).toBe('Obligatorio al marcar NO ADMITIDO');
    expect(v.labels).toContain('Nombres');
  });
});

describe('Contraseñas (core/forms.py, usuarios/views.py)', () => {
  it('política propia con mensajes literales', () => {
    expect(newPasswordErrors('corta1')).toEqual(['La nueva contraseña debe tener al menos 10 caracteres.']);
    expect(newPasswordErrors('solo-letras-abc')).toEqual(['La contraseña debe incluir al menos una letra y un número.']);
    expect(newPasswordErrors('1234567890123')).toEqual(['Combine letras y números. No use solo letras o solo dígitos.']);
    expect(newPasswordErrors('Abcdefghij12')).toEqual([]);
  });
  it('medidor de fortaleza', () => {
    expect(passwordStrength('').label).toBe('Fortaleza: sin evaluar');
    expect(passwordStrength('Abcdefghij1!').label).toBe('Fortaleza: sólida');
    expect(passwordStrength('Abcdefghijklmn1!').label).toBe('Fortaleza: robusta');
  });
});

describe('Búsqueda global (apps/vuelos/search.py)', () => {
  it('clasifica consultas en el mismo orden que la v1', () => {
    expect(queryKind('LA2464')).toBe('flight');
    expect(queryKind('LIM-MAD')).toBe('route');
    expect(queryKind('juan@correo.test')).toBe('contact');
    expect(queryKind('45871236')).toBe('document');
    expect(queryKind('ABCDEF')).toBe('pnr');
    expect(queryKind('LIM')).toBe('airport');
    expect(queryKind('MARIA PEREZ')).toBe('name');
  });
  it('fold quita acentos y compact deja solo alfanumérico', () => {
    expect(fold('Ñandú')).toBe('NANDU');
    expect(compact('OB 126')).toBe('OB126');
  });
});

describe('Control de acceso (apps/usuarios/access.py)', () => {
  it('administrador ve los 15 módulos; Grupo Atenas solo sus módulos más dashboard y mapa', () => {
    const admin = { role: 'ADMINISTRADOR' as const, isSuperuser: false };
    expect(modulesForUser(admin, []).size).toBe(MODULE_KEYS.length);
    const atenas = { role: 'GRUPO_ATENAS' as const, isSuperuser: false };
    const allowed = modulesForUser(atenas, []);
    expect(allowed.has('atenas')).toBe(true);
    expect(allowed.has('vuelos')).toBe(false);
    expect(allowed.has('mapa')).toBe(true);
    expect(allowed.has('usuarios')).toBe(false);
  });
  it('matriz guardada reemplaza los defaults y nunca concede usuarios o auditoría', () => {
    const user = { role: 'INSPECTOR_API' as const, isSuperuser: false };
    const matrix = [
      { role: 'INSPECTOR_API' as const, moduleKey: 'campo' as const, allowed: true, updatedAt: '' },
      { role: 'INSPECTOR_API' as const, moduleKey: 'usuarios' as const, allowed: true, updatedAt: '' },
      { role: 'INSPECTOR_API' as const, moduleKey: 'vuelos' as const, allowed: false, updatedAt: '' },
    ];
    const allowed = modulesForUser(user, matrix);
    expect(allowed.has('campo')).toBe(true);
    expect(allowed.has('usuarios')).toBe(false);
    expect(allowed.has('vuelos')).toBe(false);
  });
  it('primera pantalla y rutas', () => {
    expect(firstAllowedHome({ role: 'ADMINISTRADOR', isSuperuser: false }, [])).toBe('/');
    expect(moduleForPath('/actas/nueva?mode=new')).toBe('secundario');
    expect(moduleForPath('/reportes/estadisticas')).toBe('estadisticas');
    expect(moduleForPath('/vuelos/pasajeros/3')).toBe('pasajeros');
    expect(moduleForPath('/vuelos/abc')).toBe('vuelos');
  });
  it('correcciones y borradores según perfil', () => {
    expect(canCorrectIssuedActas({ role: 'COORDINADOR_SALA_API', isSuperuser: false })).toBe(true);
    expect(canCorrectIssuedActas({ role: 'INSPECTOR_API', isSuperuser: false })).toBe(false);
    expect(canDeleteDrafts({ role: 'ANALISTA_SCM', isSuperuser: false })).toBe(true);
    expect(defaultModulesForRole('EQUIPO_CAMPO')).toEqual(['dashboard', 'campo', 'reportes']);
  });
});

describe('Importador de Escritorio (apps/escritorio/importer.py)', () => {
  const header = ['N°', 'PERFILAMIENTO DE ESCRITORIO', 'APELLIDO 1', 'NOMBRES', 'NÚMERO DE DOCUMENTO', 'NACIONALIDAD 1', 'FECHA DE ANÁLISIS', 'RESULTADO DEL PERFILAMIENTO DE ESCRITORIO'];
  const sheet = (rows: (string | number | null | Date)[][]): SheetInput => ({ sheet: 'formato', data: [header, ...rows] });

  it('importa una fila válida y normaliza la fecha a dd/mm/YYYY', () => {
    const out = parseConsolidado([sheet([[1, 'AEREO', 'PEREZ', 'JUAN', '12345678', 'PERUANA', '2026-11-20', 'SIN RIESGO']])], 'c.xlsx');
    expect(out.rows.length).toBe(1);
    expect(out.rows[0].fields['fecha_analisis']).toBe('20/11/2026');
    expect(out.rows[0].fields['resultado_escritorio']).toBe('SIN RIESGO');
  });

  it('valida todo o nada con los mensajes de la v1', () => {
    const run = () => parseConsolidado([sheet([[1, 'AEREO', 'PEREZ', 'JUAN', '12345678', 'PERUANA', '2026-11-20', 'ALTO2']])], 'c.xlsx');
    expect(run).toThrow(ConsolidadoValidationError);
    try {
      run();
    } catch (e) {
      const err = e as ConsolidadoValidationError;
      expect(err.message).toBe('El archivo no se cargó. Corrija Fecha de análisis y Resultado del perfilamiento de escritorio.');
      expect(err.details[0]).toContain('Fila 2 · Resultado del perfilamiento de escritorio: «ALTO2» no es válido.');
    }
  });

  it('una hoja sin cabeceras reconocibles falla con el mensaje literal', () => {
    expect(() => parseConsolidado([{ sheet: 'x', data: [['a', 'b']] }], 'x.xlsx')).toThrow(/No se encontró una hoja con cabeceras reconocibles/);
  });
});

describe('Grupo Atenas y Estándar', () => {
  it('normaliza a mayúsculas, guion aislado a vacío y exige acción ante FALSO', () => {
    const p = normalizeAtenas({ ...(ATENAS_DEFAULTS as object), servidor_a_cargo: 'rosa', nombres: '-', resultado: 'FALSO', acciones_resultado: '' } as never);
    expect(p.servidor_a_cargo).toBe('ROSA');
    expect(p.nombres).toBe('');
    const e = validateAtenas({ ...p, fecha: '2026-11-27', tipo_documento: 'DNI', numero_identidad: '1', primer_apellido: 'A' } as never);
    expect(e['acciones_resultado']).toEqual(['Indique la acción tomada ante documento falso.']);
  });

  it('fila de Estándar lista requiere campos completos y conclusiones válidas', () => {
    const base = { nombre_pax: 'JUAN', apellidos_pax: 'PEREZ', numero_documento: '123', tipo_documento: 'DNI', sexo: 'MASCULINO', conclusion_perfilamiento: 'SIN RIESGO', acciones_perfilamiento: 'NO DERIVAR A PERFILAMIENTO SECUNDARIO' };
    expect(estandarFieldErrors(base)).toEqual([]);
    expect(estandarFieldErrors({ ...base, numero_documento: 'S/N' })).toContain('numero_documento');
    expect(estandarFieldErrors({ ...base, conclusion_perfilamiento: 'BAJO' })).toContain('conclusion_perfilamiento');
    expect(sexLabel('F')).toBe('FEMENINO');
    expect(mapDocType('P')).toBe('PASAPORTE');
  });

  it('países y gentilicios', () => {
    expect(countryIso2('PERÚ')).toBe('PE');
    expect(countryIso2('COL')).toBe('CO');
    expect(nationalityLabel('PE')).toBe('Peruana');
  });
});
