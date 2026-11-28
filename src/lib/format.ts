export function formatDate(value?: string | null) {
  return value ? value.slice(0, 10) : '-';
}

export function formatTime(value?: string | null) {
  return value ? value.slice(0, 5) : '-';
}

/** Format timestamp ISO dari database menjadi "YYYY-MM-DD HH:mm". */
export function formatDateTime(value?: string | null) {
  return value ? value.slice(0, 16).replace('T', ' ') : '-';
}

export function formatCurrency(value: number) {
  return new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    maximumFractionDigits: 0,
  }).format(value);
}
