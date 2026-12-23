import { useMemo, useState, type FormEvent } from 'react';
import { Plus, Search, Trash2 } from 'lucide-react';
import { Button, IconButton, Input, Select, Spinner, Textarea } from '../../../components/ui';
import { useDebounced, useList, useOptions } from '../../../lib/hooks';
import { money, toDateInput } from '../../../lib/format';
import type { Part, PurchaseLine, PurchaseOrder, PurchasePayload } from '../types';
import { addLine, expectedDateInput, lineAmount, purchaseTotal, round2, validatePurchase } from '../utils';

interface Props {
  initial?: PurchaseOrder;
  submitLabel: string;
  onSubmit: (payload: PurchasePayload) => Promise<unknown>;
  onCancel: () => void;
  formId?: string;
}

function linesFrom(po?: PurchaseOrder): PurchaseLine[] {
  return (po?.items ?? []).map((i) => ({
    partId: i.partId,
    partName: i.part?.partName ?? 'Part',
    partCode: i.part?.partCode ?? '',
    availableStock: i.part?.availableStock ?? 0,
    quantity: i.quantity,
    unitCost: i.unitCost,
  }));
}

/** Purchase-order builder used for new drafts and for editing existing drafts. */
export function PurchaseOrderForm({ initial, submitLabel, onSubmit, onCancel, formId = 'purchase-order-form' }: Props) {
  const [supplierId, setSupplierId] = useState(initial?.supplierId ?? '');
  const [expectedAt, setExpectedAt] = useState(expectedDateInput(initial));
  const [notes, setNotes] = useState(initial?.notes ?? '');
  const [lines, setLines] = useState<PurchaseLine[]>(() => linesFrom(initial));
  const [partSearch, setPartSearch] = useState('');
  const [pickId, setPickId] = useState('');
  const [error, setError] = useState<string>();
  const [submitting, setSubmitting] = useState(false);

  const { options: supplierOptions, loading: suppliersLoading } = useOptions(
    '/suppliers',
    (s: { name: string; isActive?: boolean }) => (s.isActive === false ? `${s.name} (inactive)` : s.name),
  );
  const debouncedSearch = useDebounced(partSearch, 300);
  const { rows: parts, loading: partsLoading } = useList<Part>('/parts', {
    limit: 50,
    search: debouncedSearch || undefined,
  });

  const partOptions = useMemo(
    () =>
      parts.map((p) => ({
        value: p.id,
        label: `${p.partName} (${p.partCode}) — stock ${p.availableStock}${p.availableStock <= p.minimumStock ? ' · LOW' : ''}`,
      })),
    [parts],
  );

  const total = purchaseTotal(lines);

  const add = () => {
    const part = parts.find((p) => p.id === pickId);
    if (!part) return;
    setLines((ls) => addLine(ls, part));
    setPickId('');
    setError(undefined);
  };

  const update = (partId: string, patch: Partial<PurchaseLine>) =>
    setLines((ls) => ls.map((l) => (l.partId === partId ? { ...l, ...patch } : l)));

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const problem = validatePurchase(supplierId, lines);
    setError(problem);
    if (problem) return;
    setSubmitting(true);
    try {
      await onSubmit({
        supplierId,
        expectedAt: expectedAt || undefined,
        notes: notes.trim() || undefined,
        items: lines.map((l) => ({ partId: l.partId, quantity: l.quantity, unitCost: round2(l.unitCost) })),
      });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <form id={formId} onSubmit={submit} className="space-y-5">
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <Select
          label="Supplier"
          required
          placeholder={suppliersLoading ? 'Loading suppliers…' : 'Select a supplier'}
          options={supplierOptions}
          value={supplierId}
          onChange={(e) => setSupplierId(e.target.value)}
        />
        <Input
          label="Expected delivery"
          type="date"
          value={expectedAt}
          min={toDateInput(new Date())}
          onChange={(e) => setExpectedAt(e.target.value)}
        />
      </div>

      <div className="rounded-2xl border border-slate-200 bg-slate-50/60 p-4">
        <p className="mb-3 text-sm font-medium text-slate-700">Add parts</p>
        <div className="flex flex-col gap-2 lg:flex-row">
          <Input
            aria-label="Search parts"
            placeholder="Search parts by name or code…"
            leading={<Search size={16} />}
            value={partSearch}
            onChange={(e) => setPartSearch(e.target.value)}
            containerClassName="lg:w-64"
          />
          <div className="flex-1">
            <Select
              aria-label="Part to add"
              placeholder={partsLoading ? 'Searching…' : parts.length ? 'Choose a part' : 'No parts match'}
              options={partOptions}
              value={pickId}
              onChange={(e) => setPickId(e.target.value)}
            />
          </div>
          <Button variant="secondary" icon={Plus} onClick={add} disabled={!pickId}>
            Add
          </Button>
        </div>
      </div>

      <div className="overflow-x-auto rounded-2xl border border-slate-200">
        <table className="w-full min-w-[640px] text-sm">
          <thead className="bg-slate-50 text-left text-xs font-medium uppercase tracking-wide text-slate-500">
            <tr>
              <th className="px-4 py-2.5">Part</th>
              <th className="px-4 py-2.5 text-right">In stock</th>
              <th className="w-28 px-4 py-2.5">Qty</th>
              <th className="w-36 px-4 py-2.5">Unit cost (₹)</th>
              <th className="px-4 py-2.5 text-right">Amount</th>
              <th className="w-12 px-2 py-2.5" />
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {lines.length === 0 ? (
              <tr>
                <td colSpan={6} className="px-4 py-8 text-center text-slate-500">
                  {partsLoading ? <Spinner /> : 'No parts added yet — search above and add the parts you want to order.'}
                </td>
              </tr>
            ) : (
              lines.map((l) => (
                <tr key={l.partId}>
                  <td className="px-4 py-2">
                    <p className="font-medium text-slate-900">{l.partName}</p>
                    <p className="font-mono text-xs text-slate-500">{l.partCode}</p>
                  </td>
                  <td className="px-4 py-2 text-right tabular-nums text-slate-600">{l.availableStock}</td>
                  <td className="px-4 py-2">
                    <Input
                      aria-label={`Quantity of ${l.partName}`}
                      type="number"
                      min={1}
                      step={1}
                      value={Number.isFinite(l.quantity) ? String(l.quantity) : ''}
                      onChange={(e) => update(l.partId, { quantity: e.target.value === '' ? Number.NaN : Number(e.target.value) })}
                    />
                  </td>
                  <td className="px-4 py-2">
                    <Input
                      aria-label={`Unit cost of ${l.partName}`}
                      type="number"
                      min={0}
                      step={0.01}
                      value={Number.isFinite(l.unitCost) ? String(l.unitCost) : ''}
                      onChange={(e) => update(l.partId, { unitCost: e.target.value === '' ? Number.NaN : Number(e.target.value) })}
                    />
                  </td>
                  <td className="px-4 py-2 text-right font-medium tabular-nums text-slate-900">
                    {money(lineAmount(l.quantity, l.unitCost))}
                  </td>
                  <td className="px-2 py-2 text-right">
                    <IconButton
                      icon={Trash2}
                      label={`Remove ${l.partName}`}
                      size="sm"
                      onClick={() => setLines((ls) => ls.filter((x) => x.partId !== l.partId))}
                    />
                  </td>
                </tr>
              ))
            )}
          </tbody>
          {lines.length > 0 && (
            <tfoot className="bg-slate-50">
              <tr>
                <td colSpan={4} className="px-4 py-3 text-right text-sm font-medium text-slate-600">
                  Order total ({lines.length} {lines.length === 1 ? 'item' : 'items'})
                </td>
                <td className="px-4 py-3 text-right text-base font-semibold tabular-nums text-slate-900">{money(total)}</td>
                <td />
              </tr>
            </tfoot>
          )}
        </table>
      </div>

      <Textarea label="Notes" rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Delivery instructions, quotation reference…" />

      {error && (
        <p className="rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-700" role="alert">
          {error}
        </p>
      )}

      <div className="flex flex-wrap justify-end gap-2">
        <Button variant="outline" onClick={onCancel}>
          Cancel
        </Button>
        <Button type="submit" loading={submitting}>
          {submitLabel}
        </Button>
      </div>
    </form>
  );
}
