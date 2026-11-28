// Archivos de demostración para anexos del seed (PDF mínimo válido y PNG generado).

const EVIDENCE_PNG_B64 =
  'iVBORw0KGgoAAAANSUhEUgAAAUAAAADICAIAAAAWZq/8AAACkklEQVR42u3cMQ2FQBBF0a0Qgx+c4QATdAhBAhUdFWCBZELYWc7LVfCTU81fStcPkpJW/AQSwJIAlgSwBLAkgCUBLAlgCWBJAEsCWAJYEsCSAJYEsASwJIAlASwJYAlgSQBLAlgCWBLAkgCWBLAEsCSAJQEsCWAJYEkASwJYAlgSwJJeBrzth6SkASwBLAlgSQBLAEsCWBLAkgCWAJYEsCSAJYAlASwJYEkASwBLAlgSwJIAlgCWBLAkgCWAJQEsKQfgy8xiA9gMYIDNADYzgM0ABtgMYIDNADYzgM0ABtgMYIDNADYDGGAzgAE2A9jMADYDGGAzgAE2A9jMADYDOAx4nGZJkQCWAAZYAlgSwBLAAEsAAywBLAlgCWCAJYABljID9kdWM48ZzAAG2AxggM0ANjOAzQAG2AxggM0ANjOA7bdb1jNXAJsBDLABDDDABjDAZgADbAADDLABDLAZwACbAQywAQywb2KpugAGWAADDLAABlgCGGABDDDAAhhgCWB3YDN3YIANYIABNoABNgMYYAMYYIANYIDNAAbYDGCADWCAATaAATYDGGAzgAE2gAH2GkkPAhhgAQwwwAIYYIAFMMACGGCABTDAAAtgd2Azd2CAzQAG2AAGGGADGGAzgAE2AxhgAxhggA1ggM0ABtgABhhgAxhgM4ABNgPYayQ1HcAAC2CAARbAAEsAAyyAAQZYAAMsAewObOYODLABDDDABjDAZgADbAADDLABDLAZwACbAQywAQwwwAYwwGYAA2wGMMBmNQ5gM4ABNgPYzAA2AxhgM4ABNgPYzAA2AxhgM4AlfRnAEsCSAJYEsASwJIAlASwJYAlgSQBLAlgCWBLAkgCWBLAEsCSAJQEsCWCpkW72a9t4MKn+GQAAAABJRU5ErkJggg==';

function b64ToBytes(b64: string): Uint8Array<ArrayBuffer> {
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

export function samplePng(): Blob {
  return new Blob([b64ToBytes(EVIDENCE_PNG_B64)], { type: 'image/png' });
}

/** Escapa texto para una cadena PDF literal (Helvetica no admite acentos: se eliminan). */
function pdfEscape(s: string): string {
  const plain = s.normalize('NFD').replace(/[̀-ͯ]/g, '');
  return plain.replace(/\\/g, '\\\\').replace(/\(/g, '\\(').replace(/\)/g, '\\)');
}

/** PDF 1.4 mínimo y válido (una página A4 con texto en Helvetica). */
export function minimalPdf(lines: string[]): Blob {
  const text = lines.map((l, i) => `BT /F1 ${i === 0 ? 16 : 11} Tf 60 ${770 - i * 26} Td (${pdfEscape(l)}) Tj ET`).join('\n');
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>',
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
    `<< /Length ${text.length} >>\nstream\n${text}\nendstream`,
  ];
  let body = '%PDF-1.4\n';
  const offsets: number[] = [];
  objects.forEach((o, i) => {
    offsets.push(body.length);
    body += `${i + 1} 0 obj\n${o}\nendobj\n`;
  });
  const xref = body.length;
  body += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (const off of offsets) body += `${String(off).padStart(10, '0')} 00000 n \n`;
  body += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return new Blob([body], { type: 'application/pdf' });
}
