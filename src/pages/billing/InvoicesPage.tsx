import { useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { FilePlus2, Receipt } from 'lucide-react';
import {
  Badge,
  Button,
  Card,
  DataTable,
  FilterBar,
  PageHeader,
  SearchInput,
  StatusBadge,
  Tabs,
  type Column,
} from '../../components/ui';
import { useAuth } from '../../auth/AuthContext';
import { useList } from '../../lib/hooks';
import { date, money } from '../../lib/format';
import { PlateBadge } from '../vehicles/components/PlateBadge';
import { DateRangeFilter } from './components/DateRangeFilter';
import { GenerateInvoiceModal } from './components/GenerateInvoiceModal';
import type { InvoiceListRow, InvoiceStatus } from './types';
import { balanceDue, INVOICE_STATUS_TABS, paymentDue } from './utils';

const STATUSES = new Set<string>(INVOICE_STATUS_TABS.map((t) => t.id).filter(Boolean));

export default function InvoicesPage() {
  const navigate = useNavigate();
  const { can } = useAuth();
  const [params, setParams] = useSearchParams();
  const [page, setPage] = useState(1);

  const status = STATUSES.has(params.get('status') ?? '') ? (params.get('status') as InvoiceStatus) : '';
  const search = params.get('search') ?? '';
  const from = params.get('from') ?? '';
  const to = params.get('to') ?? '';
  const preselectJob = params.get('serviceOrderId');
  const canGenerate = can('billing.write', 'jobs.read');
  const [generating, setGenerating] = useState(() => Boolean(preselectJob) && canGenerate);

  const update = (patch: Record<string, string>) => {
    const next = new URLSearchParams(params);
    for (const [k, v] of Object.entries(patch)) {
      if (v) next.set(k, v);
      else next.delete(k);
    }
    setParams(next, { replace: true });
    setPage(1);
  };

  const { rows, meta, loading, error, reload } = useList<InvoiceListRow>('/invoices', {
    page,
    limit: 15,
    status: status || undefined,
    search: search || undefined,
    from: from || undefined,
    to: to || undefined,
  });

  const columns = useMemo<Column<InvoiceListRow>[]>(
    () => [
      {
        key: 'invoiceNumber',
        header: 'Invoice',
        render: (inv) => (
          <div>
            <p className="font-mono text-sm font-medium text-slate-900">{inv.invoiceNumber}</p>
            <p className="text-xs text-slate-500">
              {inv.issuedAt ? `Issued ${date(inv.issuedAt)}` : `Drafted ${date(inv.createdAt)}`}
            </p>
          </div>
        ),
      },
      {
        key: 'customer',
        header: 'Customer',
        render: (inv) => {
          const c = inv.serviceOrder?.vehicle?.customer;
          return c ? (
            <div className="min-w-0">
              <p className="font-medium text-slate-800">{c.name}</p>
              <p className="text-xs tabular-nums text-slate-500">{c.phone}</p>
            </div>
          ) : (
            <span className="text-slate-400">—</span>
          );
        },
      },
      {
        key: 'vehicle',
        header: 'Vehicle / job',
        render: (inv) => (
          <div className="space-y-1">
            {inv.serviceOrder?.vehicle && <PlateBadge value={inv.serviceOrder.vehicle.registrationNumber} />}
            <p className="text-xs text-slate-500">
              {inv.serviceOrder?.orderNumber}
              {inv.serviceOrder?.vehicle && ` · ${inv.serviceOrder.vehicle.brand} ${inv.serviceOrder.vehicle.model}`}
            </p>
          </div>
        ),
      },
      {
        key: 'totalAmount',
        header: 'Total',
        align: 'right',
        render: (inv) => <span className="font-medium tabular-nums text-slate-900">{money(inv.totalAmount)}</span>,
      },
      {
        key: 'amountPaid',
        header: 'Paid',
        align: 'right',
        render: (inv) => <span className="tabular-nums text-slate-600">{money(inv.amountPaid)}</span>,
      },
      {
        key: 'balance',
        header: 'Balance',
        align: 'right',
        render: (inv) => {
          const balance = balanceDue(inv);
          const due = paymentDue(inv);
          return (
            <div className="text-right">
              <p className={`font-semibold tabular-nums ${balance > 0 && inv.status !== 'DRAFT' ? 'text-amber-700' : 'text-slate-400'}`}>
                {money(balance)}
              </p>
              {due && (
                <p className={`text-xs ${due.overdue ? 'font-medium text-rose-600' : 'text-slate-500'}`}>{due.label}</p>
              )}
            </div>
          );
        },
      },
      {
        key: 'status',
        header: 'Status',
        render: (inv) =>
          inv.status === 'DRAFT' ? <Badge tone="gray">Draft</Badge> : <StatusBadge status={inv.status} />,
      },
    ],
    [],
  );

  const filtered = Boolean(status || search || from || to);

  return (
    <div className="animate-fade-in space-y-6 p-4 sm:p-6 lg:p-8">
      <PageHeader
        title="Invoices"
        subtitle="Tax invoices for completed jobs — issue them, collect payments and track balances."
        icon={Receipt}
        actions={
          canGenerate && (
            <Button icon={FilePlus2} onClick={() => setGenerating(true)}>
              Generate invoice
            </Button>
          )
        }
      />

      <Card padded={false}>
        <div className="space-y-3 border-b border-slate-100 p-4">
          <Tabs
            tabs={INVOICE_STATUS_TABS.map((t) => ({ id: t.id, label: t.label }))}
            value={status}
            onChange={(id) => update({ status: id })}
          />
          <FilterBar>
            <SearchInput
              value={search}
              onChange={(v) => update({ search: v })}
              placeholder="Invoice no., job no., customer, phone or reg. no."
              className="sm:w-80"
            />
            <DateRangeFilter label="Invoice date" from={from} to={to} onChange={(f, t) => update({ from: f, to: t })} />
            {filtered && (
              <Button variant="ghost" onClick={() => update({ status: '', search: '', from: '', to: '' })}>
                Clear filters
              </Button>
            )}
          </FilterBar>
        </div>
        <DataTable
          columns={columns}
          rows={rows}
          loading={loading}
          error={error}
          onRetry={reload}
          rowKey={(inv) => inv.id}
          onRowClick={(inv) => navigate(`/invoices/${inv.id}`)}
          meta={meta}
          onPageChange={setPage}
          empty={{
            title: filtered ? 'No invoices match these filters' : 'No invoices yet',
            description: filtered
              ? 'Try another status, period or search term.'
              : 'Invoices are generated from completed job cards. Generate the first one when a job passes quality check.',
            action:
              !filtered && canGenerate ? (
                <Button icon={FilePlus2} onClick={() => setGenerating(true)}>
                  Generate invoice
                </Button>
              ) : undefined,
          }}
        />
      </Card>

      {canGenerate && (
        <GenerateInvoiceModal
          open={generating}
          initialJobId={preselectJob}
          onClose={() => {
            setGenerating(false);
            if (preselectJob) update({ serviceOrderId: '' });
          }}
        />
      )}
    </div>
  );
}
