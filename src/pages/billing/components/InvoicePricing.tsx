import { useCallback, useMemo, useState } from 'react';
import { BadgePercent, CheckCircle2, IndianRupee, Loader2, XCircle } from 'lucide-react';
import { Button, Input, Select, Textarea, cx } from '../../../components/ui';
import { api, ApiError } from '../../../lib/api';
import { useList } from '../../../lib/hooks';
import { money } from '../../../lib/format';
import type { DiscountValidation, TaxRate } from '../types';
import {
  discountLabel,
  normaliseDiscountCode,
  parseAmount,
  percent,
  previewTotals,
  round2,
  validateManualDiscount,
  type PreviewTotals,
} from '../utils';

export type DiscountMode = 'none' | 'code' | 'manual';

type CodeCheck =
  | { status: 'idle' }
  | { status: 'checking'; code: string }
  | { status: 'valid'; code: string; amount: number; label: string }
  | { status: 'invalid'; code: string; message: string };

export interface PricingInitial {
  mode: DiscountMode;
  code: string;
  manual: string;
  notes: string;
  /** Edit only: the invoice's current tax rate and code discount amount. */
  currentRate?: number;
  currentCodeAmount?: number;
  currentCodeLabel?: string;
}

export const blankPricing = (): PricingInitial => ({ mode: 'none', code: '', manual: '', notes: '' });

/**
 * State for pricing an invoice: discount (code or manual flat amount), tax rate
 * and notes, with a live preview of what the server will compute.
 */
export function useInvoicePricing(kind: 'generate' | 'edit', subtotal: number | null, initial: PricingInitial) {
  const [mode, setMode] = useState<DiscountMode>(initial.mode);
  const [code, setCodeRaw] = useState(initial.code);
  const [manual, setManual] = useState(initial.manual);
  const [taxRateId, setTaxRateId] = useState('');
  const [notes, setNotes] = useState(initial.notes);
  const [errors, setErrors] = useState<{ code?: string; manual?: string; notes?: string }>({});
  const [check, setCheck] = useState<CodeCheck>(() =>
    initial.mode === 'code' && initial.code
      ? {
          status: 'valid',
          code: initial.code,
          amount: initial.currentCodeAmount ?? 0,
          label: initial.currentCodeLabel ?? 'Applied to this invoice',
        }
      : { status: 'idle' },
  );

  const taxList = useList<TaxRate>('/tax-rates', { isActive: true, limit: 100 });
  const taxRates = taxList.rows;
  const defaultRate = taxRates.find((t) => t.isDefault) ?? null;

  const setCode = (value: string) => {
    setCodeRaw(value);
    setErrors((e) => ({ ...e, code: undefined }));
    const normalised = normaliseDiscountCode(value);
    setCheck((c) => (c.status !== 'idle' && 'code' in c && c.code === normalised ? c : { status: 'idle' }));
  };

  const applyCode = useCallback(async (): Promise<CodeCheck> => {
    const normalised = normaliseDiscountCode(code);
    if (!normalised) {
      const result: CodeCheck = { status: 'invalid', code: '', message: 'Enter a discount code.' };
      setCheck(result);
      return result;
    }
    setCheck({ status: 'checking', code: normalised });
    try {
      const res = await api.get<DiscountValidation>('/discounts/validate', {
        code: normalised,
        amount: subtotal !== null ? round2(subtotal) : undefined,
      });
      const result: CodeCheck = {
        status: 'valid',
        code: normalised,
        amount: res.amount,
        label: `${res.discount.name} · ${discountLabel(res.discount)}`,
      };
      setCheck(result);
      return result;
    } catch (e) {
      const message = e instanceof ApiError ? e.message : 'Could not check this code.';
      const result: CodeCheck = { status: 'invalid', code: normalised, message };
      setCheck(result);
      return result;
    }
  }, [code, subtotal]);

  const selectedRate = taxRates.find((t) => t.id === taxRateId) ?? null;
  const rate = selectedRate
    ? selectedRate.rate
    : kind === 'edit'
      ? (initial.currentRate ?? 0)
      : (defaultRate?.rate ?? 0);

  const codeAmount = check.status === 'valid' && check.code === normaliseDiscountCode(code) ? check.amount : null;
  const manualAmount = parseAmount(manual);
  const discountValue =
    mode === 'none' ? 0 : mode === 'manual' ? (Number.isNaN(manualAmount) ? 0 : manualAmount) : (codeAmount ?? 0);
  const preview: PreviewTotals | null = subtotal === null ? null : previewTotals(subtotal, discountValue, rate);
  const discountKnown = mode !== 'code' || codeAmount !== null;

  const discountDirty =
    mode !== initial.mode ||
    (mode === 'code' && normaliseDiscountCode(code) !== normaliseDiscountCode(initial.code)) ||
    (mode === 'manual' && round2(manualAmount) !== round2(parseAmount(initial.manual)));

  /** Validates and returns the request body fields, or null when something needs fixing. */
  const buildPayload = async (): Promise<Record<string, unknown> | null> => {
    const next: typeof errors = {};
    if (notes.trim().length > 1000) next.notes = 'Keep notes under 1,000 characters.';
    if (mode === 'manual') next.manual = validateManualDiscount(manual, subtotal);
    let codeValue: string | undefined;
    if (mode === 'code' && (kind === 'generate' || discountDirty)) {
      const result = codeAmount !== null ? check : await applyCode();
      if (result.status !== 'valid') next.code = result.status === 'invalid' ? result.message : 'Check the code first.';
      else codeValue = result.code;
    }
    setErrors(next);
    if (next.notes || next.manual || next.code) return null;

    const body: Record<string, unknown> = {};
    if (kind === 'generate' || discountDirty) {
      if (mode === 'code' && codeValue) body.discountCode = codeValue;
      else if (mode === 'manual') body.discount = round2(manualAmount);
      else if (mode === 'none' && kind === 'edit') body.discount = 0;
    }
    if (taxRateId) body.taxRateId = taxRateId;
    const trimmed = notes.trim();
    if (kind === 'generate' ? trimmed !== '' : trimmed !== initial.notes.trim()) body.notes = trimmed;
    return body;
  };

  return {
    kind,
    subtotal,
    mode,
    setMode: (m: DiscountMode) => {
      setMode(m);
      setErrors({});
    },
    code,
    setCode,
    manual,
    setManual: (v: string) => {
      setManual(v);
      setErrors((e) => ({ ...e, manual: undefined }));
    },
    taxRateId,
    setTaxRateId,
    notes,
    setNotes,
    errors,
    check,
    applyCode,
    taxRates,
    taxLoading: taxList.loading,
    defaultRate,
    currentRate: initial.currentRate,
    rate,
    preview,
    discountKnown,
    buildPayload,
  };
}

export type InvoicePricing = ReturnType<typeof useInvoicePricing>;

const MODES: { id: DiscountMode; label: string }[] = [
  { id: 'none', label: 'No discount' },
  { id: 'code', label: 'Discount code' },
  { id: 'manual', label: 'Manual amount' },
];

/** Discount, tax and notes inputs with a live totals preview. */
export function InvoicePricingFields({ pricing }: { pricing: InvoicePricing }) {
  const p = pricing;
  const taxOptions = useMemo(
    () =>
      p.taxRates.map((t) => ({
        value: t.id,
        label: `${t.name} (${percent(t.rate)})${t.isDefault ? ' · default' : ''}`,
      })),
    [p.taxRates],
  );
  const taxPlaceholder =
    p.kind === 'edit'
      ? `Keep current rate (${percent(p.currentRate ?? 0)})`
      : p.defaultRate
        ? `Default — ${p.defaultRate.name} (${percent(p.defaultRate.rate)})`
        : 'No default tax rate (0%)';

  return (
    <div className="space-y-5">
      <fieldset>
        <legend className="mb-2 text-sm font-medium text-slate-700">Discount</legend>
        <div className="grid grid-cols-3 gap-2" role="radiogroup" aria-label="Discount type">
          {MODES.map((m) => (
            <button
              key={m.id}
              type="button"
              role="radio"
              aria-checked={p.mode === m.id}
              onClick={() => p.setMode(m.id)}
              className={cx(
                'rounded-xl border px-3 py-2 text-sm font-medium transition',
                p.mode === m.id
                  ? 'border-brand-300 bg-brand-50 text-brand-700'
                  : 'border-slate-200 text-slate-600 hover:bg-slate-50',
              )}
            >
              {m.label}
            </button>
          ))}
        </div>

        {p.mode === 'code' && (
          <div className="mt-3 space-y-2">
            <div className="flex gap-2">
              <Input
                aria-label="Discount code"
                containerClassName="flex-1"
                className="font-mono uppercase"
                placeholder="e.g. FESTIVE10"
                maxLength={20}
                leading={<BadgePercent size={16} />}
                value={p.code}
                error={p.errors.code}
                onChange={(e) => p.setCode(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    void p.applyCode();
                  }
                }}
              />
              <Button
                variant="secondary"
                onClick={() => void p.applyCode()}
                loading={p.check.status === 'checking'}
                disabled={!p.code.trim() || p.subtotal === null}
              >
                Apply
              </Button>
            </div>
            {p.check.status === 'valid' && (
              <p className="flex items-center gap-2 text-sm text-emerald-700">
                <CheckCircle2 size={16} aria-hidden /> {p.check.label} — saves {money(p.check.amount)}
              </p>
            )}
            {p.check.status === 'invalid' && !p.errors.code && (
              <p className="flex items-center gap-2 text-sm text-rose-600" role="alert">
                <XCircle size={16} aria-hidden /> {p.check.message}
              </p>
            )}
            {p.check.status === 'checking' && (
              <p className="flex items-center gap-2 text-sm text-slate-500">
                <Loader2 size={14} className="animate-spin" aria-hidden /> Checking code…
              </p>
            )}
          </div>
        )}

        {p.mode === 'manual' && (
          <Input
            containerClassName="mt-3"
            aria-label="Discount amount"
            type="number"
            inputMode="decimal"
            min={0.01}
            step={0.01}
            max={p.subtotal ?? undefined}
            leading={<IndianRupee size={15} />}
            placeholder="Flat amount off the subtotal"
            value={p.manual}
            error={p.errors.manual}
            hint="Applied before tax. Cannot exceed the subtotal."
            onChange={(e) => p.setManual(e.target.value)}
          />
        )}
      </fieldset>

      <Select
        label="Tax rate"
        placeholder={p.taxLoading ? 'Loading tax rates…' : taxPlaceholder}
        options={taxOptions}
        value={p.taxRateId}
        onChange={(e) => p.setTaxRateId(e.target.value)}
      />

      <Textarea
        label="Notes on the invoice"
        rows={2}
        maxLength={1000}
        value={p.notes}
        error={p.errors.notes}
        onChange={(e) => p.setNotes(e.target.value)}
        placeholder="Warranty terms, next service advice…"
      />

      {p.preview && (
        <dl className="space-y-1.5 rounded-xl bg-slate-50 p-4 text-sm ring-1 ring-slate-200/70">
          <Row label="Subtotal" value={money(p.preview.subtotal)} />
          <Row label="Discount" value={p.discountKnown ? `− ${money(p.preview.discount)}` : 'Apply the code to see it'} />
          <Row label={`Tax (${percent(p.rate)})`} value={money(p.preview.taxAmount)} />
          <div className="flex items-center justify-between border-t border-slate-200 pt-2 text-base font-semibold text-slate-900">
            <dt>Invoice total</dt>
            <dd className="tabular-nums">{money(p.preview.totalAmount)}</dd>
          </div>
          <p className="pt-1 text-xs text-slate-500">Preview — the server recalculates from the job when you save.</p>
        </dl>
      )}
    </div>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-center justify-between text-slate-600">
      <dt>{label}</dt>
      <dd className="tabular-nums text-slate-900">{value}</dd>
    </div>
  );
}
