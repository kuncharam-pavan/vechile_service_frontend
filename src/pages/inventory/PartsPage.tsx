import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Boxes, History, SlidersHorizontal } from 'lucide-react';
import { ResourcePage, type ResourceConfig } from '../../components/resource/ResourcePage';
import { Badge, Button } from '../../components/ui';
import { useAuth } from '../../auth/AuthContext';
import { useOptions, useQuery } from '../../lib/hooks';
import { money } from '../../lib/format';
import type { Part } from './types';
import { StockBar } from './components/StockBar';
import { AdjustStockModal } from './components/AdjustStockModal';

interface Adjusting {
  part: Part;
  reload: () => void;
}

export default function PartsPage() {
  const { can } = useAuth();
  const [adjusting, setAdjusting] = useState<Adjusting | null>(null);
  const { data: categories } = useQuery<string[]>('/parts/categories');
  const { options: supplierOptions } = useOptions('/suppliers', (s: { name: string }) => s.name);

  const categoryOptions = useMemo(
    () => (categories ?? []).filter(Boolean).map((c) => ({ value: c, label: c })),
    [categories],
  );

  const config = useMemo<ResourceConfig<Part>>(
    () => ({
      title: 'Spare parts & inventory',
      subtitle: 'Stock levels, pricing and reorder alerts for every part in the store.',
      icon: Boxes,
      endpoint: '/parts',
      readPerm: 'inventory.read',
      writePerm: 'inventory.write',
      deletePerm: 'inventory.write',
      searchPlaceholder: 'Search by part name or code…',
      createLabel: 'New part',
      emptyTitle: 'No parts in inventory',
      emptyDescription: 'Add spare parts with prices and opening stock, or receive a purchase order to stock up.',
      headerActions: (
        <Link to="/inventory/movements">
          <Button variant="outline" icon={History}>
            Stock ledger
          </Button>
        </Link>
      ),
      filters: [
        { key: 'lowStock', label: 'Stock', options: [{ value: 'true', label: 'Low / out of stock' }] },
        { key: 'category', label: 'Category', options: categoryOptions },
        { key: 'supplierId', label: 'Supplier', options: supplierOptions },
        {
          key: 'isAvailable',
          label: 'Availability',
          options: [
            { value: 'true', label: 'Available' },
            { value: 'false', label: 'Unavailable' },
          ],
        },
      ],
      columns: [
        {
          key: 'partName',
          header: 'Part',
          render: (p) => (
            <div className="min-w-0">
              <p className="font-medium text-slate-900">{p.partName}</p>
              <p className="text-xs text-slate-500">
                <span className="font-mono">{p.partCode}</span>
                {p.brand && <span> · {p.brand}</span>}
              </p>
            </div>
          ),
        },
        {
          key: 'category',
          header: 'Category',
          render: (p) => <span className="text-slate-600">{p.category || '—'}</span>,
        },
        {
          key: 'supplier',
          header: 'Supplier',
          render: (p) => <span className="text-slate-600">{p.supplier?.name ?? '—'}</span>,
        },
        { key: 'stock', header: 'Stock', render: (p) => <StockBar part={p} /> },
        {
          key: 'partPrice',
          header: 'Price',
          align: 'right',
          render: (p) => (
            <div className="whitespace-nowrap text-right">
              <p className="font-medium tabular-nums text-slate-900">{money(p.partPrice)}</p>
              {p.costPrice > 0 && <p className="text-xs tabular-nums text-slate-500">cost {money(p.costPrice)}</p>}
            </div>
          ),
        },
        {
          key: 'location',
          header: 'Bin',
          render: (p) => <span className="font-mono text-xs text-slate-600">{p.location || '—'}</span>,
        },
        {
          key: 'isAvailable',
          header: 'Status',
          render: (p) => <Badge tone={p.isAvailable ? 'green' : 'gray'}>{p.isAvailable ? 'Available' : 'Unavailable'}</Badge>,
        },
      ],
      rowActions: can('inventory.write')
        ? (p, ctx) => (
            <Button
              size="sm"
              variant="outline"
              icon={SlidersHorizontal}
              onClick={(e) => {
                e.stopPropagation();
                setAdjusting({ part: p, reload: ctx.reload });
              }}
            >
              Adjust
            </Button>
          )
        : undefined,
      fields: [
        { name: 'partName', label: 'Part name', type: 'text', required: true, placeholder: 'Oil filter' },
        { name: 'partCode', label: 'Part code / SKU', type: 'text', required: true, placeholder: 'OF-MS-001', hint: 'Letters, digits and dashes; stored in capitals.' },
        { name: 'category', label: 'Category', type: 'text', placeholder: 'Filters' },
        { name: 'brand', label: 'Brand', type: 'text', placeholder: 'Bosch' },
        { name: 'partPrice', label: 'Selling price (₹)', type: 'money', required: true, min: 0, step: 0.01 },
        { name: 'costPrice', label: 'Cost price (₹)', type: 'money', min: 0, step: 0.01, hint: 'Updated automatically when purchases are received.' },
        {
          name: 'availableStock',
          label: 'Opening stock',
          type: 'number',
          min: 0,
          step: 1,
          createOnly: true,
          hint: 'Recorded in the stock ledger. Use "Adjust" later to correct stock.',
        },
        { name: 'minimumStock', label: 'Reorder level', type: 'number', min: 0, step: 1, placeholder: '5' },
        { name: 'location', label: 'Storage bin / location', type: 'text', placeholder: 'Rack A-3' },
        {
          name: 'supplierId',
          label: 'Preferred supplier',
          type: 'async-select',
          source: { path: '/suppliers', label: (s: { name: string }) => s.name },
        },
        { name: 'partDescription', label: 'Description', type: 'textarea', span: 2 },
        { name: 'isAvailable', label: 'Available for use on jobs', type: 'checkbox', span: 2 },
      ],
      toForm: (p) => ({
        partName: p.partName,
        partCode: p.partCode,
        category: p.category ?? '',
        brand: p.brand ?? '',
        partPrice: p.partPrice,
        costPrice: p.costPrice,
        minimumStock: p.minimumStock,
        location: p.location ?? '',
        supplierId: p.supplierId ?? '',
        partDescription: p.partDescription ?? '',
        isAvailable: p.isAvailable,
      }),
      toPayload: (values, mode) => {
        const text = (v: unknown) => {
          const s = typeof v === 'string' ? v.trim() : '';
          return s || (mode === 'edit' ? null : undefined);
        };
        const number = (v: unknown) => {
          if (v === '' || v === null || v === undefined) return undefined;
          const n = Number(v);
          return Number.isFinite(n) ? n : undefined;
        };
        const payload: Record<string, unknown> = {
          partName: typeof values.partName === 'string' ? values.partName.trim() : values.partName,
          partCode: typeof values.partCode === 'string' ? values.partCode.trim().toUpperCase().replace(/\s+/g, '-') : values.partCode,
          category: text(values.category),
          brand: text(values.brand),
          partPrice: number(values.partPrice),
          costPrice: number(values.costPrice),
          minimumStock: number(values.minimumStock),
          location: text(values.location),
          supplierId: values.supplierId ? values.supplierId : mode === 'edit' ? null : undefined,
          partDescription: text(values.partDescription),
          isAvailable: Boolean(values.isAvailable),
        };
        // Stock can only be set when the part is created; afterwards it changes
        // through adjustments, purchases and job usage so the ledger stays exact.
        if (mode === 'create') payload.availableStock = number(values.availableStock) ?? 0;
        return Object.fromEntries(Object.entries(payload).filter(([, v]) => v !== undefined));
      },
    }),
    [can, categoryOptions, supplierOptions],
  );

  return (
    <>
      <ResourcePage config={config} />
      <AdjustStockModal
        part={adjusting?.part ?? null}
        onClose={() => setAdjusting(null)}
        onAdjusted={() => adjusting?.reload()}
      />
    </>
  );
}
