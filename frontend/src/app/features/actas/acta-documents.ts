// Exportación Word del acta oficial (actas/docx_acta.py) con la librería docx (mantenida, open source).
import type { Paragraph as ParagraphNode, Table as TableNode } from 'docx';
import { ActaView } from '../../domain/models/actas.model';
import { buildActaDocument } from '../../domain/rules/acta-document.rules';
import { conclusionHallazgo, normalizeAdmitido } from '../../domain/rules/acta.rules';
import { fmtDate } from '../../shared/utils/dates';

/** Genera y descarga acta-{número}.docx con el formato reducido. */
export async function exportActaWord(acta: ActaView): Promise<void> {
  const { Document, Packer, Paragraph, TextRun, AlignmentType, HeadingLevel, Table, TableRow, TableCell, WidthType } = await import('docx');
  const doc = buildActaDocument(acta.form, { blank: acta.meta.manualBlank, actaNo: acta.actaNumber, issuedAt: acta.issuedAt });
  const heading = (t: string) => new Paragraph({ heading: HeadingLevel.HEADING_2, spacing: { before: 240, after: 120 }, children: [new TextRun({ text: t, bold: true })] });
  const line = (label: string, value: string) => new Paragraph({ spacing: { after: 60 }, children: [new TextRun({ text: `${label}: `, bold: true }), new TextRun(value)] });

  const children: (ParagraphNode | TableNode)[] = [
    new Paragraph({ alignment: AlignmentType.CENTER, children: [new TextRun({ text: `ACTA DE RESULTADO DE PERFILAMIENTO N° ${doc.actaNo}`, bold: true, size: 26 })] }),
    new Paragraph({ alignment: AlignmentType.JUSTIFIED, spacing: { before: 200, after: 200 }, children: [new TextRun(doc.intro)] }),
  ];
  for (const sec of doc.sections) {
    children.push(heading(sec.title));
    for (const l of sec.lines) children.push(line(l.label, l.value));
  }
  children.push(heading('3. INFORMACIÓN ADICIONAL'));
  for (const f of doc.findings) children.push(line(f.label, f.value));
  children.push(heading('4. CONCLUSIÓN'));
  children.push(new Paragraph({ spacing: { after: 120 }, children: [new TextRun({ text: `concluyen que ${doc.conclusion} — en virtud de la información obtenida— se determina:`, bold: false })] }));
  children.push(new Paragraph({ children: [new TextRun({ text: `VALIDACIÓN ADMITIDO: [${doc.admitido === 'ADMITIDO' ? 'X' : ' '}] ADMITIDO  |  [${doc.admitido === 'NO ADMITIDO' ? 'X' : ' '}] NO ADMITIDO`, bold: true })] }));
  if (doc.observations) children.push(line('Observaciones', doc.observations));
  children.push(heading('5. SUSCRIPCIÓN DEL ACTA DE ENTREVISTA'));
  children.push(new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    rows: [new TableRow({ children: doc.signers.map((s) => new TableCell({ children: [new Paragraph({ text: '' }), new Paragraph({ children: [new TextRun({ text: `Nombre y Apellido: ${s.name}`, bold: true })] }), new Paragraph({ text: `Cargo: ${s.role}` })] })) })],
  }));
  children.push(new Paragraph({ spacing: { before: 200 }, children: [new TextRun(`Inspector y módulo al que se presentó a realizar su control migratorio: ${doc.signers[1]?.name ?? '—'} - ${doc.moduleLabel}`)] }));
  children.push(new Paragraph({ alignment: AlignmentType.RIGHT, children: [new TextRun(doc.callao)] }));

  const word = new Document({ sections: [{ properties: {}, children }] });
  const blob = await Packer.toBlob(word);
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `acta-${acta.actaNumber.replace(/[^A-Za-z0-9-]/g, '_') || acta.draftId}.docx`;
  a.click();
  URL.revokeObjectURL(url);
}

/** PDF interno simple (simple_pdf.py, ?format=raw): texto plano en Helvetica sin diseño, para consulta rápida o archivo. */
export async function exportActaSimplePdf(acta: ActaView): Promise<void> {
  const { jsPDF } = await import('jspdf');
  const pdf = new jsPDF({ unit: 'pt', format: 'letter' });
  const margin = 50;
  const bottom = 792 - margin;
  let y = margin;
  const write = (text: string, opts: { bold?: boolean; size?: number; gap?: number } = {}) => {
    const size = opts.size ?? 10;
    pdf.setFont('helvetica', opts.bold ? 'bold' : 'normal').setFontSize(size);
    for (const part of pdf.splitTextToSize(text, 612 - margin * 2) as string[]) {
      if (y > bottom) {
        pdf.addPage();
        y = margin;
      }
      pdf.text(part, margin, y);
      y += size + 3;
    }
    y += (opts.gap ?? 14) - (size + 3);
  };
  const f = acta.form;
  const stamp = acta.issuedAt || acta.createdAt;
  const apiResult = String(f.apiResult || acta.finalResult || '').toUpperCase();
  const admitido = normalizeAdmitido(f.validacionAdmitido || f.recommendation);
  const conclusion = conclusionHallazgo(f, apiResult === 'PERSONA DE RIESGO');

  write('SUPERINTENDENCIA NACIONAL DE MIGRACIONES', { bold: true, size: 13, gap: 18 });
  write(`ACTA DE RESULTADO DE PERFILAMIENTO N. ${acta.actaNumber}`, { bold: true, size: 11, gap: 20 });
  write(`Estado: ${acta.status}`);
  write(`Fecha: ${stamp ? `${fmtDate(stamp.slice(0, 10))} ${stamp.slice(11, 16)}` : '—'}`);
  write(`Operador API: ${acta.operatorName || f.operator || '—'}`);
  write(`Inspector: ${acta.inspectorName} (CIP: ${acta.inspectorBadge || 'N/A'})`);
  write(`Dependencia: ${acta.location}`, { gap: 18 });
  write('1. DATOS DEL INTERVENIDO', { bold: true, size: 11, gap: 16 });
  write(`Pasajero: ${acta.passengerName}`);
  write(`Documento / Nacionalidad: ${acta.passengerDocument} - ${acta.passengerNationality}`);
  write(`Vuelo / Ruta: ${acta.flightCode} (${acta.route})`, { gap: 18 });
  write('2. EVALUACION Y RESULTADO', { bold: true, size: 11, gap: 16 });
  write(`Nivel de riesgo: ${acta.riskEvaluation}`);
  write(`Motivo intervencion: ${(acta.interventionReason || '').slice(0, 220)}`);
  write(`Resultado final: ${acta.finalResultLabel}`);
  if (conclusion && !['SIN HALLAZGO', 'SIN REGISTRO'].includes(conclusion)) write(`Conclusion: ${conclusion.slice(0, 700)}`);
  write(`Codigo de validacion: ${acta.validationCode || '—'}`, { gap: 18 });
  write('3. DETERMINACION', { bold: true, size: 11, gap: 16 });
  write('VALIDACION ADMITIDO', { bold: true, size: 11, gap: 10 });
  write(`[${admitido === 'ADMITIDO' ? 'X' : ' '}] ADMITIDO     [${admitido === 'NO ADMITIDO' ? 'X' : ' '}] NO ADMITIDO`, { bold: true });
  write(`Observaciones: ${(f.observaciones || '').trim() || '—'}`, { gap: 22 });
  write('Generado por SIGER-MIGRA (PDF interno simple).', { size: 8, gap: 12 });
  pdf.save(`acta-${acta.actaNumber.replace(/[^A-Za-z0-9-]/g, '_') || acta.draftId}.pdf`);
}
