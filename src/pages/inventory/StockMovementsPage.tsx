import { useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ArrowLeft, History } from 'lucide-react';
import { Badge, Button, Card, DataTable, FilterBar, PageHeader, Select, type Column } from '../../components/ui';
import { useList, useOptions } from '../../lib/hooks';
import { dateTime } from '../../lib/format';
import type { MovementType, StockMovement } from './types';
import { MOVEMENT_LABELS, MOVEMENT_OPTIONS, signed } from './utils';

const typeTone: Record<MovementType, 'green' | 'blue' | 'cyan' | 'amber'> = {
  PURCHASE: 'green',
  SERVICE_USAGE: 'blue',
  RETURN: 'cyan',
  ADJUSTMENT: 'amber',
};

export default function StockMovementsPage() {
  const [params, setParams] = useSearchParams();
  const [page, setPage] = useState(1);
  const partId = params.get('partId') ?? '';
  const type = params.get('type') ?? '';

  const { options: partOptions } = useOptions(
    '/parts',
    (p: { partName: string; partCode: string }) => `${p.partName} (${p.partCode})`,
  );
  const { rows, meta, loading, error, reload } = useList<StockMovement>('/parts/movements', {
    page,
    limit: 20,
    partId: partId || undefined,
    type: type || undefined,
  });

  const setFilter = (key: 'partId' | 'type', value: string) => {
    const next = new URLSearchParams(params);
    if (value) next.set(key, value);
    else next.delete(key);
    setParams(next, { replace: true });
    setPage(1);
  };

  const columns = useMemo<Column<StockMovement>[]>(
    () => [
      {
        key: 'createdAt',
        header: 'When',
        render: (m) => <span className="whitespace-nowrap text-slate-600">{dateTime(m.createdAt)}</span>,
      },
      {
        key: 'part',
        header: 'Part',
        render: (m) => (
          <div className="min-w-0">
            <p className="font-medium text-slate-900">{m.part?.partName ?? 'Part'}</p>
            {m.part?.partCode && <p className="font-mono text-xs text-slate-500">{m.part.partCode}</p>}
          </div>
        ),
      },
      {
        key: 'type',
        header: 'Movement',
        render: (m) => <Badge tone={typeTone[m.type]}>{MOVEMENT_LABELS[m.type] ?? m.type}</Badge>,
      },
      {
        key: 'quantity',
        header: 'Qty',
        align: 'right',
        render: (m) => (
          <span className={`font-semibold tabular-nums ${m.quantity > 0 ? 'text-emerald-600' : 'text-rose-600'}`}>
            {signed(m.quantity)}
          </span>
        ),
      },
      {
        key: 'balance',
        header: 'Balance',
        align: 'right',
        render: (m) => <span className="tabular-nums text-slate-900">{m.balance}</span>,
      },
      {
        key: 'reference',
        header: 'Reference',
        render: (m) => <span className="font-mono text-xs text-slate-600">{m.reference || '—'}</span>,
      },
      {
        key: 'note',
        header: 'Note',
        render: (m) => <span className="block max-w-xs truncate text-slate-600" title={m.note ?? undefined}>{m.note || '—'}</span>,
      },
      {
        key: 'createdBy',
        header: 'By',
        render: (m) => <span className="whitespace-nowrap text-slate-600">{m.createdBy?.name ?? 'System'}</span>,
      },
    ],
    [],
  );

  const filtered = Boolean(partId || type);

  return (
    <div className="animate-fade-in space-y-6 p-4 sm:p-6 lg:p-8">
      <PageHeader
        title="Stock ledger"
        subtitle="Every stock change — purchases received, parts used on jobs, returns and manual adjustments."
        icon={History}
        breadcrumbs={[{ label: 'Inventory', to: '/inventory/parts' }, { label: 'Stock ledger' }]}
        actions={
          <Link to="/inventory/parts">
            <Button variant="outline" icon={ArrowLeft}>
              Parts
            </Button>
          </Link>
        }
      />

      <Card padded={false}>
        <div className="border-b border-slate-100 p-4">
          <FilterBar>
            <Select
              aria-label="Filter by part"
              className="min-w-64"
              placeholder="All parts"
              options={partOptions}
              value={partId}
              onChange={(e) => setFilter('partId', e.target.value)}
            />
            <Select
              aria-label="Filter by movement type"
              placeholder="All movements"
              options={MOVEMENT_OPTIONS}
              value={type}
              onChange={(e) => setFilter('type', e.target.value)}
            />
            {filtered && (
              <Button
                variant="ghost"
                onClick={() => {
                  setParams(new URLSearchParams(), { replace: true });
                  setPage(1);
                }}
              >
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
          rowKey={(m) => m.id}
          meta={meta}
          onPageChange={setPage}
          empty={{
            title: filtered ? 'No movements match these filters' : 'No stock movements yet',
            description: filtered
              ? 'Try a different part or movement type.'
              : 'Movements appear here when stock is received, used on a job or adjusted.',
          }}
        />
      </Card>
    </div>
  );
}
