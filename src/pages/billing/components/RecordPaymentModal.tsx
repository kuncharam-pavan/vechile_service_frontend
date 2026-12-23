import { useState, type FormEvent } from 'react';
import { IndianRupee, ShieldCheck, Wallet } from 'lucide-react';
import { Button, Input, Modal, Select, Textarea } from '../../../components/ui';
import { api } from '../../../lib/api';
import { useMutation } from '../../../lib/hooks';
import { money, newIdempotencyKey } from '../../../lib/format';
import type { PaymentMethod, PaymentRow } from '../types';
import { needsReference, PAYMENT_METHOD_OPTIONS, round2, validatePaymentAmount } from '../utils';

interface Props {
  open: boolean;
  onClose: () => void;
  invoice: { id: string; invoiceNumber: string; balance: number; customerName?: string };
  onRecorded: (payment: PaymentRow) => void;
}

/** Records a payment against an issued invoice (POST /payments). */
export function RecordPaymentModal({ open, onClose, invoice, onRecorded }: Props) {
  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Record payment"
      description={`${invoice.invoiceNumber}${invoice.customerName ? ` · ${invoice.customerName}` : ''}`}
      size="md"
    >
      {open && <PaymentForm invoice={invoice} onCancel={onClose} onRecorded={onRecorded} />}
    </Modal>
  );
}

function PaymentForm({ invoice, onCancel, onRecorded }: Omit<Props, 'open' | 'onClose'> & { onCancel: () => void }) {
  // One key per opening of the dialog: retrying after a timeout or a lost
  // response returns the payment already recorded instead of charging twice.
  const [idempotencyKey] = useState(newIdempotencyKey);
  const [amount, setAmount] = useState(invoice.balance > 0 ? String(invoice.balance) : '');
  const [method, setMethod] = useState<PaymentMethod>('CASH');
  const [transactionId, setTransactionId] = useState('');
  const [notes, setNotes] = useState('');
  const [errors, setErrors] = useState<{ amount?: string; transactionId?: string }>({});

  const record = useMutation(
    (body: Record<string, unknown>) => api.post<PaymentRow>('/payments', body),
    {
      success: (p) => `${money(p.amount)} recorded${p.paymentNumber ? ` (${p.paymentNumber})` : ''}`,
      onSuccess: onRecorded,
    },
  );

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const next: typeof errors = { amount: validatePaymentAmount(amount, invoice.balance) };
    if (transactionId.trim().length > 100) next.transactionId = 'Keep the reference under 100 characters.';
    setErrors(next);
    if (next.amount || next.transactionId) return;
    await record.run({
      invoiceId: invoice.id,
      amount: round2(Number(amount)),
      method,
      idempotencyKey,
      ...(transactionId.trim() && { transactionId: transactionId.trim() }),
      ...(notes.trim() && { notes: notes.trim() }),
    });
  };

  return (
    <form onSubmit={submit} className="space-y-4" noValidate>
      <div className="flex items-center justify-between rounded-xl bg-slate-50 px-4 py-3 text-sm ring-1 ring-slate-200/70">
        <span className="flex items-center gap-2 text-slate-600">
          <Wallet size={16} aria-hidden /> Balance due
        </span>
        <span className="text-base font-semibold tabular-nums text-slate-900">{money(invoice.balance)}</span>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <Input
          label="Amount received (₹)"
          required
          type="number"
          inputMode="decimal"
          min={0.01}
          max={invoice.balance}
          step={0.01}
          leading={<IndianRupee size={15} />}
          value={amount}
          error={errors.amount}
          onChange={(e) => setAmount(e.target.value)}
        />
        <Select
          label="Method"
          required
          options={PAYMENT_METHOD_OPTIONS}
          value={method}
          onChange={(e) => setMethod(e.target.value as PaymentMethod)}
        />
      </div>
      {Number(amount) > 0 && Number(amount) < invoice.balance && !errors.amount && (
        <p className="text-xs text-slate-500">
          Part payment — {money(round2(invoice.balance - Number(amount)))} will remain due.
        </p>
      )}

      <Input
        label="Transaction / reference ID"
        value={transactionId}
        maxLength={100}
        error={errors.transactionId}
        hint={needsReference(method) ? 'UPI reference, card slip or bank UTR number. Each reference can be recorded only once.' : 'Optional.'}
        onChange={(e) => setTransactionId(e.target.value)}
      />
      <Textarea label="Notes" rows={2} maxLength={500} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Optional" />

      <p className="flex items-start gap-2 text-xs text-slate-500">
        <ShieldCheck size={14} className="mt-0.5 shrink-0 text-emerald-600" aria-hidden />
        Safe to retry: submitting again from this dialog never records the payment twice.
      </p>

      <div className="flex flex-wrap justify-end gap-2 border-t border-slate-100 pt-4">
        <Button variant="outline" onClick={onCancel}>
          Cancel
        </Button>
        <Button type="submit" variant="success" icon={IndianRupee} loading={record.loading}>
          Record payment
        </Button>
      </div>
    </form>
  );
}
