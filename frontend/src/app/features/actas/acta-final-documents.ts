// Acta Final del expediente digital: PDF unificado (acta firmada + evidencias, como acta_final.html con pdf-lib) y Excel de 4 hojas
// (actas/excel_final.py). Ambos se generan en el navegador a partir de los anexos guardados.
import { ActaAttachment, ActaView } from '../../domain/models/actas.model';
import { buildActaDocument } from '../../domain/rules/acta-document.rules';
import { parseImpediments } from '../../domain/rules/acta.rules';
import { fmtDate } from '../../shared/utils/dates';

export interface FinalAttachment {
  meta: ActaAttachment;
  blob: Blob;
}

const IMAGE_TYPES = ['image/jpeg', 'image/png'];

function isPdf(a: ActaAttachment): boolean {
  return a.contentType.toLowerCase().includes('pdf') || a.name.toLowerCase().endsWith('.pdf');
}

function safeNumber(acta: ActaView): string {
  return (acta.actaNumber || acta.draftId).replace(/[\\/]/g, '-');
}

function download(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** Convierte cualquier imagen del navegador a PNG (la v1 hace lo mismo con canvas para JPG/PNG distintos). */
async function toPng(blob: Blob): Promise<ArrayBuffer> {
  const bitmap = await createImageBitmap(blob);
  const canvas = document.createElement('canvas');
  canvas.width = bitmap.width;
  canvas.height = bitmap.height;
  canvas.getContext('2d')?.drawImage(bitmap, 0, 0);
  bitmap.close();
  const png = await new Promise<Blob | null>((ok) => canvas.toBlob(ok, 'image/png'));
  if (!png) throw new Error('No se pudo convertir una imagen de evidencia.');
  return png.arrayBuffer();
}

/** PDF unificado: acta firmada seguida de cada evidencia (PDF o imagen en página A4 con título). Devuelve los bytes. */
export async function buildActaFinalPdf(acta: ActaView, files: FinalAttachment[]): Promise<Uint8Array> {
  const { PDFDocument, StandardFonts, rgb } = await import('@pdfme/pdf-lib');
  const out = await PDFDocument.create();
  const font = await out.embedFont(StandardFonts.Helvetica);
  const bold = await out.embedFont(StandardFonts.HelveticaBold);

  const signed = files.find((f) => f.meta.kind === 'signed');
  const evidence = files.filter((f) => f.meta.kind === 'evidence');
  if (!signed) throw new Error('Falta el acta firmada (sello de recepción).');

  const signedPdf = await PDFDocument.load(await signed.blob.arrayBuffer());
  (await out.copyPages(signedPdf, signedPdf.getPageIndices())).forEach((p) => out.addPage(p));

  for (const [i, item] of evidence.entries()) {
    if (isPdf(item.meta)) {
      const extra = await PDFDocument.load(await item.blob.arrayBuffer());
      (await out.copyPages(extra, extra.getPageIndices())).forEach((p) => out.addPage(p));
      continue;
    }
    const type = item.meta.contentType.toLowerCase();
    const img = type.includes('jpeg') || type.includes('jpg') ? await out.embedJpg(await item.blob.arrayBuffer()) : await out.embedPng(type.includes('png') ? await item.blob.arrayBuffer() : await toPng(item.blob));
    const page = out.addPage([595.28, 841.89]);
    const availableW = 515;
    const availableH = 700;
    const scale = Math.min(availableW / img.width, availableH / img.height, 1);
    const w = img.width * scale;
    const h = img.height * scale;
    const title = `EVIDENCIA ${i + 1} — ${item.meta.description || item.meta.name || 'SIN DESCRIPCION'}`.slice(0, 90);
    page.drawText(`ACTA FINAL — ${acta.actaNumber}`, { x: 40, y: 802, size: 11, font: bold, color: rgb(0.03, 0.16, 0.33) });
    page.drawText(winAnsi(title), { x: 40, y: 778, size: 10, font: bold, color: rgb(0.08, 0.13, 0.23) });
    page.drawImage(img, { x: (595.28 - w) / 2, y: 55 + (availableH - h) / 2, width: w, height: h });
    page.drawText(winAnsi(`Archivo: ${item.meta.name} · Origen: ${item.meta.source || 'ARCHIVO'}`.slice(0, 95)), { x: 40, y: 30, size: 8, font, color: rgb(0.35, 0.4, 0.48) });
  }
  return out.save();
}

/** Las fuentes estándar de PDF solo codifican WinAnsi: reemplaza lo que no entra (p. ej. emojis o comillas raras). */
function winAnsi(text: string): string {
  return text.replace(/[^ -ÿ–—‘’“”•€]/g, '?');
}

export async function downloadActaFinalPdf(acta: ActaView, files: FinalAttachment[]): Promise<void> {
  const bytes = await buildActaFinalPdf(acta, files);
  download(new Blob([bytes as BlobPart], { type: 'application/pdf' }), `Acta-Final-${safeNumber(acta)}.pdf`);
}

/** Excel de 4 hojas: Acta Final, Anexos, Evidencias visuales y Formulario completo. */
export async function downloadActaFinalExcel(acta: ActaView, files: FinalAttachment[]): Promise<void> {
  const writeXlsxFile = (await import('write-excel-file/browser')).default;
  const f = acta.form;
  const doc = buildActaDocument(f, { blank: acta.meta.manualBlank, actaNo: acta.actaNumber, issuedAt: acta.issuedAt });
  const signed = files.filter((x) => x.meta.kind === 'signed');
  const evidence = files.filter((x) => x.meta.kind === 'evidence');
  const stamp = acta.issuedAt || acta.createdAt;
  const fmtStamp = (iso: string | null | undefined) => (iso ? `${fmtDate(iso.slice(0, 10))} ${iso.slice(11, 16)}` : '—');

  const label = (value: string) => ({ value, type: String, fontWeight: 'bold' as const, backgroundColor: '#F1F5F9', alignVertical: 'top' as const, wrap: true });
  const text = (value: string) => ({ value: value || 'SIN REGISTRO', type: String, alignVertical: 'top' as const, wrap: true });
  const section = (title: string) => [{ value: title, type: String, fontWeight: 'bold' as const, backgroundColor: '#E2E8F0', columnSpan: 2 }, null];
  const header = (value: string, extra: object = {}) => ({ value, type: String, fontWeight: 'bold' as const, textColor: '#FFFFFF', backgroundColor: '#0F766E', alignVertical: 'center' as const, wrap: true, ...extra });
  const kv = (k: string, v: string | undefined | null) => [label(k), text(v ?? '')];

  const parsedImpediments = parseImpediments(f);
  const impediments = parsedImpediments.length ? parsedImpediments.map((x, i) => kv(`Impedimento ${i + 1}`, x.label || x.code || '—')) : [kv('Impedimento', f.artCause || 'NO CORRESPONDE')];

  const sheet1: unknown[][] = [
    [header('ACTA FINAL DE RESULTADO DE PERFILAMIENTO', { columnSpan: 2 }), null],
    [{ value: 'Superintendencia Nacional de Migraciones · SIGER-MIGRA', type: String, fontStyle: 'italic', columnSpan: 2 }, null],
    [],
    section('IDENTIFICACIÓN DEL ACTA'),
    kv('Número de acta', doc.actaNo),
    kv('Estado', acta.status),
    kv('Fecha de emisión', fmtStamp(stamp)),
    kv('Código de validación', acta.validationCode || '—'),
    kv('Operador API / Firmante Sala', doc.signers[0]?.name),
    kv('Inspector PCM', doc.signers[1]?.name),
    kv('Módulo PCM', doc.moduleLabel),
    kv('Área', doc.area),
    [],
    section('DATOS DEL INTERVENIDO'),
    kv('Pasajero', acta.passengerName),
    kv('Estado civil', f.civil),
    kv('Fecha de nacimiento', f.birth ? fmtDate(f.birth) : ''),
    kv('Nacionalidad', acta.passengerNationality),
    kv('Documento', acta.passengerDocument),
    kv('Vuelo', acta.flightCode),
    kv('Ruta', acta.route),
    kv('Evaluación de riesgo', acta.riskEvaluation),
    kv('Resultado final', acta.finalResultLabel),
    kv('Hallazgo / conclusión', doc.conclusion),
    [],
    section('1. DATOS DEL DOCUMENTO DE VIAJE Y VUELO'),
    ...doc.sections[0].lines.map((l) => kv(l.label, l.value)),
    [],
    section('2. PERFILAMIENTO'),
    ...doc.sections[1].lines.map((l) => kv(l.label, l.value)),
    [],
    section('3. INFORMACIÓN ADICIONAL'),
    ...doc.findings.map((x) => kv(x.label, x.value)),
    [],
    section('4. CONCLUSIÓN'),
    kv('Resultado perfilamiento', f.apiResult || acta.finalResult || '—'),
    kv('Fundamento / justificación', f.justification || doc.conclusion),
    kv('Validación admitido', doc.admitido || '—'),
    kv('Selección ADMITIDO', doc.admitido === 'ADMITIDO' ? '[X]' : '[ ]'),
    kv('Selección NO ADMITIDO', doc.admitido === 'NO ADMITIDO' ? '[X]' : '[ ]'),
    kv('Observaciones', f.observaciones || '—'),
    kv('Recomendación', f.recommendation || '—'),
    ...impediments,
    [],
    section('5. EXPEDIENTE DIGITAL (SELLO / EVIDENCIAS)'),
    kv('Acta firmada / sello de recepción', signed.length ? 'SI' : 'NO'),
    kv('Cantidad de evidencias / fotos', String(evidence.length)),
    kv('Estado del expediente', acta.expedienteLabel),
    kv('Fecha de generación Acta Final', fmtStamp(new Date().toISOString())),
  ];

  const sheet2: unknown[][] = [
    ['Tipo', 'Descripción', 'Archivo', 'Tamaño (KB)', 'Origen', 'Fecha carga'].map((h) => header(h)),
    ...files.map((x) => [
      text(x.meta.kind === 'signed' ? 'Acta firmada' : 'Evidencia'),
      text(x.meta.description),
      text(x.meta.name),
      { value: Math.round((x.meta.size / 1024) * 10) / 10, type: Number },
      text(x.meta.source),
      text(fmtStamp(x.meta.createdAt)),
    ]),
  ];

  // Hoja de evidencias: cada imagen JPG/PNG se incrusta bajo su rótulo; el resto se referencia desde "Anexos".
  const sheet3: unknown[][] = [
    [header('Evidencias fotográficas del acta', { columnSpan: 2 }), null],
    [{ value: 'Las imágenes JPG/PNG se insertan en esta hoja. Los PDF y otros formatos quedan referenciados en la hoja Anexos.', type: String, columnSpan: 2 }, null],
    [],
  ];
  const images: { content: Blob; contentType: string; width: number; height: number; dpi: number; anchor: { row: number; column: number } }[] = [];
  for (const ev of evidence) {
    sheet3.push([label(ev.meta.description || ev.meta.name), text(ev.meta.name)]);
    const type = ev.blob.type || ev.meta.contentType;
    if (IMAGE_TYPES.includes(type)) {
      try {
        const bmp = await createImageBitmap(ev.blob);
        const ratio = Math.min(1, 480 / bmp.width);
        const width = Math.round(bmp.width * ratio);
        const height = Math.round(bmp.height * ratio);
        bmp.close();
        images.push({ content: ev.blob, contentType: type, width, height, dpi: 96, anchor: { row: sheet3.length + 1, column: 1 } });
        for (let k = 0; k < Math.ceil(height / 20) + 1; k++) sheet3.push([]);
      } catch {
        sheet3.push([null, text('(No se pudo incrustar la imagen; disponible en Anexos)')], []);
      }
    } else {
      sheet3.push([null, text(isPdf(ev.meta) ? 'Documento no imagen (ver hoja Anexos)' : '(Formato no incrustable; ver hoja Anexos)')], []);
    }
  }
  if (signed[0]) {
    sheet3.push([], [label('Acta firmada / sello de recepción'), text(signed[0].meta.name || 'acta-firmada.pdf')]);
    sheet3.push([null, text('El PDF firmado forma parte del expediente (hoja Anexos). Ábralo desde el histórico.')]);
  }

  const sheet4: unknown[][] = [
    [header('Campo'), header('Valor')],
    ...Object.entries(f as unknown as Record<string, unknown>)
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([k, v]) => [label(k), text(v === null || v === undefined ? '' : typeof v === 'object' ? JSON.stringify(v) : String(v))]),
  ];

  const blob = await writeXlsxFile(
    [
      { sheet: 'Acta Final', data: sheet1 as never, columns: [{ width: 48 }, { width: 72 }] },
      { sheet: 'Anexos', data: sheet2 as never, columns: [{ width: 16 }, { width: 42 }, { width: 36 }, { width: 14 }, { width: 12 }, { width: 20 }], stickyRowsCount: 1 },
      { sheet: 'Evidencias visuales', data: sheet3 as never, columns: [{ width: 28 }, { width: 60 }], images },
      { sheet: 'Formulario completo', data: sheet4 as never, columns: [{ width: 36 }, { width: 80 }], stickyRowsCount: 1 },
    ],
  ).toBlob();
  download(blob, `Acta-Final-${safeNumber(acta)}.xlsx`);
}
