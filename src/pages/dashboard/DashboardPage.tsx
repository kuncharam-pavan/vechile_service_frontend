import { useMemo, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import type { LucideIcon } from 'lucide-react';
import {
  AlertTriangle,
  ArrowRight,
  Bell,
  Boxes,
  CalendarCheck2,
  CalendarClock,
  CalendarPlus,
  Car,
  CarFront,
  CheckCircle2,
  ClipboardList,
  Clock,
  CreditCard,
  Gauge,
  HardHat,
  IndianRupee,
  Landmark,
  RefreshCw,
  ShoppingCart,
  Star,
  Timer,
  TrendingUp,
  UserPlus,
  Users,
  Wallet,
  Wrench,
} from 'lucide-react';
import { useAuth } from '../../auth/AuthContext';
import { useQuery } from '../../lib/hooks';
import { money, moneyCompact, num, relative, statusTone, time, titleCase, date as fmtDate } from '../../lib/format';
import type { Booking, DashboardData, Permission } from '../../lib/types';
import { AreaChart, BarChart, DonutChart, HBarList } from '../../components/charts';
import { PHOTOS, Photo } from '../../components/media/photos';
import { useWorkshop } from '../../components/layout/workshop';
import {
  Avatar,
  Badge,
  Button,
  Card,
  ErrorState,
  Input,
  Skeleton,
  StatCard,
  StatusBadge,
  Timeline,
  cx,
  type TimelineItem,
} from '../../components/ui';
import {
  PERIOD_PRESETS,
  dayLabel,
  firstName,
  formatHours,
  greeting,
  groupStatuses,
  isOverdue,
  monthLabel,
  periodQuery,
  spansYears,
  type PeriodPreset,
} from './dashboardUtils';

interface QuickAction {
  label: string;
  to: string;
  icon: LucideIcon;
  perms: Permission[];
}

const QUICK_ACTIONS: QuickAction[] = [
  { label: 'Book a service', to: '/bookings?new=1', icon: CalendarPlus, perms: ['bookings.write'] },
  { label: 'Walk-in job card', to: '/jobs?new=1', icon: ClipboardList, perms: ['jobs.write'] },
  { label: 'Register vehicle', to: '/vehicles/register', icon: CarFront, perms: ['vehicles.write', 'customers.write'] },
  { label: 'Add customer', to: '/customers?new=1', icon: UserPlus, perms: ['customers.write'] },
  { label: 'Record payment', to: '/invoices', icon: CreditCard, perms: ['payments.write'] },
  { label: 'Raise purchase order', to: '/purchases?new=1', icon: ShoppingCart, perms: ['purchases.write'] },
];

const ACTIVITY_TONE: Record<string, TimelineItem['tone']> = {
  create: 'green',
  signup: 'violet',
  update: 'blue',
  status: 'violet',
  delete: 'red',
  cancel: 'red',
  payment: 'green',
  refund: 'amber',
};

export default function DashboardPage() {
  const { user, can } = useAuth();
  const { name: workshopName } = useWorkshop();
  const [preset, setPreset] = useState<PeriodPreset>('14');
  const [custom, setCustom] = useState({ from: '', to: '' });
  const period = useMemo(() => periodQuery(preset, custom), [preset, custom]);
  const { data, loading, error, reload } = useQuery<DashboardData>(period.query ? '/dashboard' : null, period.query ?? undefined);

  const finance = can('billing.read');
  const now = new Date();

  return (
    <div className="space-y-6 p-4 animate-fade-in sm:p-6 lg:p-8">
      <Hero
        name={firstName(user?.name)}
        workshopName={workshopName}
        summary={
          data
            ? [
                `${num(data.stats.todaysBookings)} booking${data.stats.todaysBookings === 1 ? '' : 's'} today`,
                `${num(data.stats.vehiclesUnderService ?? data.stats.activeJobs)} vehicle${(data.stats.vehiclesUnderService ?? data.stats.activeJobs) === 1 ? '' : 's'} in the workshop`,
                data.stats.pendingApprovals > 0 ? `${num(data.stats.pendingApprovals)} awaiting customer approval` : null,
              ]
                .filter(Boolean)
                .join(' · ')
            : null
        }
        actions={QUICK_ACTIONS.filter((a) => can(...a.perms))}
      />

      <PeriodFilter
        preset={preset}
        onPreset={setPreset}
        custom={custom}
        onCustom={setCustom}
        error={period.error}
        refreshing={loading && Boolean(data)}
        onRefresh={reload}
      />

      {!data && loading ? (
        <DashboardSkeleton />
      ) : error && !data ? (
        <Card>
          <ErrorState error={error} onRetry={reload} />
        </Card>
      ) : data ? (
        <div className={cx('space-y-6 transition-opacity', loading && 'opacity-60')} aria-busy={loading}>
          <KpiGrid data={data} finance={finance} can={can} />

          <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
            {finance ? (
              <Card
                className="xl:col-span-2"
                title="Revenue"
                subtitle="Net collections (payments received minus refunds) per day"
                actions={
                  data.period && (
                    <div className="text-right">
                      <p className="text-lg font-semibold text-slate-900">{money(data.period.revenue)}</p>
                      <p className="text-xs text-slate-500">in this period</p>
                    </div>
                  )
                }
              >
                <AreaChart
                  data={data.revenueTrend.map((r) => ({ label: dayLabel(r.date), value: r.amount }))}
                  format={money}
                  axisFormat={moneyCompact}
                  label="Daily net revenue"
                  height={260}
                  emptyText="No payments recorded in this period"
                />
              </Card>
            ) : (
              <Card className="xl:col-span-2" title="Bookings" subtitle="Scheduled bookings per day (cancelled excluded)">
                <BarChart
                  data={(data.bookingTrend ?? []).map((b) => ({ label: dayLabel(b.date), value: b.count }))}
                  label="Bookings per day"
                  height={260}
                  emptyText="No bookings scheduled in this period"
                />
              </Card>
            )}
            <Card
              title="Vehicles in the workshop"
              subtitle="Open job cards by stage"
              actions={
                can('jobs.read') && (
                  <Link to="/jobs/board" className="text-sm font-medium text-brand-600 hover:text-brand-700">
                    Board
                  </Link>
                )
              }
            >
              <DonutChart
                data={groupStatuses(data.statusBreakdown)}
                centerLabel="open job cards"
                label="Open job cards by stage"
                size={168}
                emptyText="No open job cards right now"
              />
            </Card>
          </div>

          <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
            {finance && (
              <Card title="Monthly revenue" subtitle="Net collections, last six months">
                <BarChart
                  data={data.monthlyRevenue.map((m) => ({
                    label: monthLabel(m.month, spansYears(data.monthlyRevenue.map((x) => x.month))),
                    value: m.amount,
                  }))}
                  format={money}
                  axisFormat={moneyCompact}
                  label="Monthly net revenue"
                  height={240}
                  emptyText="No payments in the last six months"
                />
              </Card>
            )}
            {finance && (
              <Card title="Booking trend" subtitle="Scheduled bookings per day (cancelled excluded)">
                <BarChart
                  data={(data.bookingTrend ?? []).map((b) => ({ label: dayLabel(b.date), value: b.count }))}
                  label="Bookings per day"
                  height={240}
                  emptyText="No bookings scheduled in this period"
                />
              </Card>
            )}
          </div>

          <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
            <OpenJobs data={data} canOpen={can('jobs.read')} now={now} />
            <Card
              title="Technician workload"
              subtitle={`${num(data.stats.mechanicsAvailable)} of ${num(data.stats.mechanicsTotal)} available`}
              actions={
                can('jobs.assign') && (
                  <Link to="/jobs/assignments" className="text-sm font-medium text-brand-600 hover:text-brand-700">
                    Assign
                  </Link>
                )
              }
            >
              {data.mechanics.length === 0 ? (
                <EmptyLine icon={HardHat} text="No active technicians on record." />
              ) : (
                <HBarList
                  data={[...data.mechanics]
                    .sort((a, b) => b.activeJobs - a.activeJobs || a.name.localeCompare(b.name))
                    .map((m) => ({
                      label: m.name,
                      value: m.activeJobs,
                      sub: `${m.specialization || 'General'} · ${m.isAvailable ? 'Available' : 'Unavailable'}`,
                    }))}
                  format={(n) => `${num(n)} active`}
                  emptyText="Every technician is free: no active jobs assigned."
                />
              )}
            </Card>
          </div>

          {can('bookings.read') && (
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
              <BookingList
                title="Today's appointments"
                subtitle={fmtDate(now)}
                bookings={data.todaysBookings}
                empty="No bookings scheduled for today."
                showDate={false}
              />
              <BookingList
                title="Upcoming appointments"
                subtitle="Next 7 days · pending and confirmed"
                bookings={data.upcomingBookings ?? []}
                empty="Nothing booked for the coming week."
                showDate
              />
            </div>
          )}

          <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
            <Performance data={data} finance={finance} />
            {can('inventory.read') && <LowStock data={data} />}
            {can('customers.read') && <RecentCustomers data={data} />}
          </div>

          <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
            <Card
              className={can('notifications.read') ? 'xl:col-span-2' : 'xl:col-span-3'}
              title="Recent activity"
              subtitle="Latest changes across the workshop"
              actions={
                can('users.manage') && (
                  <Link to="/activity" className="text-sm font-medium text-brand-600 hover:text-brand-700">
                    Activity log
                  </Link>
                )
              }
            >
              {data.recentActivity.length === 0 ? (
                <EmptyLine icon={Clock} text="No activity recorded yet." />
              ) : (
                <Timeline
                  items={data.recentActivity.map((a) => ({
                    id: a.id,
                    title: a.summary,
                    description: `${a.user?.name ?? 'System'} · ${titleCase(a.entity)}`,
                    time: <span title={new Date(a.createdAt).toLocaleString('en-IN')}>{relative(a.createdAt)}</span>,
                    tone: ACTIVITY_TONE[a.action.toLowerCase().split(/[_-]/)[0]] ?? 'gray',
                  }))}
                />
              )}
            </Card>
            {can('notifications.read') && <Notifications data={data} />}
          </div>
        </div>
      ) : null}
    </div>
  );
}

/* ───────────────────────── hero */

function Hero({
  name,
  workshopName,
  summary,
  actions,
}: {
  name: string;
  workshopName: string;
  summary: string | null;
  actions: QuickAction[];
}) {
  const now = new Date();
  return (
    <section className="relative overflow-hidden rounded-2xl bg-ink-950 shadow-sm">
      <Photo
        src={PHOTOS.dashboard}
        alt=""
        fallback="garage"
        className="absolute inset-0 h-full w-full object-cover opacity-60"
      />
      <div className="absolute inset-0 bg-gradient-to-r from-ink-950 via-ink-950/85 to-ink-950/30" aria-hidden />
      <div className="relative flex flex-col gap-6 p-6 sm:p-8 lg:flex-row lg:items-end lg:justify-between">
        <div className="max-w-xl">
          <p className="text-xs font-semibold uppercase tracking-[0.14em] text-brand-300">
            {now.toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}
          </p>
          <h1 className="mt-2 text-2xl font-semibold tracking-tight text-white sm:text-3xl">
            {greeting(now.getHours())}
            {name ? `, ${name}` : ''}
          </h1>
          <p className="mt-2 text-sm text-slate-300">{summary ?? `Here is what is happening at ${workshopName}.`}</p>
        </div>
        {actions.length > 0 && (
          <nav aria-label="Quick actions" className="flex flex-wrap gap-2 lg:max-w-[52%] lg:justify-end">
            {actions.map(({ label, to, icon: Icon }) => (
              <Link
                key={label}
                to={to}
                className="inline-flex h-9 items-center gap-2 rounded-xl bg-white/10 px-3.5 text-sm font-medium text-white ring-1 ring-white/15 backdrop-blur transition hover:bg-white/20 first:bg-brand-500 first:ring-brand-400 first:hover:bg-brand-600"
              >
                <Icon size={16} aria-hidden />
                {label}
              </Link>
            ))}
          </nav>
        )}
      </div>
    </section>
  );
}

/* ───────────────────────── filters */

function PeriodFilter({
  preset,
  onPreset,
  custom,
  onCustom,
  error,
  refreshing,
  onRefresh,
}: {
  preset: PeriodPreset;
  onPreset(p: PeriodPreset): void;
  custom: { from: string; to: string };
  onCustom(c: { from: string; to: string }): void;
  error: string | null;
  refreshing: boolean;
  onRefresh(): void;
}) {
  return (
    <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center">
      <span className="text-sm font-medium text-slate-600">Analytics period</span>
      <div role="radiogroup" aria-label="Analytics period" className="inline-flex w-fit rounded-xl border border-slate-200 bg-white p-1 shadow-sm">
        {PERIOD_PRESETS.map((p) => (
          <button
            key={p.id}
            type="button"
            role="radio"
            aria-checked={preset === p.id}
            onClick={() => onPreset(p.id)}
            className={cx(
              'rounded-lg px-3 py-1.5 text-sm font-medium transition-colors',
              preset === p.id ? 'bg-slate-900 text-white shadow-sm' : 'text-slate-600 hover:bg-slate-100',
            )}
          >
            {p.label}
          </button>
        ))}
      </div>
      {preset === 'custom' && (
        <div className="flex flex-wrap items-center gap-2">
          <Input
            type="date"
            aria-label="From"
            value={custom.from}
            max={custom.to || undefined}
            onChange={(e) => onCustom({ ...custom, from: e.target.value })}
            className="w-40"
          />
          <span className="text-sm text-slate-400">to</span>
          <Input
            type="date"
            aria-label="To"
            value={custom.to}
            min={custom.from || undefined}
            onChange={(e) => onCustom({ ...custom, to: e.target.value })}
            className="w-40"
          />
        </div>
      )}
      {error && preset === 'custom' && (
        <p className="text-sm text-amber-700" role="status">
          {error}
        </p>
      )}
      <Button variant="ghost" size="sm" icon={RefreshCw} onClick={onRefresh} loading={refreshing} className="sm:ml-auto">
        Refresh
      </Button>
    </div>
  );
}

/* ───────────────────────── KPIs */

function KpiGrid({ data, finance, can }: { data: DashboardData; finance: boolean; can(...p: Permission[]): boolean }) {
  const s = data.stats;
  const link = (perm: Permission, to: string) => (can(perm) ? to : undefined);
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-6">
        <StatCard label="Customers" value={num(s.customers)} icon={Users} tone="blue" to={link('customers.read', '/customers')} />
        <StatCard label="Vehicles" value={num(s.vehicles)} icon={Car} tone="violet" to={link('vehicles.read', '/vehicles')} />
        <StatCard
          label="Bookings today"
          value={num(s.todaysBookings)}
          icon={CalendarClock}
          tone="cyan"
          hint={s.totalBookings !== undefined ? `${num(s.totalBookings)} bookings in total` : undefined}
          to={link('bookings.read', '/bookings')}
        />
        <StatCard
          label="Pending services"
          value={num(s.pendingServices ?? 0)}
          icon={Timer}
          tone="amber"
          hint={`${num(s.pendingApprovals)} awaiting approval`}
          to={link('jobs.read', '/jobs')}
        />
        <StatCard
          label="Under service"
          value={num(s.vehiclesUnderService ?? s.activeJobs)}
          icon={Wrench}
          tone="orange"
          hint={`${num(s.activeJobs)} being worked on`}
          to={link('jobs.read', '/jobs/board')}
        />
        <StatCard
          label="Completed services"
          value={num(s.completedServices ?? s.completedThisMonth)}
          icon={CheckCircle2}
          tone="green"
          hint={`${num(s.completedThisMonth)} this month`}
        />
      </div>
      {finance && (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <StatCard label="Revenue today" value={money(s.revenueToday)} icon={IndianRupee} tone="green" to="/payments" />
          <StatCard label="Revenue this month" value={money(s.revenueThisMonth)} icon={TrendingUp} tone="blue" to="/payments" />
          <StatCard label="Total revenue" value={money(s.totalRevenue ?? 0)} icon={Landmark} tone="violet" hint="All-time net collections" />
          <StatCard
            label="Pending payments"
            value={money(s.pendingPayments)}
            icon={Wallet}
            tone={s.pendingPayments > 0 ? 'amber' : 'gray'}
            hint={s.openInvoices !== undefined ? `${num(s.openInvoices)} open invoice${s.openInvoices === 1 ? '' : 's'}` : undefined}
            to="/invoices"
          />
        </div>
      )}
    </div>
  );
}

/* ───────────────────────── lists */

function EmptyLine({ icon: Icon, text }: { icon: LucideIcon; text: string }) {
  return (
    <div className="flex flex-col items-center justify-center gap-2 rounded-xl bg-slate-50/70 px-4 py-8 text-center text-sm text-slate-500">
      <Icon size={22} className="text-slate-300" aria-hidden />
      {text}
    </div>
  );
}

function CardLink({ to, children }: { to: string; children: ReactNode }) {
  return (
    <Link to={to} className="inline-flex items-center gap-1 text-sm font-medium text-brand-600 hover:text-brand-700">
      {children} <ArrowRight size={14} aria-hidden />
    </Link>
  );
}

function OpenJobs({ data, canOpen, now }: { data: DashboardData; canOpen: boolean; now: Date }) {
  const jobs = data.openJobs ?? [];
  return (
    <Card
      className="xl:col-span-2"
      title="Unfinished job cards"
      subtitle="Work not yet completed · earliest promised delivery first"
      padded={false}
      actions={canOpen && <CardLink to="/jobs">All job cards</CardLink>}
    >
      {jobs.length === 0 ? (
        <div className="p-5">
          <EmptyLine icon={ClipboardList} text="No unfinished jobs. New check-ins will appear here." />
        </div>
      ) : (
        <ul className="divide-y divide-slate-100">
          {jobs.map((j) => {
            const overdue = isOverdue(j.promisedAt, now);
            const body = (
              <div className="flex flex-col gap-2 px-5 py-3.5 sm:flex-row sm:items-center sm:gap-4">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-semibold text-slate-900">{j.orderNumber}</span>
                    <StatusBadge status={j.status} />
                    {(j.priority === 'HIGH' || j.priority === 'URGENT') && <Badge tone={statusTone(j.priority)}>{titleCase(j.priority)}</Badge>}
                  </div>
                  <p className="mt-1 truncate text-sm text-slate-600">
                    {j.vehicle && (
                      <span className="font-medium text-slate-800">
                        {j.vehicle.registrationNumber} · {j.vehicle.brand} {j.vehicle.model}
                      </span>
                    )}
                    {j.vehicle && ' — '}
                    {j.complaint}
                  </p>
                </div>
                <div className="flex shrink-0 items-center gap-4 text-xs sm:flex-col sm:items-end sm:gap-1">
                  <span className={cx('inline-flex items-center gap-1', overdue ? 'font-semibold text-rose-600' : 'text-slate-500')}>
                    {overdue ? <AlertTriangle size={13} aria-hidden /> : <Clock size={13} aria-hidden />}
                    {j.promisedAt ? `${overdue ? 'Overdue · ' : 'Due '}${relative(j.promisedAt, now)}` : 'No promise time'}
                  </span>
                  <span className={cx('inline-flex items-center gap-1', j.mechanic ? 'text-slate-600' : 'text-amber-700')}>
                    <HardHat size={13} aria-hidden />
                    {j.mechanic?.name ?? 'Unassigned'}
                  </span>
                </div>
              </div>
            );
            return (
              <li key={j.id}>
                {canOpen ? (
                  <Link to={`/jobs/${j.id}`} className="block transition-colors hover:bg-slate-50 focus-visible:bg-slate-50">
                    {body}
                  </Link>
                ) : (
                  body
                )}
              </li>
            );
          })}
        </ul>
      )}
    </Card>
  );
}

function BookingList({
  title,
  subtitle,
  bookings,
  empty,
  showDate,
}: {
  title: string;
  subtitle: string;
  bookings: Booking[];
  empty: string;
  showDate: boolean;
}) {
  return (
    <Card title={title} subtitle={subtitle} padded={false} actions={<CardLink to="/bookings">Bookings</CardLink>}>
      {bookings.length === 0 ? (
        <div className="p-5">
          <EmptyLine icon={CalendarCheck2} text={empty} />
        </div>
      ) : (
        <ul className="divide-y divide-slate-100">
          {bookings.map((b) => (
            <li key={b.id} className="flex items-center gap-4 px-5 py-3">
              <div className="w-16 shrink-0 text-center">
                <p className="text-sm font-semibold tabular-nums text-slate-900">{time(b.scheduledAt)}</p>
                {showDate && (
                  <p className="text-[11px] text-slate-500">
                    {new Date(b.scheduledAt).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}
                  </p>
                )}
              </div>
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium text-slate-900">{b.customer?.name ?? 'Customer'}</p>
                <p className="truncate text-xs text-slate-500">
                  {[b.vehicle?.registrationNumber, b.vehicle ? `${b.vehicle.brand} ${b.vehicle.model}` : null, b.servicePackage?.name ?? b.complaint]
                    .filter(Boolean)
                    .join(' · ')}
                </p>
              </div>
              <StatusBadge status={b.status} />
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

function Metric({ icon: Icon, label, value, hint }: { icon: LucideIcon; label: string; value: ReactNode; hint?: ReactNode }) {
  return (
    <div className="rounded-xl border border-slate-100 bg-slate-50/60 p-4">
      <p className="flex items-center gap-1.5 text-xs font-medium text-slate-500">
        <Icon size={14} className="text-slate-400" aria-hidden /> {label}
      </p>
      <p className="mt-1.5 text-xl font-semibold tracking-tight text-slate-900">{value}</p>
      {hint && <p className="mt-0.5 text-xs text-slate-500">{hint}</p>}
    </div>
  );
}

function Performance({ data, finance }: { data: DashboardData; finance: boolean }) {
  const p = data.period;
  return (
    <Card title="Service performance" subtitle="For the selected period">
      {!p ? (
        <EmptyLine icon={Gauge} text="Performance figures are not available." />
      ) : (
        <div className="grid grid-cols-2 gap-3">
          <Metric icon={Timer} label="Avg. turnaround" value={formatHours(p.avgTurnaroundHours)} hint="Check-in to completion" />
          <Metric
            icon={CheckCircle2}
            label="On-time delivery"
            value={p.onTimeRate === null ? '—' : `${Math.round(p.onTimeRate)}%`}
            hint={p.onTimeRate === null ? 'No promised jobs completed' : 'Finished by the promised time'}
          />
          <Metric
            icon={Star}
            label="Customer rating"
            value={p.avgRating === null ? '—' : `${p.avgRating.toFixed(1)} / 5`}
            hint={`${num(p.feedbackCount)} review${p.feedbackCount === 1 ? '' : 's'}`}
          />
          <Metric icon={ClipboardList} label="Jobs opened / done" value={`${num(p.jobsCreated)} / ${num(p.jobsCompleted)}`} />
          <Metric icon={UserPlus} label="New customers" value={num(p.newCustomers)} hint={`${num(p.bookings)} bookings`} />
          {finance && <Metric icon={IndianRupee} label="Net revenue" value={moneyCompact(p.revenue)} hint={money(p.revenue)} />}
        </div>
      )}
    </Card>
  );
}

function LowStock({ data }: { data: DashboardData }) {
  return (
    <Card
      title="Low-stock alerts"
      subtitle={`${num(data.stats.lowStockCount)} part${data.stats.lowStockCount === 1 ? '' : 's'} at or below reorder level`}
      padded={false}
      actions={<CardLink to="/inventory/parts">Inventory</CardLink>}
    >
      {data.lowStock.length === 0 ? (
        <div className="p-5">
          <EmptyLine icon={Boxes} text="Stock levels are healthy." />
        </div>
      ) : (
        <ul className="divide-y divide-slate-100">
          {data.lowStock.map((p) => {
            const pct = p.minimumStock > 0 ? Math.min(100, (p.availableStock / p.minimumStock) * 100) : 0;
            return (
              <li key={p.id} className="px-5 py-3">
                <div className="flex items-baseline justify-between gap-3">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-slate-900">{p.partName}</p>
                    <p className="font-mono text-xs text-slate-500">{p.partCode}</p>
                  </div>
                  <p className={cx('shrink-0 text-sm font-semibold tabular-nums', p.availableStock === 0 ? 'text-rose-600' : 'text-amber-700')}>
                    {num(p.availableStock)}
                    <span className="font-normal text-slate-400"> / {num(p.minimumStock)}</span>
                  </p>
                </div>
                <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-slate-100" aria-hidden>
                  <div className={cx('h-full rounded-full', p.availableStock === 0 ? 'bg-rose-500' : 'bg-amber-500')} style={{ width: `${Math.max(pct, p.availableStock > 0 ? 4 : 0)}%` }} />
                </div>
                <p className="sr-only">
                  {p.availableStock === 0 ? 'Out of stock' : 'Low stock'}: {p.availableStock} available, reorder level {p.minimumStock}
                </p>
              </li>
            );
          })}
        </ul>
      )}
    </Card>
  );
}

function RecentCustomers({ data }: { data: DashboardData }) {
  const customers = data.recentCustomers ?? [];
  return (
    <Card title="Recent customers" subtitle="Newest registrations" padded={false} actions={<CardLink to="/customers">Customers</CardLink>}>
      {customers.length === 0 ? (
        <div className="p-5">
          <EmptyLine icon={Users} text="No customers registered yet." />
        </div>
      ) : (
        <ul className="divide-y divide-slate-100">
          {customers.map((c) => (
            <li key={c.id}>
              <Link to={`/customers/${c.id}`} className="flex items-center gap-3 px-5 py-3 transition-colors hover:bg-slate-50">
                <Avatar name={c.name} size="sm" />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium text-slate-900">{c.name}</p>
                  <p className="truncate text-xs text-slate-500">{[c.phone, c.city].filter(Boolean).join(' · ')}</p>
                </div>
                <div className="shrink-0 text-right text-xs text-slate-500">
                  <p className="font-medium text-slate-700">
                    {num(c._count?.vehicles ?? 0)} vehicle{(c._count?.vehicles ?? 0) === 1 ? '' : 's'}
                  </p>
                  <p>{relative(c.createdAt)}</p>
                </div>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

function Notifications({ data }: { data: DashboardData }) {
  const items = data.notifications ?? [];
  return (
    <Card title="Notifications" subtitle="Latest customer messages" padded={false} actions={<CardLink to="/notifications">All</CardLink>}>
      {items.length === 0 ? (
        <div className="p-5">
          <EmptyLine icon={Bell} text="No customer notifications sent yet." />
        </div>
      ) : (
        <ul className="divide-y divide-slate-100">
          {items.map((n) => (
            <li key={n.id} className="px-5 py-3">
              <div className="flex items-center justify-between gap-2">
                <p className="truncate text-sm font-medium text-slate-900">{n.subject || titleCase(n.type)}</p>
                <StatusBadge status={n.status} />
              </div>
              <p className="mt-0.5 line-clamp-2 text-xs text-slate-500">{n.message}</p>
              <p className="mt-1 text-[11px] text-slate-400">
                {[n.customer?.name, n.channel === 'IN_APP' ? 'In-app' : titleCase(n.channel), relative(n.createdAt)].filter(Boolean).join(' · ')}
              </p>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

function DashboardSkeleton() {
  return (
    <div className="space-y-6" aria-busy="true" aria-label="Loading dashboard">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-6">
        {Array.from({ length: 6 }).map((_, i) => (
          <Skeleton key={i} className="h-[104px] rounded-2xl" />
        ))}
      </div>
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
        <Skeleton className="h-80 rounded-2xl xl:col-span-2" />
        <Skeleton className="h-80 rounded-2xl" />
      </div>
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
        <Skeleton className="h-72 rounded-2xl xl:col-span-2" />
        <Skeleton className="h-72 rounded-2xl" />
      </div>
    </div>
  );
}
