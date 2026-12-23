import { useMemo } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { CheckCircle2, FileClock, FilePen, FileText, XCircle } from 'lucide-react';
import { useList } from '../../lib/hooks';
import { date, money, num, relative } from '../../lib/format';
import { Badge, Card, DataTable, FilterBar, PageHeader, SearchInput, StatCard, StatusBadge, Tabs, type Column } from '../../components/ui';
import { useAuth } from '../../auth/AuthContext';
import { PlateBadge } from '../vehicles/components/PlateBadge';
import type { Estimate, EstimateStatus } from '../jobs/types';
import { ESTIMATE_STATUS_TABS, isExpired } from './utils';

const PAGE_SIZE = 15;

function useCount(status: EstimateStatus) {
  const { meta, loading } = useList<Estimate>('/estimates', { status, limit: 1 });
  return loading && !meta ? '—' : num(meta?.total ?? 0);
}

export default function EstimatesPage() {
  const navigate = useNavigate();
  const { can } = useAuth();
  const [params, setParams] = useSearchParams();
  const statusParam = params.get('status') ?? '';
  const status = (ESTIMATE_STATUS_TABS.some((t) => t.id === statusParam) ? statusParam : '') as '' | EstimateStatus;
  const search = params.get('search') ?? '';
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

  const { rows, meta, loading, error, reload } = useList<Estimate>('/estimates', {
    page,
    limit: PAGE_SIZE,
    status: status || undefined,
    search: search || undefined,
  });
  const drafts = useCount('DRAFT');
  const sent = useCount('SENT');
  const approved = useCount('APPROVED');
  const rejected = useCount('REJECTED');

  const columns = useMemo<Column<Estimate>[]>(
    () => [
      {
        key: 'estimateNumber',
        header: 'Estimate',
        render: (e) => (
          <div>
            <p className="font-mono text-sm font-medium text-slate-900">{e.estimateNumber}</p>
            <p className="text-xs text-slate-500">{relative(e.createdAt)}</p>
          </div>
        ),
      },
      {
        key: 'job',
        header: 'Job card',
        render: (e) => <span className="font-mono text-sm text-slate-700">{e.serviceOrder?.orderNumber ?? '—'}</span>,
      },
      {
        key: 'vehicle',
        header: 'Vehicle',
        render: (e) =>
          e.serviceOrder?.vehicle ? (
            <div>
              <PlateBadge value={e.serviceOrder.vehicle.registrationNumber} />
              <p className="mt-1 text-xs text-slate-500">
                {e.serviceOrder.vehicle.brand} {e.serviceOrder.vehicle.model}
              </p>
            </div>
          ) : (
            '—'
          ),
      },
      {
        key: 'customer',
        header: 'Customer',
        render: (e) => (
          <div>
            <p className="text-slate-800">{e.serviceOrder?.vehicle?.customer?.name ?? '—'}</p>
            {e.serviceOrder?.vehicle?.customer?.phone && <p className="text-xs text-slate-500">{e.serviceOrder.vehicle.customer.phone}</p>}
          </div>
        ),
      },
      { key: 'items', header: 'Lines', align: 'right', render: (e) => <span className="tabular-nums">{e._count?.items ?? e.items?.length ?? 0}</span> },
      {
        key: 'validUntil',
        header: 'Valid until',
        render: (e) =>
          e.validUntil ? (
            <span className="whitespace-nowrap">
              {date(e.validUntil)}
              {isExpired(e.validUntil) && (e.status === 'DRAFT' || e.status === 'SENT') && (
                <Badge tone="red" className="ml-2">
                  Expired
                </Badge>
              )}
            </span>
          ) : (
            <span className="text-slate-400">No expiry</span>
          ),
      },
      {
        key: 'totalAmount',
        header: 'Total',
        align: 'right',
        render: (e) => <span className="font-medium tabular-nums text-slate-900">{money(e.totalAmount)}</span>,
      },
      { key: 'status', header: 'Status', render: (e) => <StatusBadge status={e.status} /> },
    ],
    [],
  );

  const pageTotal = rows.reduce((s, e) => s + e.totalAmount, 0);
  const filtered = Boolean(status || search);

  return (
    <div className="animate-fade-in space-y-6 p-4 sm:p-6 lg:p-8">
      <PageHeader
        title="Estimates"
        subtitle="Quotations prepared from inspections, and the customer's decision on each."
        icon={FileText}
      />

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Drafts" value={drafts} icon={FilePen} tone="gray" to="/estimates?status=DRAFT" />
        <StatCard
          label="Awaiting approval"
          value={sent}
          icon={FileClock}
          tone="amber"
          to={can('estimates.approve') ? '/approvals' : '/estimates?status=SENT'}
        />
        <StatCard label="Approved" value={approved} icon={CheckCircle2} tone="green" to="/estimates?status=APPROVED" />
        <StatCard label="Rejected" value={rejected} icon={XCircle} tone="red" to="/estimates?status=REJECTED" />
      </div>

      <Card padded={false}>
        <div className="space-y-3 border-b border-slate-100 p-4">
          <Tabs
            value={status}
            onChange={(id) => setParam({ status: id || null })}
            tabs={ESTIMATE_STATUS_TABS.map((t) => ({ id: t.id, label: t.label }))}
          />
          <FilterBar>
            <SearchInput value={search} onChange={(v) => setParam({ search: v || null })} placeholder="Search estimate, job no., reg no. or customer…" />
          </FilterBar>
        </div>
        <DataTable
          className="rounded-none border-0 shadow-none"
          columns={columns}
          rows={rows}
          loading={loading}
          error={error}
          onRetry={reload}
          rowKey={(e) => e.id}
          onRowClick={(e) => navigate(`/estimates/${e.id}`)}
          meta={meta}
          onPageChange={(p) => setParam({ page: p > 1 ? String(p) : null }, false)}
          empty={{
            title: filtered ? 'No estimates match' : 'No estimates yet',
            description: filtered
              ? 'Try another status or search term.'
              : 'Estimates are prepared from a job card once the vehicle has been inspected.',
          }}
        />
        {rows.length > 0 && (
          <div className="flex justify-end border-t border-slate-100 px-4 py-3 text-sm text-slate-600">
            {rows.length} on this page · <strong className="ml-1 tabular-nums text-slate-900">{money(pageTotal)}</strong>
          </div>
        )}
      </Card>
    </div>
  );
}
