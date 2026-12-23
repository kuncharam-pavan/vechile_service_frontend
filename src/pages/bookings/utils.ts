import type { Booking, BookingStatus } from '../jobs/types';

export const BOOKING_STATUS_OPTIONS: { value: BookingStatus; label: string }[] = [
  { value: 'PENDING', label: 'Pending' },
  { value: 'CONFIRMED', label: 'Confirmed' },
  { value: 'CHECKED_IN', label: 'Checked in' },
  { value: 'CANCELLED', label: 'Cancelled' },
  { value: 'NO_SHOW', label: 'No show' },
];

export const OPEN_BOOKING: BookingStatus[] = ['PENDING', 'CONFIRMED'];

export function isBookingOpen(status: BookingStatus): boolean {
  return OPEN_BOOKING.includes(status);
}

export function startOfDay(d: Date): Date {
  const x = new Date(d);
  x.setHours(0, 0, 0, 0);
  return x;
}

export function addDays(d: Date, days: number): Date {
  const x = new Date(d);
  x.setDate(x.getDate() + days);
  return x;
}

/** Local calendar key YYYY-MM-DD (not UTC, so late-evening bookings stay on their day). */
export function dayKey(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

/** Monday-based week containing `d`: [from 00:00, to 23:59:59.999]. */
export function weekRange(d: Date): { from: Date; to: Date } {
  const start = startOfDay(d);
  const weekday = (start.getDay() + 6) % 7; // Monday = 0
  const from = addDays(start, -weekday);
  const to = new Date(addDays(from, 7).getTime() - 1);
  return { from, to };
}

export function dayRange(d: Date): { from: Date; to: Date } {
  const from = startOfDay(d);
  return { from, to: new Date(addDays(from, 1).getTime() - 1) };
}

export interface DayGroup {
  key: string;
  date: Date;
  slots: { hour: number; bookings: Booking[] }[];
  total: number;
}

/** Groups bookings by local day and clock hour, filling every day in [from, to]. */
export function groupByDayAndHour(bookings: Booking[], from: Date, to: Date): DayGroup[] {
  const days: DayGroup[] = [];
  for (let d = startOfDay(from); d.getTime() <= to.getTime(); d = addDays(d, 1)) {
    days.push({ key: dayKey(d), date: new Date(d), slots: [], total: 0 });
  }
  const byKey = new Map(days.map((g) => [g.key, g]));
  const sorted = [...bookings].sort((a, b) => a.scheduledAt.localeCompare(b.scheduledAt));
  for (const b of sorted) {
    const at = new Date(b.scheduledAt);
    const group = byKey.get(dayKey(at));
    if (!group) continue;
    const hour = at.getHours();
    let slot = group.slots.find((s) => s.hour === hour);
    if (!slot) {
      slot = { hour, bookings: [] };
      group.slots.push(slot);
    }
    slot.bookings.push(b);
    group.total += 1;
  }
  for (const g of days) g.slots.sort((a, b) => a.hour - b.hour);
  return days;
}

/** Bookings that count toward slot capacity (cancelled and no-shows free the slot). */
export function countsTowardCapacity(b: Booking): boolean {
  return b.status !== 'CANCELLED' && b.status !== 'NO_SHOW';
}

export function parseHour(hhmm: string | undefined, fallback: number): number {
  if (!hhmm) return fallback;
  const h = Number(hhmm.split(':')[0]);
  return Number.isInteger(h) && h >= 0 && h <= 23 ? h : fallback;
}

export function hourLabel(hour: number): string {
  const suffix = hour >= 12 ? 'PM' : 'AM';
  const h = hour % 12 === 0 ? 12 : hour % 12;
  return `${h}:00 ${suffix}`;
}

/* ───────────────────────── opening hours & slots (mirror backend/src/bookings/booking-rules.ts) */

/** "09:30" → 570 minutes after midnight; null when malformed. */
export function parseTimeOfDay(hhmm: string | null | undefined): number | null {
  if (!hhmm) return null;
  const m = /^(\d{1,2}):(\d{2})$/.exec(hhmm.trim());
  if (!m) return null;
  const h = Number(m[1]);
  const min = Number(m[2]);
  if (h > 24 || min > 59 || (h === 24 && min > 0)) return null;
  return h * 60 + min;
}

export interface OpeningHours {
  open: number;
  close: number;
  /** False when the settings are missing or malformed — the server then accepts any time. */
  valid: boolean;
}

export function openingHours(openingTime?: string | null, closingTime?: string | null): OpeningHours {
  const open = parseTimeOfDay(openingTime);
  const close = parseTimeOfDay(closingTime);
  if (open === null || close === null || open >= close) return { open: 0, close: 24 * 60, valid: false };
  return { open, close, valid: true };
}

/** Same rule as the server: open ≤ time < close (local time). */
export function isWithinOpeningHours(when: Date, hours: OpeningHours): boolean {
  if (!hours.valid) return true;
  const minutes = when.getHours() * 60 + when.getMinutes();
  return minutes >= hours.open && minutes < hours.close;
}

/** Bookable start times (minutes after midnight) from opening until before closing. */
export function timeOptions(hours: OpeningHours, step = 30): number[] {
  const out: number[] = [];
  for (let m = hours.open; m < hours.close; m += step) out.push(m);
  return out;
}

/** 570 → "9:30 AM" */
export function minutesLabel(minutes: number): string {
  const h = Math.floor(minutes / 60) % 24;
  const m = minutes % 60;
  const suffix = h >= 12 ? 'PM' : 'AM';
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12}:${String(m).padStart(2, '0')} ${suffix}`;
}

/** Local Date for a YYYY-MM-DD day plus minutes after midnight. */
export function atLocalTime(day: string, minutes: number): Date {
  const [y, mo, d] = day.split('-').map(Number);
  return new Date(y, (mo ?? 1) - 1, d ?? 1, Math.floor(minutes / 60), minutes % 60, 0, 0);
}

/** The server allows a booking time up to five minutes in the past (form latency). */
export const PAST_TOLERANCE_MS = 5 * 60_000;

export function isPastTime(when: Date, now: Date = new Date()): boolean {
  return when.getTime() < now.getTime() - PAST_TOLERANCE_MS;
}

/** Bookings per local clock hour that occupy capacity, optionally ignoring one booking (when rescheduling it). */
export function slotOccupancy(bookings: Booking[], excludeId?: string): Map<number, number> {
  const counts = new Map<number, number>();
  for (const b of bookings) {
    if (b.id === excludeId || !countsTowardCapacity(b)) continue;
    const hour = new Date(b.scheduledAt).getHours();
    counts.set(hour, (counts.get(hour) ?? 0) + 1);
  }
  return counts;
}

/** Clock hours shown as calendar rows: every hour that overlaps the opening hours. */
export function calendarHours(hours: OpeningHours): number[] {
  const first = Math.floor(hours.open / 60);
  const last = Math.ceil(hours.close / 60) - 1;
  const out: number[] = [];
  for (let h = first; h <= last; h++) out.push(h);
  return out;
}

export interface BookingActionSet {
  confirm: boolean;
  edit: boolean;
  checkIn: boolean;
  cancel: boolean;
  noShow: boolean;
}

/** Status-driven actions (callers add the permission checks): mirrors BOOKING_TRANSITIONS on the server. */
export function bookingActions(b: Pick<Booking, 'status' | 'scheduledAt'>, now: Date = new Date()): BookingActionSet {
  const open = isBookingOpen(b.status);
  return {
    confirm: b.status === 'PENDING',
    edit: open,
    checkIn: open,
    cancel: open,
    noShow: open && new Date(b.scheduledAt).getTime() <= now.getTime(),
  };
}

/** Seven consecutive local days starting at `from`. */
export function weekDays(from: Date): Date[] {
  return Array.from({ length: 7 }, (_, i) => addDays(startOfDay(from), i));
}
