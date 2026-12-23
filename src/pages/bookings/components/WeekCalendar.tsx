import { useMemo } from 'react';
import { Plus } from 'lucide-react';
import { statusTone } from '../../../lib/format';
import { cx } from '../../../components/ui';
import { dotTone } from '../../../components/ui/tones';
import type { Booking } from '../../jobs/types';
import {
  atLocalTime,
  calendarHours,
  countsTowardCapacity,
  dayKey,
  groupByDayAndHour,
  hourLabel,
  isPastTime,
  isWithinOpeningHours,
  type OpeningHours,
} from '../utils';

interface Props {
  bookings: Booking[];
  from: Date;
  to: Date;
  hours: OpeningHours;
  capacity?: number;
  /** When set, free future slots offer a "book this slot" button. */
  onCreateAt?: (day: string, minutes: number) => void;
  onOpen: (booking: Booking) => void;
}

const WEEKDAY = new Intl.DateTimeFormat('en-IN', { weekday: 'short' });
const DAY_MONTH = new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short' });
const CLOCK = new Intl.DateTimeFormat('en-IN', { hour: 'numeric', minute: '2-digit' });

/** Week grid: one column per day, one row per clock hour, with per-hour capacity. */
export function WeekCalendar({ bookings, from, to, hours, capacity, onCreateAt, onOpen }: Props) {
  const days = useMemo(() => groupByDayAndHour(bookings, from, to), [bookings, from, to]);
  const rows = useMemo(() => {
    const set = new Set(calendarHours(hours));
    for (const d of days) for (const s of d.slots) set.add(s.hour);
    return [...set].sort((a, b) => a - b);
  }, [days, hours]);
  const today = dayKey(new Date());

  return (
    <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-sm">
      <table className="w-full min-w-[60rem] table-fixed border-collapse text-sm">
        <caption className="sr-only">Bookings for the week, by day and hour</caption>
        <thead>
          <tr className="border-b border-slate-200 bg-slate-50/80">
            <th scope="col" className="w-20 px-2 py-2 text-left text-xs font-medium text-slate-500">
              Time
            </th>
            {days.map((d) => (
              <th
                key={d.key}
                scope="col"
                className={cx('px-2 py-2 text-left font-medium', d.key === today ? 'text-brand-700' : 'text-slate-700')}
              >
                <span className="block text-xs uppercase tracking-wide">{WEEKDAY.format(d.date)}</span>
                <span className="flex items-center gap-2">
                  <span className={cx(d.key === today && 'rounded-md bg-brand-500 px-1.5 text-white')}>{DAY_MONTH.format(d.date)}</span>
                  {d.total > 0 && <span className="text-xs font-normal text-slate-500">{d.total} booked</span>}
                </span>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((hour) => (
            <tr key={hour} className="border-b border-slate-100 last:border-0">
              <th scope="row" className="px-2 py-2 text-left align-top text-xs font-medium text-slate-500">
                {hourLabel(hour)}
              </th>
              {days.map((d) => {
                const slot = d.slots.find((s) => s.hour === hour);
                const list = slot?.bookings ?? [];
                const used = list.filter(countsTowardCapacity).length;
                const full = capacity !== undefined && used >= capacity;
                const startMinutes = Math.max(hour * 60, hours.valid ? hours.open : 0);
                const at = atLocalTime(d.key, startMinutes);
                const bookable =
                  !!onCreateAt && !full && !isPastTime(at) && startMinutes < (hour + 1) * 60 && isWithinOpeningHours(at, hours);
                return (
                  <td
                    key={d.key}
                    className={cx('group h-20 px-1.5 py-1.5 align-top', d.key === today && 'bg-brand-50/30', full && 'bg-rose-50/40')}
                  >
                    <div className="flex h-full flex-col gap-1">
                      {list.map((b) => (
                        <button
                          key={b.id}
                          type="button"
                          onClick={() => onOpen(b)}
                          className={cx(
                            'flex w-full items-center gap-1.5 rounded-lg border px-1.5 py-1 text-left text-xs transition hover:border-brand-300 hover:bg-brand-50',
                            countsTowardCapacity(b) ? 'border-slate-200 bg-white' : 'border-dashed border-slate-200 bg-slate-50 text-slate-400 line-through',
                          )}
                          aria-label={`${b.bookingNumber}, ${b.vehicle?.registrationNumber ?? ''}, ${b.customer?.name ?? ''}, ${b.status.toLowerCase().replace('_', ' ')}`}
                        >
                          <span className={cx('h-2 w-2 shrink-0 rounded-full', dotTone[statusTone(b.status)])} aria-hidden />
                          <span className="shrink-0 tabular-nums text-slate-500">{CLOCK.format(new Date(b.scheduledAt))}</span>
                          <span className="truncate font-medium text-slate-800">{b.vehicle?.registrationNumber ?? b.bookingNumber}</span>
                        </button>
                      ))}
                      <div className="mt-auto flex items-center justify-between gap-1">
                        {capacity !== undefined && (used > 0 || full) ? (
                          <span className={cx('text-[11px] tabular-nums', full ? 'font-medium text-rose-600' : 'text-slate-400')}>
                            {used}/{capacity}
                          </span>
                        ) : (
                          <span />
                        )}
                        {bookable && (
                          <button
                            type="button"
                            onClick={() => onCreateAt?.(d.key, startMinutes)}
                            className="rounded-md p-0.5 text-slate-300 transition hover:bg-brand-50 hover:text-brand-600 group-hover:text-slate-500"
                            aria-label={`New booking on ${DAY_MONTH.format(d.date)} at ${hourLabel(hour)}`}
                          >
                            <Plus className="h-4 w-4" aria-hidden />
                          </button>
                        )}
                      </div>
                    </div>
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
