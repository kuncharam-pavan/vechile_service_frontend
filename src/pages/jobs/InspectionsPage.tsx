import { useMemo } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { ClipboardCheck } from 'lucide-react';
import { useList } from '../../lib/hooks';
import { num, relative } from '../../lib/format';
import { Badge, Card, DataTable, FilterBar, PageHeader, SearchInput, StatusBadge, Tabs, type Column } from '../../components/ui';
import { useAuth } from '../../auth/AuthContext';
import { PlateBadge } from '../vehicles/components/PlateBadge';
import type { Inspection, InspectionCondition } from './types';
import { checklistCounts, CONDITION_OPTIONS, CONDITION_LABEL } from './utils';
import { ConditionBadge } from './components/badges';

const PAGE_SIZE = 15;

export default function InspectionsPage() {
  const navigate = useNavigate();
  const { can } = useAuth();
  const [params, setParams] = useSearchParams();
  const condition = (params.get('condition') ?? '') as InspectionCondition | '';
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

  const { rows, meta, loading, error, reload } = useList<Inspection>('/inspections', {
    page,
    limit: PAGE_SIZE,
    condition: condition || undefined,
    search: search || undefined,
  });

  const columns = useMemo<Column<Inspection>[]>(
    () => [
      {
        key: 'job',
        header: 'Job card',
        render: (i) => (
          <div>
            <p className="font-mono text-sm font-medium text-slate-900">{i.serviceOrder?.orderNumber ?? '—'}</p>
            {i.serviceOrder && <StatusBadge status={i.serviceOrder.status} className="mt-1" />}
          </div>
        ),
      },
      {
        key: 'vehicle',
        header: 'Vehicle',
        render: (i) =>
          i.serviceOrder?.vehicle ? (
            <div>
              <PlateBadge value={i.serviceOrder.vehicle.registrationNumber} />
              <p className="mt-1 text-xs text-slate-500">
                {i.serviceOrder.vehicle.brand} {i.serviceOrder.vehicle.model}
              </p>
            </div>
          ) : (
            '—'
          ),
      },
      { key: 'overall', header: 'Overall', render: (i) => <ConditionBadge condition={i.overallCondition} /> },
      {
        key: 'findings',
        header: 'Findings',
        render: (i) => {
          const c = checklistCounts(i.checklist ?? []);
          return (
            <div className="flex flex-wrap gap-1.5">
              {c.CRITICAL > 0 && <Badge tone="red">{c.CRITICAL} critical</Badge>}
              {c.ATTENTION > 0 && <Badge tone="amber">{c.ATTENTION} attention</Badge>}
              {c.CRITICAL === 0 && c.ATTENTION === 0 && <span className="text-xs text-slate-500">All clear</span>}
              <span className="text-xs text-slate-400">of {c.total}</span>
            </div>
          );
        },
      },
      {
        key: 'odometer',
        header: 'Odometer',
        align: 'right',
        render: (i) => (i.odometerReading != null ? <span className="tabular-nums">{num(i.odometerReading)} km</span> : '—'),
      },
      {
        key: 'recommendations',
        header: 'Recommendations',
        render: (i) => (
          <p className="max-w-[260px] truncate text-slate-600" title={i.recommendations ?? undefined}>
            {i.recommendations || <span className="text-slate-400">—</span>}
          </p>
        ),
      },
      {
        key: 'inspectedBy',
        header: 'Inspected',
        render: (i) => (
          <div>
            <p className="text-slate-700">{i.inspectedBy?.name ?? '—'}</p>
            <p className="text-xs text-slate-500">{relative(i.updatedAt)}</p>
          </div>
        ),
      },
    ],
    [],
  );

  const filtered = Boolean(condition || search);

  return (
    <div className="animate-fade-in space-y-6 p-4 sm:p-6 lg:p-8">
      <PageHeader
        title="Inspections"
        subtitle="Multi-point inspection sheets recorded at check-in, newest first."
        icon={ClipboardCheck}
      />
      <Card padded={false}>
        <div className="space-y-3 border-b border-slate-100 p-4">
          <Tabs
            value={condition}
            onChange={(id) => setParam({ condition: id || null })}
            tabs={[{ id: '', label: 'All' }, ...CONDITION_OPTIONS.map((c) => ({ id: c, label: c === 'NOT_APPLICABLE' ? 'Not applicable' : CONDITION_LABEL[c] }))]}
          />
          <FilterBar>
            <SearchInput
              value={search}
              onChange={(v) => setParam({ search: v || null })}
              placeholder="Search job no., reg no., customer or inspector…"
            />
          </FilterBar>
        </div>
        <DataTable
          className="rounded-none border-0 shadow-none"
          columns={columns}
          rows={rows}
          loading={loading}
          error={error}
          onRetry={reload}
          rowKey={(i) => i.id}
          onRowClick={can('jobs.read') ? (i) => navigate(`/jobs/${i.serviceOrderId}?tab=inspection`) : undefined}
          meta={meta}
          onPageChange={(p) => setParam({ page: p > 1 ? String(p) : null }, false)}
          empty={{
            title: filtered ? 'No inspections match' : 'No inspections yet',
            description: filtered
              ? 'Try another condition or search term.'
              : 'Inspections are recorded from the job card once a vehicle is checked in.',
          }}
        />
      </Card>
    </div>
  );
}
