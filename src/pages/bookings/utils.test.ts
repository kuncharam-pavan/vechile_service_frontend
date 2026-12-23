import { describe, expect, it } from 'vitest';
import type { Booking } from '../jobs/types';
import { countsTowardCapacity, dayKey, groupByDayAndHour, hourLabel, isBookingOpen, parseHour, weekRange } from './utils';

const booking = (id: string, scheduledAt: string, over: Partial<Booking> = {}): Booking => ({
  id,
  bookingNumber: `BK-${id}`,
  scheduledAt,
  complaint: 'Periodic service',
  status: 'PENDING',
  createdAt: scheduledAt,
  customerId: 'c',
  vehicleId: 'v',
  ...over,
});

describe('weekRange', () => {
  it('starts on Monday and spans seven days', () => {
    const { from, to } = weekRange(new Date(2026, 11, 11, 15)); // Friday 11 Dec 2026
    expect(dayKey(from)).toBe('2026-12-07');
    expect(dayKey(to)).toBe('2026-12-13');
    expect(to.getHours()).toBe(23);
  });
  it('keeps Sunday in the preceding week', () => {
    expect(dayKey(weekRange(new Date(2026, 11, 13, 10)).from)).toBe('2026-12-07');
  });
});

describe('groupByDayAndHour', () => {
  it('fills every day and groups bookings into sorted hourly slots', () => {
    const from = new Date(2026, 11, 7);
    const to = new Date(2026, 11, 9, 23, 59);
    const groups = groupByDayAndHour(
      [
        booking('b', new Date(2026, 11, 8, 11, 30).toISOString()),
        booking('a', new Date(2026, 11, 8, 9, 0).toISOString()),
        booking('c', new Date(2026, 11, 8, 11, 0).toISOString()),
        booking('x', new Date(2026, 11, 20, 9, 0).toISOString()),
      ],
      from,
      to,
    );
    expect(groups.map((g) => g.key)).toEqual(['2026-12-07', '2026-12-08', '2026-12-09']);
    expect(groups[0].total).toBe(0);
    expect(groups[1].slots.map((s) => s.hour)).toEqual([9, 11]);
    expect(groups[1].slots[1].bookings.map((b) => b.id)).toEqual(['c', 'b']);
  });
});

describe('helpers', () => {
  it('knows which bookings are open and occupy a slot', () => {
    expect(isBookingOpen('CONFIRMED')).toBe(true);
    expect(isBookingOpen('CHECKED_IN')).toBe(false);
    expect(countsTowardCapacity(booking('a', '2026-12-11T09:00:00Z', { status: 'NO_SHOW' }))).toBe(false);
    expect(countsTowardCapacity(booking('a', '2026-12-11T09:00:00Z', { status: 'CHECKED_IN' }))).toBe(true);
  });
  it('parses opening hours with fallback', () => {
    expect(parseHour('09:00', 8)).toBe(9);
    expect(parseHour('bad', 8)).toBe(8);
    expect(parseHour(undefined, 19)).toBe(19);
  });
  it('labels hours in 12-hour format', () => {
    expect(hourLabel(0)).toBe('12:00 AM');
    expect(hourLabel(9)).toBe('9:00 AM');
    expect(hourLabel(12)).toBe('12:00 PM');
    expect(hourLabel(17)).toBe('5:00 PM');
  });
});
