import * as XLSX from 'xlsx';

export type XlsxSheet = {
  name: string;
  rows: Array<Record<string, unknown>>;
};

/** Mengunduh data sebagai file Excel (.xlsx). */
export function downloadXlsx(filename: string, sheets: XlsxSheet[]): void {
  const workbook = XLSX.utils.book_new();
  for (const sheet of sheets) {
    const worksheet = XLSX.utils.json_to_sheet(sheet.rows.length ? sheet.rows : [{ Informasi: 'Tidak ada data' }]);
    XLSX.utils.book_append_sheet(workbook, worksheet, sheet.name.slice(0, 31) || 'Data');
  }
  XLSX.writeFile(workbook, filename, { bookType: 'xlsx', compression: true });
}

/** Membaca file Excel/CSV menjadi baris objek dengan header sebagai kunci. */
export async function readXlsxFile(file: File): Promise<Array<Record<string, unknown>>> {
  const buffer = await file.arrayBuffer();
  const workbook = XLSX.read(buffer, { type: 'array' });
  const firstSheet = workbook.Sheets[workbook.SheetNames[0]];
  if (!firstSheet) return [];
  return XLSX.utils.sheet_to_json<Record<string, unknown>>(firstSheet, { defval: '' });
}

/** Template import agar pengurus tahu kolom yang dibutuhkan. */
export function downloadTemplate(filename: string, headers: string[]): void {
  const row: Record<string, string> = {};
  for (const header of headers) row[header] = '';
  downloadXlsx(filename, [{ name: 'Template', rows: [row] }]);
}
