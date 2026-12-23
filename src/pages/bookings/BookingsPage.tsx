import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  CalendarCheck,
  CalendarClock,
  CalendarDays,
  CalendarPlus,
  ChevronLeft,
  ChevronRight,
  ClipboardList,
  Hourglass,
  List,
  X,
} from 'lucide-react';
import { api, type Query } from '../../lib/api';
import { dateTime, num, relative } from '../../lib/format';
import { useList, useMutation, useQuery } from '../../lib/hooks';
import {
  Badge,
  Button,
  Card,
  DataTable,
  ErrorState,
  FilterBar,
  IconButton,
  Input,
  PageHeader,
  SearchInput,
  Select,
  StatCard,
  StatusBadge,
  cx,
  type Column,
} from '../../components/ui';
import { useAuth } from '../../auth/AuthContext';
import { PlateBadge } from '../vehicles/components/PlateBadge';
import type { Booking, BookingStatus, CustomerRef, JobCard, VehicleRef, WorkshopSettings } from '../jobs/types';
import { useAllPages } from '../jobs/hooks';
import {
  BOOKING_STATUS_OPTIONS,
  atLocalTime,
  bookingActions,
  dayKey,
  dayRange,
  isBookingOpen,
  isPastTime,
  minutesLabel,
  openingHours,
  weekRange,
} from './utils';
import { BookingFormModal, type BookingFormInitial } from './components/BookingFormModal';
import { BookingDetailModal } from './components/BookingDetailModal';
import { BookingStatusModal, type ClosingStatus } from './components/BookingStatusModal';
import { CheckInModal } from './components/CheckInModal';
import { WeekCalendar } from './components/WeekCalendar';

const PAGE_SIZE = 15;
const DAY_RE = /^\d{4}-\d{2}-\d{2}$/;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const RANGE_FMT = new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });

function validDay(v: string | null): string {
  return v && DAY_RE.test(v) && !Number.isNaN(atLocalTime(v, 0).getTime()) ? v : '';
}

function validId(v: string | null): string {
  return v && UUID_RE.test(v) ? v : '';
}

/** Total rows for a bookings query (one-row request). */
function useBookingCount(query: Query) {
  const { meta, loading, reload } = useList<Booking>('/bookings', { ...query, limit: 1 });
  return { value: loading && !meta ? '—' : num(meta?.total ?? 0), reload };
}

type FormState = { booking?: Booking; initial?: BookingFormInitial };

export default function BookingsPage() {
  const navigate = useNavigate();
  const { can } = useAuth();
  const canWrite = can('bookings.write');
  const canCheckIn = canWrite && can('jobs.write');
  const [params, setParams] = useSearchParams();

  const view = params.get('view') === 'calendar' ? 'calendar' : 'list';
  const statusParam = params.get('status') ?? '';
  const status = (BOOKING_STATUS_OPTIONS.some((o) => o.value === statusParam) ? statusParam : '') as '' | BookingStatus;
  const search = params.get('search') ?? '';
  const customerId = validId(params.get('customerId'));
  const vehicleId = validId(params.get('vehicleId'));
  const from = validDay(params.get('from'));
  const to = validDay(params.get('to'));
  const weekParam = validDay(params.get('week'));
  const page = Math.max(1, Number(params.get('page')) || 1);

  const setParam = (updates: Record<string, string | null>, resetPage = true) => {
    const next = new URLSearchParams(params);
    for (const [k, v] of Object.entries(updates)) {
      if (v) next.set(k, v);
      else next.delete(k);
    }
    if (resetPage) next.delete('page');
    setParams(next, { replace: true });
  };

  const { data: settings, error: settingsError } = useQuery<WorkshopSettings>('/settings');
  const hours = useMemo(() => openingHours(settings?.openingTime, settings?.closingTime), [settings?.openingTime, settings?.closingTime]);
  const capacity = settings?.bookingSlotCapacity;

  // Stable "today" bounds for the counters (fixed for the life of the page).
  const [today] = useState(() => {
    const r = dayRange(new Date());
    return { key: dayKey(r.from), from: r.from.toISOString(), to: r.to.toISOString() };
  });
  const todayCount = useBookingCount({ from: today.from, to: today.to });
  const pendingCount = useBookingCount({ status: 'PENDING' });
  const upcomingCount = useBookingCount({ status: 'CONFIRMED', from: today.from });
  const checkedInCount = useBookingCount({ status: 'CHECKED_IN', from: today.from, to: today.to });

  const filters: Query = { status, search, customerId, vehicleId };
  const listQuery: Query = {
    ...filters,
    from: from ? atLocalTime(from, 0).toISOString() : undefined,
    to: to ? dayRange(atLocalTime(to, 0)).to.toISOString() : undefined,
    page,
    limit: PAGE_SIZE,
  };
  const list = useList<Booking>(view === 'list' ? '/bookings' : null, listQuery);

  const week = useMemo(() => weekRange(weekParam ? atLocalTime(weekParam, 0) : new Date()), [weekParam]);
  const calendar = useAllPages<Booking>(
    view === 'calendar' ? '/bookings' : null,
    { ...filters, from: week.from.toISOString(), to: week.to.toISOString(), sortOrder: 'asc' },
    5,
  );

  // Names for the customer / vehicle filter chips.
  const customerQuery = useQuery<CustomerRef>(customerId && can('customers.read') ? `/customers/${customerId}` : null);
  const vehicleQuery = useQuery<VehicleRef>(vehicleId && can('vehicles.read') ? `/vehicles/${vehicleId}` : null);
  const loaded = view === 'list' ? list.rows : calendar.rows;
  const customerName =
    customerQuery.data?.name ?? loaded.find((b) => b.customerId === customerId)?.customer?.name ?? (customerId ? 'Selected customer' : '');
  const vehicleLabel =
    vehicleQuery.data?.registrationNumber ??
    loaded.find((b) => b.vehicleId === vehicleId)?.vehicle?.registrationNumber ??
    (vehicleId ? 'Selected vehicle' : '');

  const [detail, setDetail] = useState<Booking | null>(null);
  const [form, setForm] = useState<FormState | null>(null);
  const [checkIn, setCheckIn] = useState<Booking | null>(null);
  const [closing, setClosing] = useState<{ booking: Booking; status: ClosingStatus } | null>(null);

  // "New booking" links from the customer profile (`?customerId=`) and dashboard (`?new=1`) open the form once.
  const autoOpened = useRef(false);
  useEffect(() => {
    if (autoOpened.current || !canWrite) return;
    const wantsNew = params.get('new') === '1';
    if (!wantsNew && !customerId) return;
    if (customerId && customerQuery.loading) return;
    autoOpened.current = true;
    setForm({ initial: { customerId: customerId || undefined, customerName: customerId ? customerName : undefined, vehicleId: vehicleId || undefined } });
    if (wantsNew) {
      const next = new URLSearchParams(params);
      next.delete('new');
      setParams(next, { replace: true });
    }
  }, [canWrite, customerId, customerName, vehicleId, customerQuery.loading, params, setParams]);

  const refresh = () => {
    if (view === 'list') list.reload();
    else calendar.reload();
    todayCount.reload();
    pendingCount.reload();
    upcomingCount.reload();
    checkedInCount.reload();
  };

  const confirm = useMutation(
    (b: Booking) => api.patch<Booking>(`/bookings/${b.id}/status`, { status: 'CONFIRMED' }),
    {
      success: (b) => `${b.bookingNumber} confirmed`,
      onSuccess: (b) => {
        setDetail((d) => (d && d.id === b.id ? { ...d, ...b } : d));
        refresh();
      },
    },
  );

  const openCreate = (initial?: BookingFormInitial) =>
    setForm({ initial: { customerId: customerId || undefined, customerName: customerId ? customerName : undefined, vehicleId: vehicleId || undefined, ...initial } });

  const columns = useMemo<Column<Booking>[]>(
    () => [
      {
        key: 'bookingNumber',
        header: 'Booking',
        render: (b) => (
          <div>
            <p className="font-mono text-sm font-medium text-slate-900">{b.bookingNumber}</p>
            <p className="text-xs text-slate-500">Created {relative(b.createdAt)}</p>
          </div>
        ),
      },
      {
        key: 'scheduledAt',
        header: 'Scheduled',
        render: (b) => (
          <div className="whitespace-nowrap">
            <p className="text-slate-800">{dateTime(b.scheduledAt)}</p>
            <p className="text-xs text-slate-500">
              {relative(b.scheduledAt)}
              {isBookingOpen(b.status) && isPastTime(new Date(b.scheduledAt)) && (
                <Badge tone="amber" className="ml-2">
                  Late
                </Badge>
              )}
            </p>
          </div>
        ),
      },
      {
        key: 'customer',
        header: 'Customer',
        render: (b) => (
          <div>
            <p className="text-slate-800">{b.customer?.name ?? '—'}</p>
            {b.customer?.phone && <p className="text-xs text-slate-500">{b.customer.phone}</p>}
          </div>
        ),
      },
      {
        key: 'vehicle',
        header: 'Vehicle',
        render: (b) =>
          b.vehicle ? (
            <div>
              <PlateBadge value={b.vehicle.registrationNumber} />
              <p className="mt-1 text-xs text-slate-500">
                {b.vehicle.brand} {b.vehicle.model}
              </p>
            </div>
          ) : (
            '—'
          ),
      },
      {
        key: 'work',
        header: 'Requested work',
        className: 'max-w-xs',
        render: (b) => (
          <div className="min-w-0">
            {b.servicePackage && <p className="truncate text-xs font-medium text-brand-700">{b.servicePackage.name}</p>}
            <p className="line-clamp-2 text-sm text-slate-600">{b.complaint}</p>
          </div>
        ),
      },
      {
        key: 'status',
        header: 'Status',
        render: (b) => (
          <div className="space-y-1">
            <StatusBadge status={b.status} />
            {b.serviceOrder && <p className="font-mono text-xs text-slate-500">{b.serviceOrder.orderNumber}</p>}
          </div>
        ),
      },
      {
        key: 'actions',
        header: 'Actions',
        align: 'right',
        render: (b) => {
          const a = bookingActions(b);
          return (
            <div className="flex justify-end gap-2" onClick={(e) => e.stopPropagation()}>
              {canWrite && a.confirm && (
                <Button size="sm" variant="outline" icon={CalendarCheck} onClick={() => confirm.run(b)} disabled={confirm.loading}>
                  Confirm
                </Button>
              )}
              {canCheckIn && a.checkIn && (
                <Button size="sm" icon={ClipboardList} onClick={() => setCheckIn(b)}>
                  Check in
                </Button>
              )}
              {b.serviceOrder && can('jobs.read') && (
                <Button size="sm" variant="ghost" onClick={() => navigate(`/jobs/${b.serviceOrder?.id}`)}>
                  Job card
                </Button>
              )}
            </div>
          );
        },
      },
    ],
    [canWrite, canCheckIn, can, confirm, navigate],
  );

  const hasFilters = !!(status || search || customerId || vehicleId || from || to);
  const weekLabel = `${RANGE_FMT.format(week.from)} – ${RANGE_FMT.format(week.to)}`;
  const shiftWeek = (days: number) => {
    const d = new Date(week.from);
    d.setDate(d.getDate() + days);
    setParam({ week: dayKey(d) }, false);
  };

  return (
    <div className="animate-fade-in space-y-6 p-4 sm:p-6 lg:p-8">
      <PageHeader
        title="Bookings"
        subtitle={
          hours.valid
            ? `Open ${minutesLabel(hours.open)} – ${minutesLabel(hours.close)}${capacity !== undefined ? ` · ${capacity} vehicles per hour` : ''}`
            : 'Service appointments and check-in'
        }
        icon={CalendarDays}
        actions={
          canWrite && (
            <Button icon={CalendarPlus} onClick={() => openCreate()}>
              New booking
            </Button>
          )
        }
      />

      <div className="grid grid-cols-2 gap-4 xl:grid-cols-4">
        <StatCard label="Today" value={todayCount.value} icon={CalendarDays} tone="orange" hint="Bookings scheduled today" to={`/bookings?from=${today.key}&to=${today.key}`} />
        <StatCard label="Awaiting confirmation" value={pendingCount.value} icon={Hourglass} tone="amber" to="/bookings?status=PENDING" />
        <StatCard label="Confirmed from today" value={upcomingCount.value} icon={CalendarCheck} tone="blue" to={`/bookings?status=CONFIRMED&from=${today.key}`} />
        <StatCard label="Checked in today" value={checkedInCount.value} icon={ClipboardList} tone="green" to={`/bookings?status=CHECKED_IN&from=${today.key}&to=${today.key}`} />
      </div>

      {settingsError && (
        <p className="rounded-xl bg-amber-50 px-4 py-2.5 text-sm text-amber-800 ring-1 ring-amber-200">
          Workshop hours could not be loaded; the server still validates booking times and slot capacity.
        </p>
      )}

      <Card padded={false}>
        <div className="space-y-3 border-b border-slate-100 p-4">
          <FilterBar>
            <div className="inline-flex rounded-xl border border-slate-200 bg-slate-50 p-1" role="group" aria-label="View">
              {(
                [
                  { id: 'list', label: 'List', icon: List },
                  { id: 'calendar', label: 'Week', icon: CalendarClock },
                ] as const
              ).map((v) => (
                <button
                  key={v.id}
                  type="button"
                  aria-pressed={view === v.id}
                  onClick={() => setParam({ view: v.id === 'list' ? null : v.id })}
                  className={cx(
                    'inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-medium transition',
                    view === v.id ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500 hover:text-slate-800',
                  )}
                >
                  <v.icon className="h-4 w-4" aria-hidden /> {v.label}
                </button>
              ))}
            </div>
            <SearchInput value={search} onChange={(v) => setParam({ search: v || null })} placeholder="Booking no., customer, phone, registration…" />
            <Select
              aria-label="Filter by status"
              placeholder="All statuses"
              value={status}
              onChange={(e) => setParam({ status: e.target.value || null })}
              options={BOOKING_STATUS_OPTIONS}
              className="sm:w-44"
            />
            {view === 'list' && (
              <>
                <Input
                  aria-label="Scheduled from"
                  type="date"
                  value={from}
                  max={to || undefined}
                  onChange={(e) => setParam({ from: e.target.value || null })}
                  className="sm:w-40"
                />
                <Input
                  aria-label="Scheduled to"
                  type="date"
                  value={to}
                  min={from || undefined}
                  onChange={(e) => setParam({ to: e.target.value || null })}
                  className="sm:w-40"
                />
              </>
            )}
          </FilterBar>
          {(customerId || vehicleId || hasFilters) && (
            <div className="flex flex-wrap items-center gap-2 text-sm">
              {customerId && (
                <span className="inline-flex items-center gap-1 rounded-full bg-brand-50 px-3 py-1 text-brand-700">
                  Customer: {customerName}
                  <button type="button" onClick={() => setParam({ customerId: null })} aria-label="Clear customer filter" className="rounded-full p-0.5 hover:bg-brand-100">
                    <X className="h-3.5 w-3.5" aria-hidden />
                  </button>
                </span>
              )}
              {vehicleId && (
                <span className="inline-flex items-center gap-1 rounded-full bg-brand-50 px-3 py-1 text-brand-700">
                  Vehicle: {vehicleLabel}
                  <button type="button" onClick={() => setParam({ vehicleId: null })} aria-label="Clear vehicle filter" className="rounded-full p-0.5 hover:bg-brand-100">
                    <X className="h-3.5 w-3.5" aria-hidden />
                  </button>
                </span>
              )}
              {hasFilters && (
                <button
                  type="button"
                  className="font-medium text-slate-500 hover:text-brand-600"
                  onClick={() => setParam({ status: null, search: null, customerId: null, vehicleId: null, from: null, to: null })}
                >
                  Clear all filters
                </button>
              )}
            </div>
          )}
        </div>

        {view === 'list' ? (
          <DataTable
            columns={columns}
            rows={list.rows}
            loading={list.loading}
            error={list.error}
            onRetry={list.reload}
            rowKey={(b) => b.id}
            onRowClick={setDetail}
            meta={list.meta}
            onPageChange={(p) => setParam({ page: p > 1 ? String(p) : null }, false)}
            className="rounded-none border-0 shadow-none"
            empty={{
              title: hasFilters ? 'No bookings match these filters' : 'No bookings yet',
              description: hasFilters ? 'Try a different status, date range or search.' : 'Book a service slot to see it here.',
              action: canWrite ? (
                <Button icon={CalendarPlus} onClick={() => openCreate()}>
                  New booking
                </Button>
              ) : undefined,
            }}
          />
        ) : (
          <div className="space-y-4 p-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <IconButton variant="outline" size="sm" icon={ChevronLeft} label="Previous week" onClick={() => shiftWeek(-7)} />
                <Button variant="outline" size="sm" onClick={() => setParam({ week: null }, false)}>
                  This week
                </Button>
                <IconButton variant="outline" size="sm" icon={ChevronRight} label="Next week" onClick={() => shiftWeek(7)} />
                <h2 className="ml-2 text-sm font-semibold text-slate-800" aria-live="polite">
                  {weekLabel}
                </h2>
              </div>
              <p className="text-sm text-slate-500">
                {calendar.loading ? 'Loading…' : `${num(calendar.total)} ${calendar.total === 1 ? 'booking' : 'bookings'}`}
                {canWrite && ' · select + on a free slot to book it'}
              </p>
            </div>
            {calendar.truncated && (
              <p className="rounded-xl bg-amber-50 px-3 py-2 text-sm text-amber-800 ring-1 ring-amber-200">
                Showing the first {num(calendar.rows.length)} bookings of this week. Narrow the filters to see the rest.
              </p>
            )}
            {calendar.error && calendar.rows.length === 0 ? (
              <ErrorState error={calendar.error} onRetry={calendar.reload} />
            ) : (
              <div className={cx(calendar.loading && 'opacity-60 transition-opacity')} aria-busy={calendar.loading}>
                <WeekCalendar
                  bookings={calendar.rows}
                  from={week.from}
                  to={week.to}
                  hours={hours}
                  capacity={capacity}
                  onOpen={setDetail}
                  onCreateAt={canWrite ? (day, minutes) => openCreate({ day, minutes }) : undefined}
                />
              </div>
            )}
          </div>
        )}
      </Card>

      {detail && (
        <BookingDetailModal
          booking={detail}
          confirming={confirm.loading}
          onClose={() => setDetail(null)}
          onConfirm={() => confirm.run(detail)}
          onEdit={() => {
            setForm({ booking: detail });
            setDetail(null);
          }}
          onCheckIn={() => {
            setCheckIn(detail);
            setDetail(null);
          }}
          onCloseBooking={(s) => {
            setClosing({ booking: detail, status: s });
            setDetail(null);
          }}
        />
      )}
      {form && (
        <BookingFormModal
          booking={form.booking}
          initial={form.initial}
          settings={settings ?? undefined}
          onClose={() => setForm(null)}
          onSaved={(b) => {
            setForm(null);
            refresh();
            if (view === 'calendar') setParam({ week: dayKey(new Date(b.scheduledAt)) }, false);
          }}
        />
      )}
      {checkIn && (
        <CheckInModal
          booking={checkIn}
          onClose={() => setCheckIn(null)}
          onDone={(job: JobCard) => {
            setCheckIn(null);
            navigate(`/jobs/${job.id}`);
          }}
        />
      )}
      {closing && (
        <BookingStatusModal
          booking={closing.booking}
          status={closing.status}
          onClose={() => setClosing(null)}
          onDone={() => {
            setClosing(null);
            refresh();
          }}
        />
      )}
    </div>
  );
}
