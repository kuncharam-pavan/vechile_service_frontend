import { useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import {
  Ban,
  BarChart3,
  Car,
  CircleCheck,
  ClipboardList,
  FileText,
  Hourglass,
  IndianRupee,
  Printer,
  Receipt,
  RotateCcw,
  Timer,
  TrendingUp,
  Wallet,
} from 'lucide-react';
import { AreaChart, BarChart, HBarList } from '../../components/charts';
import { Badge, Button, Card, ErrorState, Input, PageHeader, Skeleton, StatCard, cx } from '../../components/ui';
import { useAuth } from '../../auth/AuthContext';
import { useQuery } from '../../lib/hooks';
import { date, money, moneyCompact, num } from '../../lib/format';
import { Stars } from '../engagement/components/Stars';
import { ReportSection, SimpleTable } from './components/ReportSection';
import { reportCsv, reportCsvFilename, type ReportSectionId } from './reportCsv';
import {
  downloadCsv,
  formatHours,
  movementLabel,
  paymentMethodLabel,
  PRESETS,
  presetRange,
  sentence,
  shortDay,
  shortMonth,
  signed,
  validateRange,
  vehicleTypeLabel,
  type DateRange,
  type PresetId,
} from './reportUtils';
import type { ReportData } from './types';

const plural = (n: number, word: string) => `${num(n)} ${word}${n === 1 ? '' : 's'}`;

export default function ReportsPage() {
  const { can } = useAuth();
  const [preset, setPreset] = useState<PresetId>('30d');
  const [range, setRange] = useState<DateRange>(() => presetRange('30d'));
  const [trend, setTrend] = useState<'day' | 'month'>('day');

  // The server reads YYYY-MM-DD as calendar days in its own time zone, matching its day/month buckets.
  const { data, loading, error, reload } = useQuery<ReportData>('/reports/summary', { from: range.from, to: range.to });

  const exportSection = (id: ReportSectionId) => {
    if (data) downloadCsv(reportCsvFilename(id, range), reportCsv(id, data));
  };
  const monthly = trend === 'month' && (data?.revenueByMonth.length ?? 0) > 1;
  const exportProps = (id: ReportSectionId) => ({ onExport: () => exportSection(id), exportDisabled: loading || !data });

  return (
    <div className="animate-fade-in space-y-6 p-4 sm:p-6 lg:p-8">
      <PageHeader
        title="Reports & analytics"
        subtitle="Revenue, workshop throughput, customers and stock for the period you choose."
        icon={BarChart3}
        actions={
          <Button variant="outline" icon={Printer} onClick={() => window.print()} disabled={!data} className="print:hidden">
            Print
          </Button>
        }
      />

      <RangeBar
        preset={preset}
        range={range}
        onChange={(p, r) => {
          setPreset(p);
          setRange(r);
        }}
      />

      {error && !data ? (
        <Card>
          <ErrorState error={error} onRetry={reload} />
        </Card>
      ) : !data ? (
        <ReportSkeleton />
      ) : (
        <div className={cx('space-y-6 transition-opacity', loading && 'pointer-events-none opacity-60')} aria-busy={loading}>
          {error && (
            <p className="rounded-xl bg-rose-50 p-3 text-sm text-rose-700 ring-1 ring-rose-200 print:hidden" role="alert">
              Could not refresh the report: {error.message}. Showing the previous results.
            </p>
          )}

          <ReportSection
            title="Revenue"
            subtitle="Collected and refunded are money received and returned in the period; invoiced, outstanding and average ticket cover invoices issued in it."
            {...exportProps('revenue')}
          >
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
              <StatCard label="Net revenue" value={money(data.revenue.net)} icon={IndianRupee} tone="orange" hint="Collected − refunded" />
              <StatCard label="Collected" value={money(data.revenue.collected)} icon={Wallet} tone="green" />
              <StatCard label="Refunded" value={money(data.revenue.refunded)} icon={RotateCcw} tone={data.revenue.refunded > 0 ? 'red' : 'gray'} />
              <StatCard label="Invoiced" value={money(data.revenue.invoiced)} icon={Receipt} tone="blue" />
              <StatCard
                label="Outstanding"
                value={money(data.revenue.outstanding)}
                icon={Hourglass}
                tone={data.revenue.outstanding > 0 ? 'amber' : 'gray'}
                hint="Unpaid on invoices issued in the period"
              />
              <StatCard label="Invoices issued" value={num(data.revenue.invoiceCount)} icon={FileText} tone="violet" />
              <StatCard label="Average ticket" value={money(data.revenue.avgTicket)} icon={TrendingUp} tone="cyan" hint="Invoiced ÷ invoices issued" />
            </div>
          </ReportSection>

          <ReportSection
            title="Revenue trend"
            subtitle={monthly ? 'Net takings per month (payments − refunds)' : 'Net takings per day (payments − refunds)'}
            {...exportProps(monthly ? 'revenue-by-month' : 'revenue-by-day')}
            actions={
              data.revenueByMonth.length > 1 && (
                <div className="inline-flex rounded-lg bg-slate-100 p-0.5" role="group" aria-label="Revenue grouping">
                  {(
                    [
                      ['day', 'Daily'],
                      ['month', 'Monthly'],
                    ] as const
                  ).map(([id, label]) => (
                    <button
                      key={id}
                      type="button"
                      aria-pressed={(id === 'month') === monthly}
                      onClick={() => setTrend(id)}
                      className={cx(
                        'rounded-md px-2.5 py-1 text-xs font-medium transition',
                        (id === 'month') === monthly ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500 hover:text-slate-800',
                      )}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              )
            }
            table={
              <SimpleTable
                rows={monthly ? data.revenueByMonth.map((r) => ({ key: r.month, label: shortMonth(r.month), amount: r.amount })) : data.revenueByDay.map((r) => ({ key: r.date, label: date(r.date), amount: r.amount }))}
                rowKey={(r) => r.key}
                columns={[
                  { key: 'label', header: monthly ? 'Month' : 'Day', render: (r) => r.label },
                  { key: 'amount', header: 'Net revenue', align: 'right', render: (r) => money(r.amount) },
                ]}
              />
            }
          >
            {monthly ? (
              <BarChart
                data={data.revenueByMonth.map((r) => ({ label: shortMonth(r.month), value: r.amount }))}
                format={money}
                axisFormat={moneyCompact}
                label="Net revenue per month"
                emptyText="No payments or refunds in this period"
              />
            ) : (
              <AreaChart
                data={data.revenueByDay.map((r) => ({ label: shortDay(r.date), value: r.amount }))}
                format={money}
                axisFormat={moneyCompact}
                label="Net revenue per day"
                emptyText="No payments or refunds in this period"
              />
            )}
          </ReportSection>

          <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
            <ReportSection title="Payments by method" subtitle="Money received in the period" {...exportProps('payment-methods')}>
              <HBarList
                data={data.paymentsByMethod.map((p) => ({ label: paymentMethodLabel(p.method), value: p.amount, sub: plural(p.count, 'payment') }))}
                format={money}
                emptyText="No payments received in this period"
              />
            </ReportSection>

            <ReportSection title="Job cards" subtitle="Opened in the period, by current status" {...exportProps('jobs')}>
              <div className="mb-5 grid grid-cols-2 gap-3 sm:grid-cols-3">
                <MiniStat icon={ClipboardList} label="Created" value={num(data.jobs.created)} />
                <MiniStat icon={CircleCheck} label="Completed" value={num(data.jobs.completed)} />
                <MiniStat icon={Car} label="Delivered" value={num(data.jobs.delivered)} />
                <MiniStat icon={Ban} label="Cancelled" value={num(data.jobs.cancelled)} />
                <MiniStat icon={Timer} label="Avg. turnaround" value={formatHours(data.jobs.avgTurnaroundHours)} hint="Check-in to completion" />
              </div>
              <HBarList
                data={data.jobsByStatus.filter((s) => s.count > 0).map((s) => ({ label: sentence(s.status), value: s.count }))}
                emptyText="No job cards opened in this period"
              />
            </ReportSection>
          </div>

          <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
            <ReportSection title="Top services" subtitle="Labour, packages and other lines on invoices issued in the period" {...exportProps('top-services')}>
              <HBarList
                data={data.topServices.map((s) => ({ label: s.description, value: s.amount, sub: `Billed ${plural(s.count, 'time')}` }))}
                format={money}
                emptyText="No services invoiced in this period"
              />
            </ReportSection>

            <ReportSection title="Top parts" subtitle="Fitted on jobs completed in the period" {...exportProps('top-parts')}>
              <SimpleTable
                rows={data.topParts}
                rowKey={(p) => p.partId}
                empty="No parts fitted on jobs completed in this period"
                columns={[
                  {
                    key: 'part',
                    header: 'Part',
                    render: (p) => (
                      <div>
                        <p className="font-medium text-slate-900">{p.partName}</p>
                        <p className="font-mono text-xs text-slate-500">{p.partCode}</p>
                      </div>
                    ),
                  },
                  { key: 'qty', header: 'Qty', align: 'right', render: (p) => num(p.quantity) },
                  { key: 'amount', header: 'Amount', align: 'right', render: (p) => <span className="font-medium text-slate-900">{money(p.amount)}</span> },
                ]}
              />
            </ReportSection>
          </div>

          <ReportSection title="Technician performance" subtitle="Jobs completed and labour billed in the period; ratings from feedback received in it" {...exportProps('technicians')}>
            <SimpleTable
              rows={data.mechanicPerformance}
              rowKey={(m) => m.mechanicId}
              empty="No technicians on record"
              columns={[
                {
                  key: 'name',
                  header: 'Technician',
                  render: (m) => (
                    <span className="flex items-center gap-2">
                      {can('staff.read') ? (
                        <Link to={`/mechanics/${m.mechanicId}`} className="font-medium text-slate-900 hover:text-brand-600">
                          {m.name}
                        </Link>
                      ) : (
                        <span className="font-medium text-slate-900">{m.name}</span>
                      )}
                      {!m.isActive && <Badge tone="gray">Inactive</Badge>}
                    </span>
                  ),
                },
                { key: 'jobs', header: 'Jobs completed', align: 'right', render: (m) => num(m.jobsCompleted) },
                { key: 'labour', header: 'Labour billed', align: 'right', render: (m) => money(m.labourAmount) },
                {
                  key: 'rating',
                  header: 'Rating',
                  align: 'right',
                  render: (m) =>
                    m.avgRating === null ? (
                      <span className="text-slate-400">No ratings</span>
                    ) : (
                      <span className="inline-flex items-center gap-2">
                        <Stars value={m.avgRating} size={13} />
                        <span className="text-slate-900">{m.avgRating.toFixed(1)}</span>
                        <span className="text-xs text-slate-500">({num(m.ratings)})</span>
                      </span>
                    ),
                },
              ]}
            />
          </ReportSection>

          <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
            <ReportSection
              title="Customer growth"
              subtitle="New customers registered per month"
              {...exportProps('customer-growth')}
              table={
                data.customerGrowth.length > 1 ? (
                  <SimpleTable
                    rows={data.customerGrowth}
                    rowKey={(r) => r.month}
                    columns={[
                      { key: 'month', header: 'Month', render: (r) => shortMonth(r.month) },
                      { key: 'count', header: 'New customers', align: 'right', render: (r) => num(r.count) },
                    ]}
                  />
                ) : undefined
              }
            >
              {data.customerGrowth.length > 1 ? (
                <BarChart
                  data={data.customerGrowth.map((r) => ({ label: shortMonth(r.month), value: r.count }))}
                  format={(n) => plural(n, 'new customer')}
                  label="New customers per month"
                  height={220}
                  emptyText="No new customers in this period"
                />
              ) : (
                <div className="py-6">
                  <p className="text-4xl font-semibold tracking-tight text-slate-900">
                    {num(data.customerGrowth.reduce((s, r) => s + r.count, 0))}
                  </p>
                  <p className="mt-1 text-sm text-slate-500">new customers in {data.customerGrowth[0] ? shortMonth(data.customerGrowth[0].month) : 'this period'}</p>
                </div>
              )}
            </ReportSection>

            <ReportSection title="Top customers" subtitle="By amount invoiced in the period" {...exportProps('top-customers')}>
              <SimpleTable
                rows={data.topCustomers}
                rowKey={(c) => c.customerId}
                empty="No invoices issued in this period"
                columns={[
                  {
                    key: 'name',
                    header: 'Customer',
                    render: (c) =>
                      can('customers.read') ? (
                        <Link to={`/customers/${c.customerId}`} className="font-medium text-slate-900 hover:text-brand-600">
                          {c.name}
                        </Link>
                      ) : (
                        <span className="font-medium text-slate-900">{c.name}</span>
                      ),
                  },
                  { key: 'invoices', header: 'Invoices', align: 'right', render: (c) => num(c.invoices) },
                  { key: 'amount', header: 'Invoiced', align: 'right', render: (c) => <span className="font-medium text-slate-900">{money(c.amount)}</span> },
                ]}
              />
            </ReportSection>
          </div>

          <ReportSection title="Vehicles serviced" subtitle="Job cards opened in the period, by vehicle type and brand" {...exportProps('vehicles')}>
            <div className="grid grid-cols-1 gap-8 md:grid-cols-2">
              <div>
                <h3 className="mb-3 text-xs font-semibold uppercase tracking-wide text-slate-500">By type</h3>
                <HBarList
                  data={data.vehicleTypes.map((t) => ({ label: vehicleTypeLabel(t.type), value: t.count }))}
                  emptyText="No job cards opened in this period"
                />
              </div>
              <div>
                <h3 className="mb-3 text-xs font-semibold uppercase tracking-wide text-slate-500">Top brands</h3>
                <HBarList data={data.topBrands.map((b) => ({ label: b.brand, value: b.count }))} emptyText="No job cards opened in this period" />
              </div>
            </div>
          </ReportSection>

          <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
            <ReportSection
              title="Customer feedback"
              subtitle="Reviews received in the period"
              {...exportProps('feedback')}
              actions={
                can('feedback.read') && (
                  <Link to="/feedback" className="text-xs font-medium text-brand-600 hover:text-brand-700">
                    View reviews
                  </Link>
                )
              }
            >
              {data.feedback.count > 0 ? (
                <div className="py-2">
                  <p className="text-5xl font-semibold tracking-tight text-slate-900">{data.feedback.average.toFixed(1)}</p>
                  <div className="mt-2 flex items-center gap-2">
                    <Stars value={data.feedback.average} size={18} />
                    <span className="text-sm text-slate-500">from {plural(data.feedback.count, 'review')}</span>
                  </div>
                </div>
              ) : (
                <p className="rounded-xl bg-slate-50 px-4 py-8 text-center text-sm text-slate-500">No feedback received in this period</p>
              )}
            </ReportSection>

            <ReportSection
              title="Inventory"
              subtitle="Stock on hand now; stock flow is the net quantity moved in the period"
              className="xl:col-span-2"
              {...exportProps('inventory')}
            >
              <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
                <MiniStat label="Value at cost" value={money(data.inventoryValue.atCost)} />
                <MiniStat label="Value at retail" value={money(data.inventoryValue.atRetail)} />
                <MiniStat label="Parts (SKUs)" value={num(data.inventoryValue.skus)} />
                <MiniStat
                  label="At or below minimum"
                  value={num(data.inventoryValue.lowStock)}
                  tone={data.inventoryValue.lowStock > 0 ? 'warn' : undefined}
                  to={data.inventoryValue.lowStock > 0 && can('inventory.read') ? '/inventory/parts' : undefined}
                />
              </div>
              <h3 className="mb-2 mt-6 text-xs font-semibold uppercase tracking-wide text-slate-500">Stock flow (units)</h3>
              <ul className="divide-y divide-slate-100">
                {data.stockFlow.map((f) => (
                  <li key={f.type} className="flex items-center justify-between gap-4 py-2.5 text-sm">
                    <span className="text-slate-700">{movementLabel(f.type)}</span>
                    <span
                      className={cx(
                        'font-semibold tabular-nums',
                        f.quantity > 0 ? 'text-emerald-700' : f.quantity < 0 ? 'text-rose-700' : 'text-slate-400',
                      )}
                    >
                      {signed(f.quantity)}
                    </span>
                  </li>
                ))}
                <li className="flex items-center justify-between gap-4 py-2.5 text-sm">
                  <span className="font-medium text-slate-900">Net change</span>
                  <span className="font-semibold tabular-nums text-slate-900">{signed(data.stockFlow.reduce((s, f) => s + f.quantity, 0))}</span>
                </li>
              </ul>
            </ReportSection>
          </div>
        </div>
      )}
    </div>
  );
}

function MiniStat({
  label,
  value,
  hint,
  icon: Icon,
  tone,
  to,
}: {
  label: string;
  value: string;
  hint?: string;
  icon?: typeof Wallet;
  tone?: 'warn';
  to?: string;
}) {
  const body = (
    <div className={cx('h-full rounded-xl p-3 ring-1', tone === 'warn' ? 'bg-amber-50 ring-amber-200/70' : 'bg-slate-50 ring-slate-200/70')}>
      <p className="flex items-center gap-1.5 text-xs font-medium text-slate-500">
        {Icon && <Icon size={13} aria-hidden />}
        {label}
      </p>
      <p className={cx('mt-1 truncate text-lg font-semibold', tone === 'warn' ? 'text-amber-800' : 'text-slate-900')}>{value}</p>
      {hint && <p className="text-[11px] text-slate-500">{hint}</p>}
    </div>
  );
  return to ? (
    <Link to={to} className="block rounded-xl transition hover:-translate-y-0.5">
      {body}
    </Link>
  ) : (
    body
  );
}

function RangeBar({
  preset,
  range,
  onChange,
}: {
  preset: PresetId;
  range: DateRange;
  onChange: (preset: PresetId, range: DateRange) => void;
}) {
  const [custom, setCustom] = useState<DateRange>(range);
  const [showCustom, setShowCustom] = useState(preset === 'custom');
  const [error, setError] = useState<string | undefined>();

  const pick = (id: PresetId) => {
    if (id === 'custom') {
      setCustom(range);
      setShowCustom(true);
      setError(undefined);
      return;
    }
    setShowCustom(false);
    setError(undefined);
    onChange(id, presetRange(id));
  };

  const apply = (e: FormEvent) => {
    e.preventDefault();
    const message = validateRange(custom);
    setError(message);
    if (!message) onChange('custom', custom);
  };

  const active: PresetId = showCustom ? 'custom' : preset;

  return (
    <Card className="print:border-0 print:shadow-none">
      <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap gap-1.5 print:hidden" role="group" aria-label="Report period">
          {PRESETS.map((p) => (
            <button
              key={p.id}
              type="button"
              aria-pressed={active === p.id}
              onClick={() => pick(p.id)}
              className={cx(
                'h-9 rounded-xl px-3.5 text-sm font-medium transition focus:outline-none focus-visible:ring-4 focus-visible:ring-brand-500/20',
                active === p.id ? 'bg-slate-900 text-white shadow-sm' : 'bg-slate-100 text-slate-600 hover:bg-slate-200 hover:text-slate-900',
              )}
            >
              {p.label}
            </button>
          ))}
        </div>
        <p className="text-sm text-slate-500">
          Period:{' '}
          <span className="font-medium text-slate-900">
            {date(`${range.from}T00:00:00`)} – {date(`${range.to}T00:00:00`)}
          </span>
        </p>
      </div>
      {showCustom && (
        <form onSubmit={apply} className="mt-4 flex flex-col gap-3 border-t border-slate-100 pt-4 sm:flex-row sm:items-end print:hidden" noValidate>
          <Input
            type="date"
            label="From"
            value={custom.from}
            max={custom.to || undefined}
            onChange={(e) => setCustom((c) => ({ ...c, from: e.target.value }))}
            containerClassName="sm:w-48"
          />
          <Input
            type="date"
            label="To"
            value={custom.to}
            min={custom.from || undefined}
            onChange={(e) => setCustom((c) => ({ ...c, to: e.target.value }))}
            containerClassName="sm:w-48"
          />
          <Button type="submit">Apply</Button>
          {error && (
            <p className="text-sm font-medium text-rose-600 sm:pb-2.5" role="alert">
              {error}
            </p>
          )}
        </form>
      )}
    </Card>
  );
}

function ReportSkeleton() {
  return (
    <div className="space-y-6" aria-busy aria-label="Loading report">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {Array.from({ length: 4 }).map((_, i) => (
          <Skeleton key={i} className="h-24 rounded-2xl" />
        ))}
      </div>
      <Skeleton className="h-72 rounded-2xl" />
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
        <Skeleton className="h-64 rounded-2xl" />
        <Skeleton className="h-64 rounded-2xl" />
      </div>
    </div>
  );
}
