// Exportación Excel de Red Atenas (atenas/excel_export.py): 40 columnas, cabecera #0F766E, códigos crudos.
import { AtenasRegistro } from '../../domain/models/operaciones.model';

export const ATENAS_EXPORT_COLUMNS: { header: string; key: keyof AtenasRegistro; width: number }[] = [
  { header: 'N°', key: 'item', width: 8 },
  { header: 'Código', key: 'codigo', width: 16 },
  { header: 'Fecha', key: 'fecha', width: 12 },
  { header: 'Hora de inicio de atención', key: 'hora_inicio_atencion', width: 14 },
  { header: 'Servidor a cargo', key: 'servidor_a_cargo', width: 30 },
  { header: 'Autoridad requiriente', key: 'autoridad_requiriente', width: 22 },
  { header: 'País', key: 'pais', width: 12 },
  { header: 'Provincia', key: 'provincia', width: 14 },
  { header: 'Localidad', key: 'localidad', width: 12 },
  { header: 'Medio', key: 'medio', width: 12 },
  { header: 'Primer apellido', key: 'requiriente_primer_apellido', width: 18 },
  { header: 'Segundo apellido', key: 'requiriente_segundo_apellido', width: 18 },
  { header: 'Nombres', key: 'requiriente_nombres', width: 18 },
  { header: 'Carné profesional (CP)', key: 'carne_profesional', width: 16 },
  { header: 'Teléfono', key: 'telefono', width: 14 },
  { header: '¿Conoce el documento?', key: 'conoce_documento', width: 14 },
  { header: 'País que emite el documento', key: 'pais_emite_documento', width: 18 },
  { header: 'Tipo de documento', key: 'tipo_documento', width: 18 },
  { header: 'N° de identidad', key: 'numero_identidad', width: 16 },
  { header: 'N° soporte', key: 'numero_soporte', width: 14 },
  { header: 'Nacionalidad', key: 'nacionalidad', width: 14 },
  { header: 'Año expedición', key: 'anio_expedicion', width: 12 },
  { header: 'Sexo', key: 'sexo', width: 8 },
  { header: 'Nombres (titular)', key: 'nombres', width: 18 },
  { header: 'Primer apellido (titular)', key: 'primer_apellido', width: 18 },
  { header: 'Segundo apellido (titular)', key: 'segundo_apellido', width: 18 },
  { header: 'Fecha de nacimiento', key: 'fecha_nacimiento', width: 14 },
  { header: 'Hora de fin atención', key: 'hora_fin_atencion', width: 14 },
  { header: 'Comentarios', key: 'comentarios', width: 36 },
  { header: 'Ruta', key: 'ruta', width: 14 },
  { header: 'Consulta a Red Atenas', key: 'consulta_red_atenas', width: 14 },
  { header: 'País Red Atenas', key: 'pais_red_atenas', width: 14 },
  { header: 'Resultado', key: 'resultado', width: 16 },
  { header: 'Detenido', key: 'detenido', width: 10 },
  { header: 'Interceptado', key: 'interceptado', width: 12 },
  { header: 'Informe técnico', key: 'informe_tecnico', width: 12 },
  { header: 'N° NI / Informe', key: 'numero_ni_informe', width: 16 },
  { header: 'Acciones del resultado', key: 'acciones_resultado', width: 30 },
  { header: 'Observaciones', key: 'observaciones', width: 36 },
  { header: 'Estado', key: 'estado', width: 14 },
];

/** Genera y descarga red-atenas-YYYYMMDD.xlsx con una sola hoja "Red Atenas". */
export async function exportAtenasXlsx(rows: AtenasRegistro[]): Promise<void> {
  const writeXlsxFile = (await import('write-excel-file/browser')).default;
  const header = ATENAS_EXPORT_COLUMNS.map((c) => ({ value: c.header, fontWeight: 'bold' as const, backgroundColor: '#0F766E', textColor: '#FFFFFF', align: 'center' as const, alignVertical: 'center' as const, wrap: true }));
  const body = rows.map((r) => ATENAS_EXPORT_COLUMNS.map((c) => {
    const v = r[c.key];
    if (c.key === 'anio_expedicion') return { value: v === null || v === undefined ? '' : String(v), type: String };
    return { value: v === null || v === undefined ? '' : String(v), type: String };
  }));
  const today = new Date();
  const stamp = `${today.getFullYear()}${String(today.getMonth() + 1).padStart(2, '0')}${String(today.getDate()).padStart(2, '0')}`;
  await writeXlsxFile([header, ...body], {
    sheet: 'Red Atenas',
    stickyRowsCount: 1,
    columns: ATENAS_EXPORT_COLUMNS.map((c) => ({ width: c.width })),
  }).toFile(`red-atenas-${stamp}.xlsx`);
}
