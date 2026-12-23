import { useState, type FormEvent } from 'react';
import { IndianRupee, Undo2 } from 'lucide-react';
import { Button, Input, Modal, Textarea } from '../../../components/ui';
import { api } from '../../../lib/api';
import { useMutation } from '../../../lib/hooks';
import { dateTime, money } from '../../../lib/format';
import type { PaymentMethod, RefundRow } from '../types';
import { PAYMENT_METHOD_LABEL, round2, validateRefund } from '../utils';

export interface RefundTarget {
  id: string;
  paymentNumber?: string | null;
  amount: number;
  refundedAmount: number;
  refundable: number;
  method: PaymentMethod;
  paidAt?: string | null;
  invoiceNumber?: string;
}

interface Props {
  payment: RefundTarget | null;
  onClose: () => void;
  onRefunded: (refund: RefundRow) => void;
}

/** Refunds part or all of a completed payment (POST /payments/:id/refund). */
export function RefundModal({ payment, onClose, onRefunded }: Props) {
  return (
    <Modal
      open={payment !== null}
      onClose={onClose}
      title="Refund payment"
      description={
        payment
          ? [payment.paymentNumber, payment.invoiceNumber, PAYMENT_METHOD_LABEL[payment.method]].filter(Boolean).join(' · ')
          : undefined
      }
      size="md"
    >
      {payment && <RefundForm payment={payment} onCancel={onClose} onRefunded={onRefunded} />}
    </Modal>
  );
}

function RefundForm({ payment, onCancel, onRefunded }: { payment: RefundTarget; onCancel: () => void; onRefunded: Props['onRefunded'] }) {
  const [amount, setAmount] = useState(String(payment.refundable));
  const [reason, setReason] = useState('');
  const [errors, setErrors] = useState<{ amount?: string; reason?: string }>({});

  const refund = useMutation(
    (body: { amount: number; reason: string }) => api.post<RefundRow>(`/payments/${payment.id}/refund`, body),
    { success: (r) => `${money(r.amount)} refunded`, onSuccess: onRefunded },
  );

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const next = validateRefund(amount, reason, payment.refundable);
    setErrors(next);
    if (next.amount || next.reason) return;
    await refund.run({ amount: round2(Number(amount)), reason: reason.trim() });
  };

  return (
    <form onSubmit={submit} className="space-y-4" noValidate>
      <dl className="grid grid-cols-3 gap-3 rounded-xl bg-slate-50 p-4 text-sm ring-1 ring-slate-200/70">
        <div>
          <dt className="text-xs text-slate-500">Paid</dt>
          <dd className="font-medium tabular-nums text-slate-900">{money(payment.amount)}</dd>
        </div>
        <div>
          <dt className="text-xs text-slate-500">Already refunded</dt>
          <dd className="font-medium tabular-nums text-slate-900">{money(payment.refundedAmount)}</dd>
        </div>
        <div>
          <dt className="text-xs text-slate-500">Refundable</dt>
          <dd className="font-semibold tabular-nums text-emerald-700">{money(payment.refundable)}</dd>
        </div>
        {payment.paidAt && <p className="col-span-3 text-xs text-slate-500">Received {dateTime(payment.paidAt)}</p>}
      </dl>

      <Input
        label="Refund amount (₹)"
        required
        type="number"
        inputMode="decimal"
        min={0.01}
        max={payment.refundable}
        step={0.01}
        leading={<IndianRupee size={15} />}
        value={amount}
        error={errors.amount}
        onChange={(e) => setAmount(e.target.value)}
      />
      <Textarea
        label="Reason"
        required
        rows={3}
        maxLength={500}
        value={reason}
        error={errors.reason}
        onChange={(e) => setReason(e.target.value)}
        placeholder="e.g. Part returned unused, duplicate charge"
        hint="Shared with the customer in the refund notification and kept in the audit log."
      />

      <div className="flex flex-wrap justify-end gap-2 border-t border-slate-100 pt-4">
        <Button variant="outline" onClick={onCancel}>
          Cancel
        </Button>
        <Button type="submit" variant="danger" icon={Undo2} loading={refund.loading}>
          Refund {Number(amount) > 0 ? money(round2(Number(amount))) : ''}
        </Button>
      </div>
    </form>
  );
}
