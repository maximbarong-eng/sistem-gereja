import type { Church, LetterRequest } from '@/lib/types';

const ROMAN_MONTHS = [
  'I', 'II', 'III', 'IV', 'V', 'VI',
  'VII', 'VIII', 'IX', 'X', 'XI', 'XII',
] as const;

export const DEFAULT_LETTER_NUMBER_FORMAT =
  '{SEQ}/{TYPE}/{CODE}/{ROMAN_MONTH}/{YEAR}';

export const LETTER_NUMBER_TOKENS = [
  '{SEQ}',
  '{TYPE}',
  '{CODE}',
  '{ROMAN_MONTH}',
  '{MONTH}',
  '{YEAR}',
  '{SHORT_YEAR}',
] as const;

export function romanMonth(month: number) {
  return ROMAN_MONTHS[Math.min(12, Math.max(1, month)) - 1];
}

export function letterNumberFormat(church: Church | null) {
  return church?.letter_number_format || DEFAULT_LETTER_NUMBER_FORMAT;
}

/** Nomor urut surat per gereja per tahun, dihitung dari surat yang sudah ada. */
export function nextLetterSequence(
  rows: LetterRequest[],
  churchId: string,
  date: string,
) {
  const year = date.slice(0, 4);
  return (
    rows.filter((row) => {
      const issuedYear = (row.issued_date ?? row.requested_date ?? '').slice(0, 4);
      return row.church_id === churchId && issuedYear === year && row.letter_number;
    }).length + 1
  );
}

export function buildLetterNumber({
  church,
  letterType,
  sequence,
  date,
}: {
  church: Church | null;
  letterType: string;
  sequence: number;
  date: string;
}) {
  const [yearText, monthText] = date.split('-');
  const year = Number(yearText) || 0;
  const month = Number(monthText) || 1;

  const values: Record<string, string> = {
    SEQ: String(sequence).padStart(3, '0'),
    TYPE: letterType.toUpperCase().replace(/[^A-Z0-9]/g, '') || 'SURAT',
    CODE: church?.church_code || 'GRJ',
    ROMAN_MONTH: romanMonth(month),
    MONTH: String(month).padStart(2, '0'),
    YEAR: String(year),
    SHORT_YEAR: String(year).slice(-2),
  };

  return letterNumberFormat(church).replace(/\{([A-Z_]+)\}/g, (token, key: string) =>
    values[key] ?? token,
  );
}
