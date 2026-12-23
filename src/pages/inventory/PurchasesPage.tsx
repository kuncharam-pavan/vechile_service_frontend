import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { ClipboardList, Plus } from 'lucide-react';
import {
  Button,
  Card,
  DataTable,
  FilterBar,
  Modal,
  PageHeader,
  SearchInput,
  Select,
  StatusBadge,
  Tabs,
  type Column,
} from '../../components/ui';
import { useAuth } from '../../auth/AuthContext';
import { api } from '../../lib/api';
import { useDebounced, useList, useMutation, useOptions } from '../../lib/hooks';
import { date, money } from '../../lib/format';
import type { PurchaseOrder, PurchasePayload, PurchaseStatus } from './types';
import { PURCHASE_STATUS_TABS } from './utils';
import { PurchaseOrderForm } from './components/PurchaseOrderForm';

export default function PurchasesPage() {
  const navigate = useNavigate();
  const { can } = useAuth();
  const [params, setParams] = useSearchParams();
  const canCreate = can('purchases.write');
  const [status, setStatus] = useState<'' | PurchaseStatus>('');
  const [supplierId, setSupplierId] = useState('');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [creating, setCreating] = useState(false);
  const debouncedSearch = useDebounced(search, 300);

  const { options: supplierOptions } = useOptions('/suppliers', (s: { name: string }) => s.name);
  const { rows, meta, loading, error, reload } = useList<PurchaseOrder>('/purchases', {
    page,
    limit: 15,
    status: status || undefined,
    supplierId: supplierId || undefined,
    search: debouncedSearch || undefined,
  });

  // "Raise purchase order" links (/purchases?new=1, dashboard quick action) open the form once;
  // the param is always removed so a reload or back navigation does not reopen it.
  const wantsNew = params.get('new') === '1';
  useEffect(() => {
    if (!wantsNew) return;
    const next = new URLSearchParams(params);
    next.delete('new');
    setParams(next, { replace: true });
    if (canCreate) setCreating(true);
  }, [wantsNew, canCreate, params, setParams]);

  const create = useMutation((payload: PurchasePayload) => api.post<PurchaseOrder>('/purchases', payload), {
    success: (po) => `Purchase order ${po.poNumber} saved as draft`,
    onSuccess: (po) => {
      setCreating(false);
      navigate(`/purchases/${po.id}`);
    },
  });

  const columns = useMemo<Column<PurchaseOrder>[]>(
    () => [
      {
        key: 'poNumber',
        header: 'PO number',
        render: (po) => (
          <div>
            <p className="font-mono text-sm font-medium text-slate-900">{po.poNumber}</p>
            <p className="text-xs text-slate-500">{date(po.orderDate)}</p>
          </div>
        ),
      },
      { key: 'supplier', header: 'Supplier', render: (po) => <span className="text-slate-700">{po.supplier?.name ?? '—'}</span> },
      {
        key: 'items',
        header: 'Items',
        align: 'right',
        render: (po) => <span className="tabular-nums">{po._count?.items ?? po.items?.length ?? 0}</span>,
      },
      {
        key: 'expectedAt',
        header: 'Expected',
        render: (po) => <span className="whitespace-nowrap text-slate-600">{po.expectedAt ? date(po.expectedAt) : '—'}</span>,
      },
      {
        key: 'receivedAt',
        header: 'Received',
        render: (po) => <span className="whitespace-nowrap text-slate-600">{po.receivedAt ? date(po.receivedAt) : '—'}</span>,
      },
      {
        key: 'totalAmount',
        header: 'Total',
        align: 'right',
        render: (po) => <span className="font-medium tabular-nums text-slate-900">{money(po.totalAmount)}</span>,
      },
      { key: 'status', header: 'Status', render: (po) => <StatusBadge status={po.status} /> },
    ],
    [],
  );

  const filtered = Boolean(status || supplierId || debouncedSearch);

  return (
    <div className="animate-fade-in space-y-6 p-4 sm:p-6 lg:p-8">
      <PageHeader
        title="Purchase orders"
        subtitle="Order parts from suppliers and receive them into stock."
        icon={ClipboardList}
        actions={
          canCreate && (
            <Button icon={Plus} onClick={() => setCreating(true)}>
              New purchase order
            </Button>
          )
        }
      />

      <Card padded={false}>
        <div className="space-y-3 border-b border-slate-100 p-4">
          <Tabs
            tabs={PURCHASE_STATUS_TABS.map((t) => ({ id: t.id, label: t.label }))}
            value={status}
            onChange={(id) => {
              setStatus(id as '' | PurchaseStatus);
              setPage(1);
            }}
          />
          <FilterBar>
            <SearchInput
              value={search}
              onChange={(v) => {
                setSearch(v);
                setPage(1);
              }}
              placeholder="Search PO number or supplier…"
            />
            <Select
              aria-label="Filter by supplier"
              placeholder="All suppliers"
              options={supplierOptions}
              value={supplierId}
              onChange={(e) => {
                setSupplierId(e.target.value);
                setPage(1);
              }}
            />
          </FilterBar>
        </div>
        <DataTable
          columns={columns}
          rows={rows}
          loading={loading}
          error={error}
          onRetry={reload}
          rowKey={(po) => po.id}
          onRowClick={(po) => navigate(`/purchases/${po.id}`)}
          meta={meta}
          onPageChange={setPage}
          empty={{
            title: filtered ? 'No purchase orders match' : 'No purchase orders yet',
            description: filtered
              ? 'Try another status, supplier or search term.'
              : 'Raise a purchase order when parts run low — receiving it adds the stock automatically.',
            action:
              !filtered && canCreate ? (
                <Button icon={Plus} onClick={() => setCreating(true)}>
                  New purchase order
                </Button>
              ) : undefined,
          }}
        />
      </Card>

      <Modal
        open={creating}
        onClose={() => setCreating(false)}
        title="New purchase order"
        description="Saved as a draft — place the order when it is ready to send to the supplier."
        size="xl"
      >
        {creating && (
          <PurchaseOrderForm
            submitLabel="Save draft"
            onCancel={() => setCreating(false)}
            onSubmit={(payload) => create.run(payload)}
          />
        )}
      </Modal>
    </div>
  );
}
