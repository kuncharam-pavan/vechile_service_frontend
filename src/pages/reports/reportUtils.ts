export type PresetId = '7d' | '30d' | '90d' | 'month' | 'custom';

export const PRESETS: { id: PresetId; label: string }[] = [
  { id: '7d', label: 'Last 7 days' },
  { id: '30d', label: 'Last 30 days' },
  { id: '90d', label: 'Last 90 days' },
  { id: 'month', label: 'This month' },
  { id: 'custom', label: 'Custom' },
];

export interface DateRange {
  from: string; // YYYY-MM-DD (local)
  to: string; // YYYY-MM-DD (local)
}

const pad = (n: number) => String(n).padStart(2, '0');

/** Local calendar date as YYYY-MM-DD. */
export function ymd(d: Date): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

function parseYmd(value: string): Date {
  const [y, m, d] = value.split('-').map(Number);
  return new Date(y, (m ?? 1) - 1, d ?? 1);
}

export function presetRange(id: Exclude<PresetId, 'custom'>, now: Date = new Date()): DateRange {
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  if (id === 'month') return { from: ymd(new Date(today.getFullYear(), today.getMonth(), 1)), to: ymd(today) };
  const days = id === '7d' ? 7 : id === '30d' ? 30 : 90;
  const from = new Date(today);
  from.setDate(from.getDate() - (days - 1));
  return { from: ymd(from), to: ymd(today) };
}

export const MAX_RANGE_DAYS = 366;

export function validateRange(range: DateRange): string | undefined {
  if (!range.from || !range.to) return 'Choose both a start and an end date';
  const from = parseYmd(range.from);
  const to = parseYmd(range.to);
  if (Number.isNaN(from.getTime()) || Number.isNaN(to.getTime())) return 'Enter valid dates';
  if (from.getTime() > to.getTime()) return 'The start date must be on or before the end date';
  const days = Math.round((to.getTime() - from.getTime()) / 86_400_000) + 1;
  if (days > MAX_RANGE_DAYS) return `Choose a range of at most ${MAX_RANGE_DAYS} days`;
  return undefined;
}

/** Converts local calendar dates to an inclusive ISO instant range for the API. */
export function rangeToQuery(range: DateRange): { from: string; to: string } {
  const from = parseYmd(range.from);
  const to = parseYmd(range.to);
  to.setHours(23, 59, 59, 999);
  return { from: from.toISOString(), to: to.toISOString() };
}

export interface CsvColumn<T> {
  header: string;
  value: (row: T) => string | number | boolean | null | undefined;
}

function escapeCell(value: string | number | boolean | null | undefined): string {
  if (value === null || value === undefined) return '';
  const text = String(value);
  // Neutralise spreadsheet formula injection for user-entered text.
  const safe = /^[=+\-@\t\r]/.test(text) && typeof value === 'string' ? `'${text}` : text;
  return /[",\r\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
}

export function toCsv<T>(rows: T[], columns: CsvColumn<T>[]): string {
  const lines = [columns.map((c) => escapeCell(c.header)).join(',')];
  for (const row of rows) lines.push(columns.map((c) => escapeCell(c.value(row))).join(','));
  return lines.join('\r\n');
}

/** Triggers a browser download; the BOM makes Excel open UTF-8 (₹, names) correctly. */
export function downloadCsv(filename: string, csv: string): void {
  const blob = new Blob(['﻿', csv], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename.endsWith('.csv') ? filename : `${filename}.csv`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** Short axis label for a YYYY-MM-DD day ("11 Dec"). */
export function shortDay(value: string): string {
  const d = parseYmd(value.slice(0, 10));
  return d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
}

/** Short axis label for a YYYY-MM month ("Dec 26"). */
export function shortMonth(value: string): string {
  const [y, m] = value.split('-').map(Number);
  return new Date(y, (m ?? 1) - 1, 1).toLocaleDateString('en-IN', { month: 'short', year: '2-digit' });
}

const PAYMENT_METHOD_LABELS: Record<string, string> = {
  CASH: 'Cash',
  UPI: 'UPI',
  CARD: 'Card',
  BANK_TRANSFER: 'Bank transfer',
  OTHER: 'Other',
};

export function paymentMethodLabel(method: string): string {
  return PAYMENT_METHOD_LABELS[method] ?? sentence(method);
}

export function vehicleTypeLabel(type: string): string {
  return type === 'SUV' ? 'SUV' : sentence(type);
}

const MOVEMENT_LABELS: Record<string, string> = {
  PURCHASE: 'Received from purchases',
  SERVICE_USAGE: 'Fitted on jobs',
  RETURN: 'Returned from jobs',
  ADJUSTMENT: 'Manual adjustments',
};

export function movementLabel(type: string): string {
  return MOVEMENT_LABELS[type] ?? sentence(type);
}

/** "READY_FOR_DELIVERY" → "Ready for delivery". */
export function sentence(code: string): string {
  const text = code.replace(/_/g, ' ').toLowerCase();
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/** Average turnaround: hours below two days, days above ("—" when unknown). */
export function formatHours(hours: number | null | undefined): string {
  if (hours === null || hours === undefined || !Number.isFinite(hours)) return '—';
  if (hours < 48) return `${hours.toFixed(1)} h`;
  return `${(hours / 24).toFixed(1)} days`;
}

/** "+12" / "−8" / "0" for signed stock quantities. */
export function signed(n: number): string {
  if (n > 0) return `+${n.toLocaleString('en-IN')}`;
  if (n < 0) return `−${Math.abs(n).toLocaleString('en-IN')}`;
  return '0';
}
