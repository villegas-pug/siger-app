// Exportación Excel de Equipo de Campo (campo/excel_export.py): 15 columnas, cabecera #1D4ED8.
import { CampoOcurrencia } from '../../domain/models/operaciones.model';

const COLUMNS: { header: string; get: (r: CampoOcurrencia) => string; width: number }[] = [
  { header: 'Ítem', get: (r) => String(r.item), width: 8 },
  { header: 'Código', get: (r) => r.codigo, width: 16 },
  { header: 'Estado', get: (r) => r.estado, width: 14 },
  { header: 'Fecha', get: (r) => r.fecha, width: 12 },
  { header: 'Hora', get: (r) => r.hora, width: 9 },
  { header: 'Personal de campo', get: (r) => r.personal_campo, width: 32 },
  { header: 'Grupo operativo', get: (r) => r.grupo_operativo, width: 12 },
  { header: 'Ubicación', get: (r) => r.ubicacion, width: 28 },
  { header: 'Tipo de ocurrencia', get: (r) => r.tipo_ocurrencia, width: 22 },
  { header: 'Detalle de la ocurrencia', get: (r) => r.detalle_ocurrencia, width: 48 },
  { header: 'Nombre completo', get: (r) => r.nombre_completo, width: 28 },
  { header: 'Nacionalidad', get: (r) => r.nacionalidad, width: 16 },
  { header: 'Fecha de nacimiento', get: (r) => r.fecha_nacimiento, width: 14 },
  { header: 'Documento', get: (r) => r.documento, width: 16 },
  { header: 'N° informe / fecha de envío', get: (r) => r.numero_informe, width: 30 },
];

export async function exportCampoXlsx(rows: CampoOcurrencia[]): Promise<void> {
  const writeXlsxFile = (await import('write-excel-file/browser')).default;
  const header = COLUMNS.map((c) => ({ value: c.header, fontWeight: 'bold' as const, backgroundColor: '#1D4ED8', textColor: '#FFFFFF', align: 'center' as const, wrap: true }));
  const body = rows.map((r) => COLUMNS.map((c) => ({ value: c.get(r), type: String })));
  const d = new Date();
  const stamp = `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}`;
  await writeXlsxFile([header, ...body], {
    sheet: 'Equipo de Campo',
    stickyRowsCount: 1,
    columns: COLUMNS.map((c) => ({ width: c.width })),
  }).toFile(`equipo-campo-${stamp}.xlsx`);
}
