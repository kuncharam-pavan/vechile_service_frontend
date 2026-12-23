import { describe, expect, it } from 'vitest';
import type { Booking } from '../jobs/types';
import {
  PAST_TOLERANCE_MS,
  atLocalTime,
  bookingActions,
  calendarHours,
  dayKey,
  isPastTime,
  isWithinOpeningHours,
  minutesLabel,
  openingHours,
  parseTimeOfDay,
  slotOccupancy,
  timeOptions,
  weekDays,
} from './utils';

const booking = (id: string, scheduledAt: Date, status: Booking['status'] = 'PENDING'): Booking => ({
  id,
  bookingNumber: `BK-${id}`,
  scheduledAt: scheduledAt.toISOString(),
  complaint: 'Periodic service',
  status,
  createdAt: scheduledAt.toISOString(),
  customerId: 'c',
  vehicleId: `v-${id}`,
});

describe('parseTimeOfDay / openingHours', () => {
  it('parses HH:MM into minutes after midnight', () => {
    expect(parseTimeOfDay('09:30')).toBe(570);
    expect(parseTimeOfDay('9:05')).toBe(545);
    expect(parseTimeOfDay('24:00')).toBe(1440);
  });
  it('rejects malformed values', () => {
    expect(parseTimeOfDay('24:30')).toBeNull();
    expect(parseTimeOfDay('9.30')).toBeNull();
    expect(parseTimeOfDay('09:60')).toBeNull();
    expect(parseTimeOfDay('')).toBeNull();
    expect(parseTimeOfDay(undefined)).toBeNull();
  });
  it('builds valid hours or falls back to the whole day', () => {
    expect(openingHours('09:00', '19:00')).toEqual({ open: 540, close: 1140, valid: true });
    expect(openingHours('19:00', '09:00')).toEqual({ open: 0, close: 1440, valid: false });
    expect(openingHours(undefined, '19:00').valid).toBe(false);
  });
});

describe('isWithinOpeningHours', () => {
  const hours = openingHours('09:00', '19:00');
  it('includes opening time and excludes closing time', () => {
    expect(isWithinOpeningHours(atLocalTime('2026-12-21', 540), hours)).toBe(true);
    expect(isWithinOpeningHours(atLocalTime('2026-12-21', 1139), hours)).toBe(true);
    expect(isWithinOpeningHours(atLocalTime('2026-12-21', 1140), hours)).toBe(false);
    expect(isWithinOpeningHours(atLocalTime('2026-12-21', 539), hours)).toBe(false);
  });
  it('accepts any time when hours are not configured', () => {
    expect(isWithinOpeningHours(atLocalTime('2026-12-21', 30), openingHours(null, null))).toBe(true);
  });
});

describe('time slots', () => {
  it('lists start times from opening until before closing', () => {
    const slots = timeOptions(openingHours('09:00', '11:00'));
    expect(slots).toEqual([540, 570, 600, 630]);
    expect(timeOptions(openingHours('09:00', '10:00'), 15)).toEqual([540, 555, 570, 585]);
  });
  it('formats minutes as a 12-hour clock', () => {
    expect(minutesLabel(570)).toBe('9:30 AM');
    expect(minutesLabel(0)).toBe('12:00 AM');
    expect(minutesLabel(720)).toBe('12:00 PM');
    expect(minutesLabel(1125)).toBe('6:45 PM');
  });
  it('builds a local date from a day and minutes', () => {
    const d = atLocalTime('2026-12-21', 615);
    expect(dayKey(d)).toBe('2026-12-21');
    expect([d.getHours(), d.getMinutes()]).toEqual([10, 15]);
  });
  it('shows a calendar row for every hour overlapping the opening hours', () => {
    expect(calendarHours(openingHours('09:30', '12:15'))).toEqual([9, 10, 11, 12]);
    expect(calendarHours(openingHours('09:00', '11:00'))).toEqual([9, 10]);
  });
});

describe('isPastTime', () => {
  const now = new Date(2026, 11, 20, 12, 0);
  it('tolerates a few minutes of form latency', () => {
    expect(isPastTime(new Date(now.getTime() - PAST_TOLERANCE_MS + 1000), now)).toBe(false);
    expect(isPastTime(new Date(now.getTime() - PAST_TOLERANCE_MS - 1000), now)).toBe(true);
    expect(isPastTime(new Date(now.getTime() + 60_000), now)).toBe(false);
  });
});

describe('slotOccupancy', () => {
  it('counts bookings per clock hour, ignoring cancelled, no-shows and the excluded booking', () => {
    const occ = slotOccupancy(
      [
        booking('a', atLocalTime('2026-12-21', 600)),
        booking('b', atLocalTime('2026-12-21', 630), 'CONFIRMED'),
        booking('c', atLocalTime('2026-12-21', 645), 'CANCELLED'),
        booking('d', atLocalTime('2026-12-21', 615), 'NO_SHOW'),
        booking('e', atLocalTime('2026-12-21', 660), 'CHECKED_IN'),
      ],
      'b',
    );
    expect(occ.get(10)).toBe(1);
    expect(occ.get(11)).toBe(1);
    expect(occ.size).toBe(2);
  });
});

describe('bookingActions', () => {
  const now = new Date(2026, 11, 20, 12, 0);
  const at = (h: number) => new Date(2026, 11, 20, h, 0).toISOString();
  it('offers confirm only for pending bookings', () => {
    expect(bookingActions({ status: 'PENDING', scheduledAt: at(15) }, now).confirm).toBe(true);
    expect(bookingActions({ status: 'CONFIRMED', scheduledAt: at(15) }, now).confirm).toBe(false);
  });
  it('allows a no-show only once the slot has started', () => {
    expect(bookingActions({ status: 'CONFIRMED', scheduledAt: at(15) }, now).noShow).toBe(false);
    expect(bookingActions({ status: 'CONFIRMED', scheduledAt: at(10) }, now).noShow).toBe(true);
  });
  it('closes every action for finished bookings', () => {
    for (const status of ['CHECKED_IN', 'CANCELLED', 'NO_SHOW'] as const) {
      expect(bookingActions({ status, scheduledAt: at(10) }, now)).toEqual({
        confirm: false,
        edit: false,
        checkIn: false,
        cancel: false,
        noShow: false,
      });
    }
  });
});

describe('weekDays', () => {
  it('returns seven consecutive local days', () => {
    const days = weekDays(new Date(2026, 11, 28, 18));
    expect(days.map(dayKey)).toEqual(['2026-12-28', '2026-12-29', '2026-12-30', '2026-12-31', '2027-01-01', '2027-01-02', '2027-01-03']);
    expect(days[0].getHours()).toBe(0);
  });
});
