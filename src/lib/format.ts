export type Tone = 'gray' | 'blue' | 'amber' | 'green' | 'red' | 'violet' | 'cyan' | 'orange';

type DateLike = string | number | Date | null | undefined;

const inr = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});
const inrCompact = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  notation: 'compact',
  maximumFractionDigits: 1,
});
const numberFmt = new Intl.NumberFormat('en-IN');

function toDate(d: DateLike): Date | null {
  if (d === null || d === undefined || d === '') return null;
  const date = d instanceof Date ? d : new Date(d);
  return Number.isNaN(date.getTime()) ? null : date;
}

/** ₹1,23,456.00 — returns "—" for missing values. */
export function money(n: number | string | null | undefined): string {
  if (n === null || n === undefined || n === '') return '—';
  const v = typeof n === 'string' ? Number(n) : n;
  return Number.isFinite(v) ? inr.format(v) : '—';
}

/** ₹1.2L style for chart axes and tight spaces. */
export function moneyCompact(n: number | null | undefined): string {
  if (n === null || n === undefined || !Number.isFinite(n)) return '—';
  return inrCompact.format(n);
}

export function num(n: number | string | null | undefined): string {
  if (n === null || n === undefined || n === '') return '—';
  const v = typeof n === 'string' ? Number(n) : n;
  return Number.isFinite(v) ? numberFmt.format(v) : '—';
}

export function date(d: DateLike): string {
  const v = toDate(d);
  return v ? v.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }) : '—';
}

export function dateTime(d: DateLike): string {
  const v = toDate(d);
  return v
    ? v.toLocaleString('en-IN', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })
    : '—';
}

export function time(d: DateLike): string {
  const v = toDate(d);
  return v ? v.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' }) : '—';
}

/** "just now", "5m ago", "3h ago", "2d ago", "in 4h", then a date. */
export function relative(d: DateLike, now: Date = new Date()): string {
  const v = toDate(d);
  if (!v) return '—';
  const diff = now.getTime() - v.getTime();
  const abs = Math.abs(diff);
  const future = diff < 0;
  const minute = 60_000;
  const hour = 60 * minute;
  const day = 24 * hour;
  if (abs < minute) return future ? 'in a moment' : 'just now';
  const fmt = (value: number, unit: string) => (future ? `in ${value}${unit}` : `${value}${unit} ago`);
  if (abs < hour) return fmt(Math.floor(abs / minute), 'm');
  if (abs < day) return fmt(Math.floor(abs / hour), 'h');
  if (abs < 7 * day) return fmt(Math.floor(abs / day), 'd');
  return date(v);
}

/** READY_FOR_DELIVERY → "Ready For Delivery" */
export function titleCase(s: string | null | undefined): string {
  if (!s) return '';
  return s
    .toLowerCase()
    .split(/[_\s-]+/)
    .filter(Boolean)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(' ');
}

const pad = (n: number) => String(n).padStart(2, '0');

/** Local date for <input type="date"> */
export function toDateInput(d: DateLike): string {
  const v = toDate(d);
  if (!v) return '';
  return `${v.getFullYear()}-${pad(v.getMonth() + 1)}-${pad(v.getDate())}`;
}

/** Local date-time for <input type="datetime-local"> */
export function toDateTimeInput(d: DateLike): string {
  const v = toDate(d);
  if (!v) return '';
  return `${toDateInput(v)}T${pad(v.getHours())}:${pad(v.getMinutes())}`;
}

/** <input type="datetime-local"> value (local time) → ISO string (UTC). */
export function fromDateTimeInput(s: string): string {
  if (!s) return '';
  const v = new Date(s);
  return Number.isNaN(v.getTime()) ? '' : v.toISOString();
}

const TONES: Record<string, Tone> = {
  // job cards
  PENDING: 'gray',
  INSPECTION: 'cyan',
  AWAITING_APPROVAL: 'amber',
  APPROVED: 'blue',
  IN_PROGRESS: 'violet',
  ON_HOLD: 'orange',
  QUALITY_CHECK: 'cyan',
  COMPLETED: 'green',
  READY_FOR_DELIVERY: 'blue',
  DELIVERED: 'green',
  CANCELLED: 'red',
  // bookings
  CONFIRMED: 'blue',
  CHECKED_IN: 'green',
  NO_SHOW: 'red',
  // estimates
  DRAFT: 'gray',
  SENT: 'amber',
  REJECTED: 'red',
  SUPERSEDED: 'gray',
  // invoices / payments
  ISSUED: 'blue',
  PARTIALLY_PAID: 'amber',
  PAID: 'green',
  FAILED: 'red',
  REFUNDED: 'violet',
  // purchases
  ORDERED: 'blue',
  RECEIVED: 'green',
  // notifications
  QUEUED: 'amber',
  // inspection conditions
  GOOD: 'green',
  ATTENTION: 'amber',
  CRITICAL: 'red',
  NOT_APPLICABLE: 'gray',
  // misc
  ACTIVE: 'green',
  INACTIVE: 'gray',
  AVAILABLE: 'green',
  BUSY: 'amber',
  LOW: 'gray',
  NORMAL: 'blue',
  HIGH: 'orange',
  URGENT: 'red',
  ADMIN: 'violet',
  SERVICE_ADVISOR: 'blue',
  MECHANIC: 'orange',
  ACCOUNTANT: 'cyan',
};

export function statusTone(status: string | null | undefined): Tone {
  if (!status) return 'gray';
  return TONES[status] ?? 'gray';
}

export function newIdempotencyKey(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') return crypto.randomUUID();
  // RFC 4122 v4 fallback for very old browsers
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    return (c === 'x' ? r : (r & 0x3) | 0x8).toString(16);
  });
}

/** Initials for avatars: "Ravi Kumar" → "RK" */
export function initials(name: string | null | undefined): string {
  if (!name) return '?';
  const parts = name.trim().split(/\s+/).filter(Boolean);
  return ((parts[0]?.[0] ?? '') + (parts.length > 1 ? parts[parts.length - 1][0] : '')).toUpperCase() || '?';
}
