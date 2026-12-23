import { useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ArrowDownLeft, CreditCard, IndianRupee, Loader2, Undo2, Wallet } from 'lucide-react';
import {
  Badge,
  Button,
  Card,
  DataTable,
  FilterBar,
  PageHeader,
  SearchInput,
  Select,
  Skeleton,
  StatCard,
  StatusBadge,
  Tabs,
  type Column,
} from '../../components/ui';
import { useAuth } from '../../auth/AuthContext';
import { useList, useQuery } from '../../lib/hooks';
import { dateTime, money, num } from '../../lib/format';
import { DateRangeFilter } from './components/DateRangeFilter';
import { RefundModal, type RefundTarget } from './components/RefundModal';
import type { PaymentRow, PaymentSummary, RefundRow, RefundSummary } from './types';
import {
  PAYMENT_METHOD_LABEL,
  PAYMENT_METHOD_OPTIONS,
  PAYMENT_STATUS_OPTIONS,
  paymentFiltersFromParams,
  paymentQuery,
  refundableAmount,
  refundQuery,
} from './utils';

export default function PaymentsPage() {
  const { can } = useAuth();
  const [params, setParams] = useSearchParams();
  const [page, setPage] = useState(1);
  const [refunding, setRefunding] = useState<RefundTarget | null>(null);

  const filters = paymentFiltersFromParams(params);
  const { tab, search, from, to, method, status } = filters;

  const update = (patch: Record<string, string>) => {
    const next = new URLSearchParams(params);
    for (const [k, v] of Object.entries(patch)) {
      if (v) next.set(k, v);
      else next.delete(k);
    }
    setParams(next, { replace: true });
    setPage(1);
  };

  // The list and its totals use the same filters; the server computes the totals over every match.
  const paymentFilters = paymentQuery(filters);
  const refundFilters = refundQuery(filters);

  const payments = useList<PaymentRow>(tab === 'payments' ? '/payments' : null, { ...paymentFilters, page, limit: 15 });
  const refunds = useList<RefundRow>(tab === 'refunds' ? '/payments/refunds' : null, { ...refundFilters, page, limit: 15 });
  const paymentTotals = useQuery<PaymentSummary>(tab === 'payments' ? '/payments/summary' : null, paymentFilters);
  const refundTotals = useQuery<RefundSummary>(tab === 'refunds' ? '/payments/refunds/summary' : null, refundFilters);
  const summary = paymentTotals.data;

  const canRefund = can('payments.refund');

  const paymentColumns = useMemo<Column<PaymentRow>[]>(
    () => [
      {
        key: 'payment',
        header: 'Payment',
        render: (p) => (
          <div>
            <p className="font-mono text-sm font-medium text-slate-900">{p.paymentNumber ?? '—'}</p>
            <p className="text-xs text-slate-500">{dateTime(p.paidAt ?? p.createdAt)}</p>
          </div>
        ),
      },
      {
        key: 'invoice',
        header: 'Invoice / customer',
        render: (p) => (
          <div className="min-w-0">
            {p.invoice ? (
              <Link to={`/invoices/${p.invoice.id}`} className="font-mono text-sm font-medium text-brand-700 hover:text-brand-800">
                {p.invoice.invoiceNumber}
              </Link>
            ) : (
              '—'
            )}
            <p className="text-xs text-slate-500">
              {[p.invoice?.serviceOrder?.vehicle?.customer?.name, p.invoice?.serviceOrder?.vehicle?.registrationNumber]
                .filter(Boolean)
                .join(' · ')}
            </p>
          </div>
        ),
      },
      {
        key: 'method',
        header: 'Method',
        render: (p) => (
          <div>
            <Badge tone="gray">{PAYMENT_METHOD_LABEL[p.method]}</Badge>
            {p.transactionId && <p className="mt-1 max-w-[180px] truncate font-mono text-xs text-slate-500" title={p.transactionId}>{p.transactionId}</p>}
          </div>
        ),
      },
      {
        key: 'amount',
        header: 'Amount',
        align: 'right',
        render: (p) => (
          <div className="text-right">
            <p className="font-semibold tabular-nums text-slate-900">{money(p.amount)}</p>
            {p.refundedAmount > 0 && <p className="text-xs tabular-nums text-violet-700">− {money(p.refundedAmount)} refunded</p>}
          </div>
        ),
      },
      { key: 'status', header: 'Status', render: (p) => <StatusBadge status={p.status} /> },
      {
        key: 'receivedBy',
        header: 'Received by',
        render: (p) => <span className="text-slate-600">{p.receivedBy ?? '—'}</span>,
      },
      ...(canRefund
        ? [
            {
              key: 'actions',
              header: '',
              align: 'right' as const,
              render: (p: PaymentRow) => {
                const refundable = refundableAmount(p);
                return refundable > 0 && p.invoice?.status !== 'CANCELLED' ? (
                  <Button
                    size="sm"
                    variant="outline"
                    icon={Undo2}
                    onClick={() => setRefunding({ ...p, refundable, invoiceNumber: p.invoice?.invoiceNumber })}
                  >
                    Refund
                  </Button>
                ) : null;
              },
            },
          ]
        : []),
    ],
    [canRefund],
  );

  const refundColumns = useMemo<Column<RefundRow>[]>(
    () => [
      { key: 'createdAt', header: 'Refunded', render: (r) => <span className="whitespace-nowrap text-slate-600">{dateTime(r.createdAt)}</span> },
      {
        key: 'amount',
        header: 'Amount',
        align: 'right',
        render: (r) => <span className="font-semibold tabular-nums text-violet-700">{money(r.amount)}</span>,
      },
      {
        key: 'reason',
        header: 'Reason',
        render: (r) => <span className="block max-w-xs truncate text-slate-700" title={r.reason}>{r.reason}</span>,
      },
      {
        key: 'payment',
        header: 'Original payment',
        render: (r) =>
          r.payment ? (
            <div>
              <p className="font-mono text-xs text-slate-700">{r.payment.paymentNumber ?? '—'}</p>
              <p className="text-xs text-slate-500">
                {PAYMENT_METHOD_LABEL[r.payment.method]} · {money(r.payment.amount)}
              </p>
            </div>
          ) : (
            '—'
          ),
      },
      {
        key: 'invoice',
        header: 'Invoice / customer',
        render: (r) => {
          const inv = r.payment?.invoice;
          return inv ? (
            <div>
              <Link to={`/invoices/${inv.id}`} className="font-mono text-sm font-medium text-brand-700 hover:text-brand-800">
                {inv.invoiceNumber}
              </Link>
              <p className="text-xs text-slate-500">
                {[inv.serviceOrder?.vehicle?.customer?.name, inv.serviceOrder?.vehicle?.registrationNumber].filter(Boolean).join(' · ')}
              </p>
            </div>
          ) : (
            '—'
          );
        },
      },
      { key: 'processedBy', header: 'Processed by', render: (r) => <span className="text-slate-600">{r.processedBy ?? '—'}</span> },
    ],
    [],
  );

  const filtered = Boolean(search || from || to || (tab === 'payments' && (method || status)));
  const totals = tab === 'payments' ? paymentTotals : refundTotals;
  const totalsLoading = totals.loading;
  const totalsError = totals.error;
  const value = (v: number | undefined) =>
    totalsLoading ? <Skeleton className="h-7 w-28" /> : totalsError || v === undefined ? '—' : money(v);

  return (
    <div className="animate-fade-in space-y-6 p-4 sm:p-6 lg:p-8">
      <PageHeader
        title="Payments & refunds"
        subtitle="Money received against invoices and refunds issued, with totals for the selected period."
        icon={CreditCard}
      />

      {tab === 'payments' ? (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4">
          <StatCard
            label="Collected"
            value={value(summary?.collected)}
            icon={Wallet}
            tone="green"
            hint={totalsLoading || totalsError || !summary ? 'Payments' : `${num(summary.count)} payment${summary.count === 1 ? '' : 's'}`}
          />
          <StatCard label="Refunded" value={value(summary?.refunded)} icon={Undo2} tone="violet" hint="On these payments" />
          <StatCard label="Net received" value={value(summary?.net)} icon={IndianRupee} tone="blue" hint="Collected minus refunds" />
          <Card className="h-full" padded>
            <p className="text-sm font-medium text-slate-500">By method</p>
            {totalsLoading ? (
              <div className="mt-2 space-y-2">
                <Skeleton className="h-3 w-full" />
                <Skeleton className="h-3 w-2/3" />
              </div>
            ) : totalsError || !summary ? (
              <p className="mt-2 text-sm text-slate-400">—</p>
            ) : summary.byMethod.length === 0 ? (
              <p className="mt-2 text-sm text-slate-400">No payments in this period</p>
            ) : (
              <ul className="mt-2 space-y-1 text-sm">
                {summary.byMethod.map((m) => (
                  <li key={m.method} className="flex justify-between gap-2">
                    <span className="text-slate-600">
                      {PAYMENT_METHOD_LABEL[m.method]} <span className="text-xs text-slate-400">×{m.count}</span>
                    </span>
                    <span className="font-medium tabular-nums text-slate-900">{money(m.amount)}</span>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4">
          <StatCard
            label="Refunded in period"
            value={value(refundTotals.data?.amount)}
            icon={ArrowDownLeft}
            tone="violet"
            hint={
              totalsLoading || totalsError || !refundTotals.data
                ? 'Refunds'
                : `${num(refundTotals.data.count)} refund${refundTotals.data.count === 1 ? '' : 's'}`
            }
          />
        </div>
      )}
      {totalsError && (
        <p className="-mt-2 flex flex-wrap items-center gap-2 text-xs text-slate-500" role="alert">
          <span>Totals could not be calculated: {totalsError.message}</span>
          <button type="button" onClick={totals.reload} className="font-medium text-brand-600 hover:underline">
            Try again
          </button>
        </p>
      )}

      <Card padded={false}>
        <div className="space-y-3 border-b border-slate-100 p-4">
          <Tabs
            tabs={[
              { id: 'payments', label: 'Payments' },
              { id: 'refunds', label: 'Refunds' },
            ]}
            value={tab}
            onChange={(id) => update({ tab: id === 'refunds' ? 'refunds' : '', method: '', status: '' })}
          />
          <FilterBar>
            <SearchInput
              value={search}
              onChange={(v) => update({ search: v })}
              placeholder={tab === 'payments' ? 'Payment no., txn ID, invoice, customer, reg. no.' : 'Reason, payment no., invoice or customer'}
              className="sm:w-80"
            />
            <DateRangeFilter
              label={tab === 'payments' ? 'Payment date' : 'Refund date'}
              from={from}
              to={to}
              onChange={(f, t) => update({ from: f, to: t })}
            />
            {tab === 'payments' && (
              <>
                <Select
                  aria-label="Filter by method"
                  placeholder="All methods"
                  options={PAYMENT_METHOD_OPTIONS}
                  value={method}
                  onChange={(e) => update({ method: e.target.value })}
                  className="sm:w-40"
                />
                <Select
                  aria-label="Filter by status"
                  placeholder="All statuses"
                  options={PAYMENT_STATUS_OPTIONS}
                  value={status}
                  onChange={(e) => update({ status: e.target.value })}
                  className="sm:w-44"
                />
              </>
            )}
            {filtered && (
              <Button variant="ghost" onClick={() => update({ search: '', from: '', to: '', method: '', status: '' })}>
                Clear filters
              </Button>
            )}
            {totalsLoading && (
              <span className="flex items-center gap-1.5 text-xs text-slate-400">
                <Loader2 size={12} className="animate-spin" aria-hidden /> Updating totals…
              </span>
            )}
          </FilterBar>
        </div>
        {tab === 'payments' ? (
          <DataTable
            columns={paymentColumns}
            rows={payments.rows}
            loading={payments.loading}
            error={payments.error}
            onRetry={payments.reload}
            rowKey={(p) => p.id}
            meta={payments.meta}
            onPageChange={setPage}
            empty={{
              title: filtered ? 'No payments match these filters' : 'No payments recorded yet',
              description: filtered ? 'Try another period, method or search term.' : 'Payments recorded on issued invoices appear here.',
            }}
          />
        ) : (
          <DataTable
            columns={refundColumns}
            rows={refunds.rows}
            loading={refunds.loading}
            error={refunds.error}
            onRetry={refunds.reload}
            rowKey={(r) => r.id}
            meta={refunds.meta}
            onPageChange={setPage}
            empty={{
              title: filtered ? 'No refunds match these filters' : 'No refunds issued',
              description: filtered ? 'Try another period or search term.' : 'Refunds issued against payments appear here.',
            }}
          />
        )}
      </Card>

      <RefundModal
        payment={refunding}
        onClose={() => setRefunding(null)}
        onRefunded={() => {
          setRefunding(null);
          payments.reload();
          paymentTotals.reload();
        }}
      />
    </div>
  );
}
