import { useEffect, useMemo, useState } from 'react';
import { AlertCircle, Boxes, Layers, PenLine, Plus, Save, Send, Trash2, Wrench } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { api } from '../../../lib/api';
import { useList, useMutation } from '../../../lib/hooks';
import { money, num, toDateInput } from '../../../lib/format';
import { useAuth } from '../../../auth/AuthContext';
import { Button, IconButton, Input, Modal, Select, Textarea, useToast } from '../../../components/ui';
import { SearchSelect } from '../../jobs/components/SearchSelect';
import type { Estimate, LabourRateRef, LineItemType, PartRef, ServicePackageRef, TaxRateRef } from '../../jobs/types';
import {
  blankLine,
  dateAfterDays,
  defaultTaxRateId,
  draftLinesFromItems,
  findTaxRateId,
  LINE_TYPE_LABEL,
  lineAmount,
  previewTotals,
  toItemsPayload,
  validateLines,
  validUntilPayload,
  type DraftLine,
} from '../utils';
import { TotalsBlock } from './EstimateLinesTable';

interface Props {
  open: boolean;
  onClose: () => void;
  /** Job card the estimate is for (used when creating). */
  serviceOrderId: string;
  /** Edit this DRAFT estimate; omit to create a new one. */
  estimate?: Estimate | null;
  /** Create a revision pre-filled from this earlier estimate. */
  base?: Estimate | null;
  /** e.g. "JC-2026-00012 · TS09EA1234" */
  subtitle?: string;
  onSaved: (estimate: Estimate, sent: boolean) => void;
}

const TYPE_OPTIONS = (Object.keys(LINE_TYPE_LABEL) as LineItemType[]).map((t) => ({ value: t, label: LINE_TYPE_LABEL[t] }));
const ADD_BUTTONS: { type: LineItemType; label: string; icon: LucideIcon }[] = [
  { type: 'LABOUR', label: 'Labour', icon: Wrench },
  { type: 'PART', label: 'Part', icon: Boxes },
  { type: 'PACKAGE', label: 'Package', icon: Layers },
  { type: 'OTHER', label: 'Other', icon: PenLine },
];

const toNumber = (v: string) => (v.trim() === '' ? Number.NaN : Number(v));
const numValue = (n: number) => (Number.isFinite(n) ? n : '');

/** Create, revise or edit an estimate: catalogue-priced lines, discount, tax, validity and a live total. */
export function EstimateEditorModal({ open, onClose, serviceOrderId, estimate, base, subtitle, onSaved }: Props) {
  const { can } = useAuth();
  const toast = useToast();
  const [lines, setLines] = useState<DraftLine[]>([]);
  const [discount, setDiscount] = useState('');
  const [taxRateId, setTaxRateId] = useState('');
  const [taxTouched, setTaxTouched] = useState(false);
  const [validUntil, setValidUntil] = useState('');
  const [notes, setNotes] = useState('');
  const [error, setError] = useState<string | null>(null);
  const today = dateAfterDays(0);

  useEffect(() => {
    if (!open) return;
    const source = estimate ?? base ?? null;
    setLines(source ? draftLinesFromItems(source.items) : []);
    setDiscount(source && source.discount > 0 ? String(source.discount) : '');
    // A revision gets a fresh validity; an edited draft keeps its own.
    setValidUntil(estimate?.validUntil ? toDateInput(estimate.validUntil) : '');
    setNotes(source?.notes ?? '');
    setTaxRateId('');
    setTaxTouched(false);
    setError(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, estimate?.id, base?.id]);

  const { rows: taxRates, loading: taxLoading } = useList<TaxRateRef>(open && can('billing.read') ? '/tax-rates' : null, {
    isActive: true,
    limit: 100,
  });

  useEffect(() => {
    if (!open || taxTouched || taxRates.length === 0) return;
    if (estimate) setTaxRateId(findTaxRateId(taxRates, estimate.taxRate));
    else if (base) setTaxRateId(findTaxRateId(taxRates, base.taxRate) || defaultTaxRateId(taxRates));
    else setTaxRateId(defaultTaxRateId(taxRates));
  }, [open, taxRates, taxTouched, estimate, base]);

  const selectedRate = taxRates.find((r) => r.id === taxRateId);
  const effectiveRate =
    selectedRate?.rate ?? (estimate ? estimate.taxRate : (taxRates.find((r) => r.isDefault)?.rate ?? 0));
  const discountNum = discount.trim() === '' ? 0 : Number(discount);
  const totals = useMemo(
    () => previewTotals(lines, Number.isFinite(discountNum) ? discountNum : 0, effectiveRate),
    [lines, discountNum, effectiveRate],
  );

  const update = (key: string, patch: Partial<DraftLine>) =>
    setLines((all) => all.map((l) => (l.key === key ? { ...l, ...patch } : l)));
  const changeType = (line: DraftLine, type: LineItemType) =>
    update(line.key, {
      type,
      partId: undefined,
      labourRateId: undefined,
      packageId: undefined,
      quantity: type === 'PART' && Number.isFinite(line.quantity) ? Math.max(1, Math.round(line.quantity)) : line.quantity,
    });

  const save = useMutation(
    async (send: boolean) => {
      const items = toItemsPayload(lines);
      const validity = validUntil ? { validUntil: validUntilPayload(validUntil) } : {};
      const tax = taxRateId ? { taxRateId } : {};
      const saved = estimate
        ? await api.patch<Estimate>(`/estimates/${estimate.id}`, {
            items,
            discount: discountNum,
            ...tax,
            ...validity,
            notes: notes.trim(),
          })
        : await api.post<Estimate>('/estimates', {
            serviceOrderId,
            items,
            ...(discountNum > 0 ? { discount: discountNum } : {}),
            ...tax,
            ...validity,
            ...(notes.trim() ? { notes: notes.trim() } : {}),
          });
      if (!send) return { estimate: saved, sent: false, sendError: null as string | null };
      try {
        const sent = await api.post<Estimate>(`/estimates/${saved.id}/send`);
        return { estimate: sent, sent: true, sendError: null as string | null };
      } catch (e) {
        return { estimate: saved, sent: false, sendError: e instanceof Error ? e.message : 'Could not send the estimate' };
      }
    },
    {
      success: (r) =>
        r.sent ? `Estimate ${r.estimate.estimateNumber} sent to the customer` : `Estimate ${r.estimate.estimateNumber} saved`,
      onSuccess: (r) => {
        if (r.sendError) toast.error(`Saved as a draft but not sent: ${r.sendError}`);
        onSaved(r.estimate, r.sent);
      },
    },
  );

  const submit = (send: boolean) => {
    const problem =
      validateLines(lines) ??
      (!Number.isFinite(discountNum) || discountNum < 0 ? 'The discount must be zero or more.' : null) ??
      (validUntil && validUntil < today ? 'The validity date cannot be in the past.' : null) ??
      (estimate?.validUntil && !validUntil ? 'Keep a validity date on this estimate.' : null);
    setError(problem);
    if (!problem) void save.run(send);
  };

  const title = estimate ? `Edit ${estimate.estimateNumber}` : base ? 'Revise estimate' : 'New estimate';

  return (
    <Modal
      open={open}
      onClose={onClose}
      size="xl"
      title={title}
      description={subtitle}
      footer={
        <>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button variant="secondary" icon={Save} loading={save.loading} onClick={() => submit(false)}>
            {estimate ? 'Save changes' : 'Save draft'}
          </Button>
          <Button icon={Send} loading={save.loading} onClick={() => submit(true)}>
            Save &amp; send
          </Button>
        </>
      }
    >
      <div className="space-y-6">
        {base && !estimate && (
          <p className="rounded-xl bg-sky-50 px-4 py-3 text-sm text-sky-800 ring-1 ring-sky-200/70">
            Lines are copied from {base.estimateNumber}. Saving creates a new estimate and marks any open one as superseded.
          </p>
        )}

        <section aria-label="Line items" className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-semibold text-slate-900">Line items</h3>
            <div className="flex flex-wrap gap-2">
              {ADD_BUTTONS.map((b) => (
                <Button
                  key={b.type}
                  size="sm"
                  variant="outline"
                  icon={b.icon}
                  onClick={() => setLines((all) => [...all, blankLine(b.type)])}
                >
                  {b.label}
                </Button>
              ))}
            </div>
          </div>

          {lines.length === 0 ? (
            <div className="flex flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-slate-300 bg-slate-50/60 px-6 py-10 text-center">
              <Plus className="h-5 w-5 text-slate-400" aria-hidden />
              <p className="text-sm font-medium text-slate-700">No lines yet</p>
              <p className="max-w-sm text-xs text-slate-500">
                Add labour from the rate card, parts from stock, a service package or a custom line. Prices fill in from
                the catalogue and can be adjusted.
              </p>
            </div>
          ) : (
            <ol className="space-y-3">
              {lines.map((line, index) => (
                <li key={line.key} className="rounded-xl border border-slate-200 bg-white p-3 shadow-sm sm:p-4">
                  <div className="mb-3 flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">Line {index + 1}</span>
                    <IconButton
                      icon={Trash2}
                      size="sm"
                      label={`Remove line ${index + 1}`}
                      onClick={() => setLines((all) => all.filter((l) => l.key !== line.key))}
                    />
                  </div>
                  <div className="grid grid-cols-12 gap-3">
                    <Select
                      containerClassName="col-span-12 sm:col-span-4 lg:col-span-3"
                      label="Type"
                      value={line.type}
                      options={TYPE_OPTIONS}
                      onChange={(e) => changeType(line, e.target.value as LineItemType)}
                    />
                    <div className="col-span-12 sm:col-span-8 lg:col-span-9">
                      {line.type === 'PART' && (
                        <SearchSelect<PartRef>
                          label="Part"
                          required
                          path="/parts"
                          query={{ isAvailable: true }}
                          value={line.partId ?? ''}
                          selectedLabel={line.description}
                          onChange={(id, part) =>
                            update(
                              line.key,
                              part
                                ? { partId: id, description: `${part.partName} (${part.partCode})`, unitPrice: part.partPrice }
                                : { partId: undefined },
                            )
                          }
                          optionLabel={(p) => `${p.partName} (${p.partCode})`}
                          optionMeta={(p) => `${money(p.partPrice)} · ${num(p.availableStock)} in stock`}
                          placeholder="Search parts by name, code or brand"
                        />
                      )}
                      {line.type === 'LABOUR' && (
                        <SearchSelect<LabourRateRef>
                          label="Labour rate (optional)"
                          path="/labour-rates"
                          query={{ isActive: true }}
                          value={line.labourRateId ?? ''}
                          selectedLabel={line.description}
                          onChange={(id, rate) =>
                            update(
                              line.key,
                              rate ? { labourRateId: id, description: rate.name, unitPrice: rate.amount } : { labourRateId: undefined },
                            )
                          }
                          optionLabel={(r) => `${r.name} (${r.code})`}
                          optionMeta={(r) => `${money(r.amount)} ${r.rateType === 'HOURLY' ? 'per hour' : 'flat'}`}
                          placeholder="Pick from the labour rate card or type a custom line below"
                        />
                      )}
                      {line.type === 'PACKAGE' && (
                        <SearchSelect<ServicePackageRef>
                          label="Service package (optional)"
                          path="/service-packages"
                          query={{ isActive: true }}
                          value={line.packageId ?? ''}
                          selectedLabel={line.description}
                          onChange={(id, pkg) =>
                            update(
                              line.key,
                              pkg ? { packageId: id, description: pkg.name, unitPrice: pkg.labourCharge } : { packageId: undefined },
                            )
                          }
                          optionLabel={(p) => `${p.name} (${p.code})`}
                          optionMeta={(p) =>
                            `${money(p.labourCharge)}${p.estimatedMinutes ? ` · ${num(p.estimatedMinutes)} min` : ''}`
                          }
                          placeholder="Search service packages"
                        />
                      )}
                      {line.type === 'OTHER' && (
                        <p className="flex h-full items-end pb-2.5 text-xs text-slate-500">
                          A custom charge, e.g. towing, consumables or sublet work.
                        </p>
                      )}
                    </div>
                    <Input
                      containerClassName="col-span-12 lg:col-span-5"
                      label="Description"
                      required
                      maxLength={200}
                      value={line.description}
                      onChange={(e) => update(line.key, { description: e.target.value })}
                      placeholder="What the customer is paying for"
                    />
                    <Input
                      containerClassName="col-span-4 lg:col-span-2"
                      label={line.type === 'LABOUR' ? 'Qty / hours' : 'Qty'}
                      type="number"
                      inputMode="decimal"
                      min={line.type === 'PART' ? 1 : 0.01}
                      step={line.type === 'PART' ? 1 : 0.01}
                      value={numValue(line.quantity)}
                      onChange={(e) => update(line.key, { quantity: toNumber(e.target.value) })}
                    />
                    <Input
                      containerClassName="col-span-4 lg:col-span-3"
                      label="Unit price (₹)"
                      type="number"
                      inputMode="decimal"
                      min={0}
                      step={0.01}
                      value={numValue(line.unitPrice)}
                      onChange={(e) => update(line.key, { unitPrice: toNumber(e.target.value) })}
                    />
                    <div className="col-span-4 flex flex-col gap-1.5 lg:col-span-2">
                      <span className="text-sm font-medium text-slate-700">Amount</span>
                      <span className="flex h-10 items-center justify-end rounded-xl bg-slate-50 px-3 text-sm font-semibold tabular-nums text-slate-900">
                        {money(lineAmount(line.quantity, line.unitPrice))}
                      </span>
                    </div>
                  </div>
                </li>
              ))}
            </ol>
          )}
        </section>

        <section aria-label="Pricing and validity" className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          <div className="space-y-4">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <Input
                label="Discount (₹)"
                type="number"
                inputMode="decimal"
                min={0}
                step={0.01}
                value={discount}
                onChange={(e) => setDiscount(e.target.value)}
                hint="Flat amount, applied before tax"
              />
              {can('billing.read') && (
                <Select
                  label="Tax rate"
                  value={taxRateId}
                  disabled={taxLoading && taxRates.length === 0}
                  onChange={(e) => {
                    setTaxTouched(true);
                    setTaxRateId(e.target.value);
                  }}
                  placeholder={estimate ? `Keep current rate (${num(estimate.taxRate)}%)` : 'Workshop default'}
                  options={taxRates.map((r) => ({
                    value: r.id,
                    label: `${r.name} (${num(r.rate)}%)${r.isDefault ? ' · default' : ''}`,
                  }))}
                />
              )}
            </div>
            <div className="space-y-2">
              <Input
                label="Valid until"
                type="date"
                min={today}
                value={validUntil}
                onChange={(e) => setValidUntil(e.target.value)}
                hint="An estimate cannot be sent or approved after this date."
              />
              <div className="flex flex-wrap gap-2" aria-label="Quick validity">
                {[7, 15, 30].map((days) => (
                  <button
                    key={days}
                    type="button"
                    onClick={() => setValidUntil(dateAfterDays(days))}
                    className="rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-600 transition hover:border-brand-300 hover:bg-brand-50 hover:text-brand-700"
                  >
                    {days} days
                  </button>
                ))}
                {!estimate?.validUntil && validUntil && (
                  <button
                    type="button"
                    onClick={() => setValidUntil('')}
                    className="rounded-lg px-2.5 py-1 text-xs font-medium text-slate-500 hover:bg-slate-100"
                  >
                    No expiry
                  </button>
                )}
              </div>
            </div>
            <Textarea
              label="Notes for the customer"
              rows={3}
              maxLength={1000}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="e.g. Rear brake pads at 20% — recommended within 1,000 km"
            />
          </div>
          <div className="rounded-2xl bg-slate-50 p-5 ring-1 ring-slate-200/70">
            <p className="mb-3 text-xs font-semibold uppercase tracking-wide text-slate-500">Estimate total</p>
            <TotalsBlock totals={totals} className="max-w-none" />
            {Number.isFinite(discountNum) && discountNum > totals.subtotal && totals.subtotal > 0 && (
              <p className="mt-3 text-xs text-amber-700">The discount is capped at the subtotal.</p>
            )}
            <p className="mt-4 text-xs text-slate-500">
              Final figures are calculated by the server when you save, using the same rules.
            </p>
          </div>
        </section>

        {error && (
          <p className="flex items-start gap-2 rounded-xl bg-rose-50 px-4 py-3 text-sm text-rose-700 ring-1 ring-rose-200" role="alert">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
            {error}
          </p>
        )}
      </div>
    </Modal>
  );
}
