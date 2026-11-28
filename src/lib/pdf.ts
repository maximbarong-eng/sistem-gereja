import { jsPDF } from 'jspdf';

const PAGE_WIDTH = 210;
const MARGIN = 16;

function safeText(value: unknown): string {
  return String(value ?? '')
    .replace(/[^\x20-\x7E\n]/g, ' ')
    .trim();
}

function writeWrapped(doc: jsPDF, text: string, x: number, y: number, maxWidth: number, lineHeight = 5): number {
  const words = safeText(text).split(/\s+/).filter(Boolean);
  if (!words.length) return y;
  let line = '';
  let cursor = y;
  for (const word of words) {
    const candidate = line ? `${line} ${word}` : word;
    if (doc.getTextWidth(candidate) > maxWidth && line) {
      doc.text(line, x, cursor);
      line = word;
      cursor += lineHeight;
    } else {
      line = candidate;
    }
  }
  if (line) {
    doc.text(line, x, cursor);
    cursor += lineHeight;
  }
  return cursor;
}

export type PdfLine = { label: string; value: unknown };

/** PDF umum: judul, daftar pasangan label-nilai, dan paragraf. */
export function downloadSimplePdf(
  filename: string,
  title: string,
  subtitle: string,
  lines: PdfLine[],
  paragraphs: string[] = [],
): void {
  const doc = new jsPDF({ unit: 'mm', format: 'a4' });
  let y = MARGIN;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(15);
  y = writeWrapped(doc, title, MARGIN, y, PAGE_WIDTH - MARGIN * 2, 7) + 2;
  if (subtitle) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(10);
    y = writeWrapped(doc, subtitle, MARGIN, y, PAGE_WIDTH - MARGIN * 2) + 3;
  }
  doc.setDrawColor(200);
  doc.line(MARGIN, y, PAGE_WIDTH - MARGIN, y);
  y += 7;

  doc.setFontSize(10);
  for (const line of lines) {
    if (y > 270) {
      doc.addPage();
      y = MARGIN;
    }
    doc.setFont('helvetica', 'bold');
    doc.text(`${safeText(line.label)}:`, MARGIN, y);
    doc.setFont('helvetica', 'normal');
    y = writeWrapped(doc, String(line.value ?? '-'), MARGIN + 42, y, PAGE_WIDTH - MARGIN * 2 - 42) + 1;
  }

  if (paragraphs.length) {
    y += 3;
    doc.setFont('helvetica', 'bold');
    doc.text('Keterangan', MARGIN, y);
    y += 6;
    doc.setFont('helvetica', 'normal');
    for (const paragraph of paragraphs) {
      y = writeWrapped(doc, paragraph, MARGIN, y, PAGE_WIDTH - MARGIN * 2) + 2;
      if (y > 270) {
        doc.addPage();
        y = MARGIN;
      }
    }
  }
  doc.save(filename);
}

/** PDF tabel sederhana dengan header dan baris. */
export function downloadTablePdf(
  filename: string,
  title: string,
  headers: string[],
  rows: Array<Array<unknown>>,
  subtitle = '',
): void {
  const doc = new jsPDF({ unit: 'mm', format: 'a4', orientation: headers.length > 6 ? 'landscape' : 'portrait' });
  const width = doc.internal.pageSize.getWidth();
  let y = MARGIN;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(14);
  y = writeWrapped(doc, title, MARGIN, y, width - MARGIN * 2, 7) + 2;
  if (subtitle) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9);
    y = writeWrapped(doc, subtitle, MARGIN, y, width - MARGIN * 2) + 3;
  }
  doc.line(MARGIN, y, width - MARGIN, y);
  y += 6;

  const colWidth = (width - MARGIN * 2) / Math.max(headers.length, 1);
  doc.setFontSize(8);
  for (const row of [headers, ...rows]) {
    if (y > doc.internal.pageSize.getHeight() - MARGIN) {
      doc.addPage();
      y = MARGIN;
      for (const header of headers) {
        doc.setFont('helvetica', 'bold');
        doc.text(safeText(header).slice(0, 24), MARGIN + headers.indexOf(header) * colWidth, y);
      }
      y += 6;
    }
    row.forEach((cell, index) => {
      doc.setFont('helvetica', index === 0 && row === headers ? 'bold' : 'normal');
      doc.text(safeText(cell).slice(0, 32), MARGIN + index * colWidth, y);
    });
    y += 5;
  }
  doc.save(filename);
}

/** Kartu anggota jemaat yang bisa dicetak/diunduh. */
export function downloadMemberCard(
  filename: string,
  data: { churchName: string; memberNumber: string; name: string; status: string; phone?: string | null },
): void {
  const doc = new jsPDF({ unit: 'mm', format: [85, 54], orientation: 'landscape' });
  doc.setFillColor(15, 39, 78);
  doc.rect(0, 0, 85, 16, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.text(safeText(data.churchName).slice(0, 34), 5, 10);
  doc.setTextColor(20, 30, 50);
  doc.setFontSize(9);
  doc.text('KARTU ANGGOTA JEMAAT', 5, 24);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.text(`No. Induk: ${safeText(data.memberNumber) || '-'}`, 5, 32);
  doc.text(`Nama: ${safeText(data.name).slice(0, 32)}`, 5, 38);
  doc.text(`Status: ${safeText(data.status) || '-'}`, 5, 44);
  doc.text(`WhatsApp: ${safeText(data.phone) || '-'}`, 5, 50);
  doc.save(filename);
}
