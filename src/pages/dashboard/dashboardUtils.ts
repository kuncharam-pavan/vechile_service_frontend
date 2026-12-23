import type { ServiceStatus } from '../../lib/types';

/* Pure helpers for the dashboard (unit-tested). */

export type PeriodPreset = '7' | '14' | '30' | '90' | 'custom';
export const PERIOD_PRESETS: { id: PeriodPreset; label: string }[] = [
  { id: '7', label: '7 days' },
  { id: '14', label: '14 days' },
  { id: '30', label: '30 days' },
  { id: '90', label: '90 days' },
  { id: 'custom', label: 'Custom' },
];
export const MAX_RANGE_DAYS = 366;

const pad = (n: number) => String(n).padStart(2, '0');

export function ymd(d: Date): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** 'YYYY-MM-DD' (or 'YYYY-MM') as a local date; null when malformed. */
export function parseLocalDate(s: string): Date | null {
  const m = /^(\d{4})-(\d{2})(?:-(\d{2}))?$/.exec(s);
  if (!m) return null;
  const year = Number(m[1]);
  const month = Number(m[2]) - 1;
  const day = m[3] ? Number(m[3]) : 1;
  const d = new Date(year, month, day);
  // Reject dates the Date constructor would roll over (2026-13-01, 2026-02-30).
  return d.getFullYear() === year && d.getMonth() === month && d.getDate() === day ? d : null;
}

/** Inclusive day count between two YYYY-MM-DD dates. */
export function daysBetween(from: string, to: string): number {
  const a = parseLocalDate(from);
  const b = parseLocalDate(to);
  if (!a || !b) return 0;
  return Math.round((b.getTime() - a.getTime()) / 86_400_000) + 1;
}

/** Query for GET /dashboard: the last N days ending today, or a validated custom range. */
export function periodQuery(
  preset: PeriodPreset,
  custom: { from: string; to: string },
  today: Date = new Date(),
): { query: { from: string; to: string } | null; error: string | null } {
  if (preset !== 'custom') {
    const days = Number(preset);
    const start = new Date(today.getFullYear(), today.getMonth(), today.getDate() - (days - 1));
    return { query: { from: ymd(start), to: ymd(today) }, error: null };
  }
  if (!custom.from || !custom.to) return { query: null, error: 'Choose a start and an end date' };
  if (!parseLocalDate(custom.from) || !parseLocalDate(custom.to)) return { query: null, error: 'Enter valid dates' };
  if (custom.from > custom.to) return { query: null, error: 'The start date must be on or before the end date' };
  if (daysBetween(custom.from, custom.to) > MAX_RANGE_DAYS) return { query: null, error: `Choose at most ${MAX_RANGE_DAYS} days` };
  return { query: { from: custom.from, to: custom.to }, error: null };
}

/** '2026-12-05' → '5 Dec'. */
export function dayLabel(s: string): string {
  const d = parseLocalDate(s);
  return d ? d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' }) : s;
}

/** '2026-12' → 'Dec', or "Dec '26" when the series spans more than one year. */
export function monthLabel(s: string, withYear = false): string {
  const d = parseLocalDate(s);
  if (!d) return s;
  const month = d.toLocaleDateString('en-IN', { month: 'short' });
  return withYear ? `${month} '${String(d.getFullYear()).slice(2)}` : month;
}

export function spansYears(months: string[]): boolean {
  return new Set(months.map((m) => m.slice(0, 4))).size > 1;
}

export function greeting(hour: number): string {
  if (hour < 5) return 'Good evening';
  if (hour < 12) return 'Good morning';
  if (hour < 17) return 'Good afternoon';
  return 'Good evening';
}

export function firstName(name: string | null | undefined): string {
  return (name ?? '').trim().split(/\s+/)[0] ?? '';
}

/** 5.25 → '5.3 h'; 50 → '2.1 days'; null → '—'. */
export function formatHours(hours: number | null | undefined): string {
  if (hours === null || hours === undefined || !Number.isFinite(hours)) return '—';
  if (hours < 48) return `${hours.toFixed(1)} h`;
  return `${(hours / 24).toFixed(1)} days`;
}

/** Workflow stages for the "vehicles in the workshop" ring (every open status belongs to one). */
export const STATUS_STAGES: { label: string; statuses: ServiceStatus[] }[] = [
  { label: 'Checked in', statuses: ['PENDING'] },
  { label: 'Inspection & approval', statuses: ['INSPECTION', 'AWAITING_APPROVAL'] },
  { label: 'In service', statuses: ['APPROVED', 'IN_PROGRESS'] },
  { label: 'On hold', statuses: ['ON_HOLD'] },
  { label: 'Quality check', statuses: ['QUALITY_CHECK'] },
  { label: 'Ready for delivery', statuses: ['COMPLETED', 'READY_FOR_DELIVERY'] },
];

export function groupStatuses(rows: { status: string; count: number }[]): { label: string; value: number }[] {
  const counts = new Map(rows.map((r) => [r.status, r.count]));
  return STATUS_STAGES.map((stage) => ({
    label: stage.label,
    value: stage.statuses.reduce((sum, s) => sum + (counts.get(s) ?? 0), 0),
  }));
}

/** True when a promised time has passed. */
export function isOverdue(promisedAt: string | null | undefined, now: Date = new Date()): boolean {
  if (!promisedAt) return false;
  const t = new Date(promisedAt).getTime();
  return Number.isFinite(t) && t < now.getTime();
}
