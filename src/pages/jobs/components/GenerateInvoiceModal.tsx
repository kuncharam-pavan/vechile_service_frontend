import { useEffect, useState } from 'react';
import { BadgePercent, Receipt } from 'lucide-react';
import { api, ApiError } from '../../../lib/api';
import { useList, useMutation } from '../../../lib/hooks';
import { money, num } from '../../../lib/format';
import { Button, Input, Modal, Select, Textarea, cx } from '../../../components/ui';
import type { InvoiceSummary, TaxRateRef } from '../types';

type DiscountMode = 'none' | 'code' | 'manual';

interface Props {
  job: { id: string; orderNumber: string; totals?: { labour: number; parts: number; total: number } } | null;
  onClose: () => void;
  onDone: (invoice: InvoiceSummary) => void;
}

/** Builds the draft invoice for a completed job (POST /invoices/generate). */
export function GenerateInvoiceModal({ job, onClose, onDone }: Props) {
  const [mode, setMode] = useState<DiscountMode>('none');
  const [code, setCode] = useState('');
  const [amount, setAmount] = useState('');
  const [taxRateId, setTaxRateId] = useState('');
  const [notes, setNotes] = useState('');
  const [error, setError] = useState<string | undefined>();
  const [codeCheck, setCodeCheck] = useState<{ ok: boolean; message: string } | null>(null);
  const [checking, setChecking] = useState(false);

  const { rows: taxRates } = useList<TaxRateRef>(job ? '/tax-rates' : null, { isActive: true, limit: 100 });

  useEffect(() => {
    setMode('none');
    setCode('');
    setAmount('');
    setNotes('');
    setError(undefined);
    setCodeCheck(null);
    setTaxRateId('');
  }, [job?.id]);

  useEffect(() => {
    if (!taxRateId && taxRates.length > 0) setTaxRateId(taxRates.find((r) => r.isDefault)?.id ?? '');
  }, [taxRates, taxRateId]);

  const generate = useMutation(
    (body: Record<string, unknown>) => api.post<InvoiceSummary>('/invoices/generate', body),
    {
      success: (inv) => `Draft invoice ${inv.invoiceNumber} created`,
      onSuccess: (inv) => {
        onClose();
        onDone(inv);
      },
    },
  );

  const checkCode = async () => {
    if (!code.trim()) return;
    setChecking(true);
    try {
      const res = await api.get<{ amount: number; discount: { name: string } }>('/discounts/validate', {
        code: code.trim(),
        amount: job?.totals?.total ?? 0,
      });
      setCodeCheck({ ok: true, message: `${res.discount.name}: saves ${money(res.amount)} on this job` });
    } catch (e) {
      setCodeCheck({ ok: false, message: e instanceof ApiError || e instanceof Error ? e.message : 'Code not valid' });
    } finally {
      setChecking(false);
    }
  };

  const submit = () => {
    if (!job) return;
    const manual = amount.trim() === '' ? Number.NaN : Number(amount);
    if (mode === 'code' && !code.trim()) return setError('Enter the discount code');
    if (mode === 'manual' && (!Number.isFinite(manual) || manual < 0)) return setError('Enter a discount amount of zero or more');
    setError(undefined);
    void generate.run({
      serviceOrderId: job.id,
      ...(mode === 'code' ? { discountCode: code.trim().toUpperCase() } : {}),
      ...(mode === 'manual' ? { discount: manual } : {}),
      ...(taxRateId ? { taxRateId } : {}),
      ...(notes.trim() ? { notes: notes.trim() } : {}),
    });
  };

  const modes: { id: DiscountMode; label: string }[] = [
    { id: 'none', label: 'No discount' },
    { id: 'code', label: 'Discount code' },
    { id: 'manual', label: 'Manual amount' },
  ];

  return (
    <Modal
      open={Boolean(job)}
      onClose={onClose}
      title="Generate invoice"
      description={job ? `${job.orderNumber} — lines come from the job's labour and parts used` : undefined}
      footer={
        <>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button icon={Receipt} loading={generate.loading} onClick={submit}>
            Create draft invoice
          </Button>
        </>
      }
    >
      <div className="space-y-5">
        {job?.totals && (
          <dl className="grid grid-cols-3 gap-3 rounded-xl bg-slate-50 p-4 text-sm ring-1 ring-slate-200/70">
            <div>
              <dt className="text-xs text-slate-500">Labour</dt>
              <dd className="font-semibold tabular-nums text-slate-900">{money(job.totals.labour)}</dd>
            </div>
            <div>
              <dt className="text-xs text-slate-500">Parts</dt>
              <dd className="font-semibold tabular-nums text-slate-900">{money(job.totals.parts)}</dd>
            </div>
            <div>
              <dt className="text-xs text-slate-500">Before tax</dt>
              <dd className="font-semibold tabular-nums text-slate-900">{money(job.totals.total)}</dd>
            </div>
          </dl>
        )}

        <fieldset className="space-y-3">
          <legend className="mb-2 text-sm font-medium text-slate-700">Discount</legend>
          <div className="inline-flex rounded-xl bg-slate-100 p-1" role="radiogroup" aria-label="Discount type">
            {modes.map((m) => (
              <button
                key={m.id}
                type="button"
                role="radio"
                aria-checked={mode === m.id}
                onClick={() => {
                  setMode(m.id);
                  setError(undefined);
                }}
                className={cx(
                  'rounded-lg px-3 py-1.5 text-sm font-medium transition',
                  mode === m.id ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500 hover:text-slate-700',
                )}
              >
                {m.label}
              </button>
            ))}
          </div>
          {mode === 'code' && (
            <div className="space-y-2">
              <div className="flex items-end gap-2">
                <Input
                  containerClassName="flex-1"
                  label="Code"
                  value={code}
                  maxLength={20}
                  onChange={(e) => {
                    setCode(e.target.value.toUpperCase());
                    setCodeCheck(null);
                  }}
                  placeholder="e.g. MONSOON10"
                  leading={<BadgePercent className="h-4 w-4" />}
                />
                <Button variant="outline" loading={checking} disabled={!code.trim()} onClick={checkCode}>
                  Check
                </Button>
              </div>
              {codeCheck && (
                <p className={cx('text-xs font-medium', codeCheck.ok ? 'text-emerald-700' : 'text-rose-600')} role="status">
                  {codeCheck.message}
                </p>
              )}
            </div>
          )}
          {mode === 'manual' && (
            <Input
              label="Discount amount (₹)"
              type="number"
              min={0}
              step={0.01}
              inputMode="decimal"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              hint="Flat amount, applied before tax"
            />
          )}
        </fieldset>

        <Select
          label="Tax rate"
          value={taxRateId}
          onChange={(e) => setTaxRateId(e.target.value)}
          placeholder="Workshop default"
          options={taxRates.map((r) => ({ value: r.id, label: `${r.name} (${num(r.rate)}%)${r.isDefault ? ' · default' : ''}` }))}
        />
        <Textarea
          label="Invoice notes (optional)"
          rows={2}
          maxLength={1000}
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
        />
        {error && (
          <p className="text-sm font-medium text-rose-600" role="alert">
            {error}
          </p>
        )}
        <p className="text-xs text-slate-500">
          The invoice is created as a draft. Issue it from the invoice page to mark the vehicle ready for delivery.
        </p>
      </div>
    </Modal>
  );
}
