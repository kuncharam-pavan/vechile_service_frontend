import { useEffect, useState, type FormEvent } from 'react';
import { PackageMinus, PackagePlus } from 'lucide-react';
import { Button, Input, Modal, Textarea } from '../../../components/ui';
import { api } from '../../../lib/api';
import { useMutation } from '../../../lib/hooks';
import type { Part } from '../types';
import { validateAdjustment } from '../utils';

interface Props {
  part: Part | null;
  onClose: () => void;
  onAdjusted: () => void;
}

const REASONS = ['Physical count correction', 'Damaged / expired', 'Returned to supplier', 'Found in storage', 'Opening balance'];

/** Manual stock correction recorded as an ADJUSTMENT movement in the ledger. */
export function AdjustStockModal({ part, onClose, onAdjusted }: Props) {
  const [direction, setDirection] = useState<'in' | 'out'>('in');
  const [quantity, setQuantity] = useState('1');
  const [note, setNote] = useState('');
  const [error, setError] = useState<string>();

  useEffect(() => {
    if (part) {
      setDirection('in');
      setQuantity('1');
      setNote('');
      setError(undefined);
    }
  }, [part]);

  const adjust = useMutation(
    (id: string, body: { quantity: number; note: string }) => api.post<Part>(`/parts/${id}/adjust-stock`, body),
    { success: 'Stock updated' },
  );

  if (!part) return null;

  const qty = Number(quantity);
  const newBalance = Number.isFinite(qty) ? part.availableStock + (direction === 'in' ? qty : -qty) : part.availableStock;

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const problem = validateAdjustment(direction, qty, note, part.availableStock);
    setError(problem);
    if (problem) return;
    const result = await adjust.run(part.id, { quantity: direction === 'in' ? qty : -qty, note: note.trim() });
    if (result) {
      onAdjusted();
      onClose();
    }
  };

  return (
    <Modal
      open
      onClose={onClose}
      title="Adjust stock"
      description={`${part.partName} · ${part.partCode}`}
      size="sm"
      footer={
        <>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" form="adjust-stock-form" loading={adjust.loading}>
            Save adjustment
          </Button>
        </>
      }
    >
      <form id="adjust-stock-form" onSubmit={submit} className="space-y-4">
        <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label="Adjustment direction">
          {(
            [
              { id: 'in', label: 'Add stock', icon: PackagePlus },
              { id: 'out', label: 'Remove stock', icon: PackageMinus },
            ] as const
          ).map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              type="button"
              role="radio"
              aria-checked={direction === id}
              onClick={() => setDirection(id)}
              className={`flex items-center justify-center gap-2 rounded-xl border px-3 py-2.5 text-sm font-medium transition ${
                direction === id
                  ? id === 'in'
                    ? 'border-emerald-300 bg-emerald-50 text-emerald-700'
                    : 'border-rose-300 bg-rose-50 text-rose-700'
                  : 'border-slate-200 text-slate-600 hover:bg-slate-50'
              }`}
            >
              <Icon size={16} aria-hidden /> {label}
            </button>
          ))}
        </div>

        <Input
          label="Quantity"
          type="number"
          min={1}
          step={1}
          required
          value={quantity}
          onChange={(e) => setQuantity(e.target.value)}
        />

        <div className="rounded-xl bg-slate-50 px-4 py-3 text-sm">
          <div className="flex justify-between text-slate-600">
            <span>Current stock</span>
            <span className="tabular-nums">{part.availableStock}</span>
          </div>
          <div className="mt-1 flex justify-between font-semibold text-slate-900">
            <span>After adjustment</span>
            <span className={`tabular-nums ${newBalance < 0 ? 'text-rose-600' : ''}`}>{newBalance}</span>
          </div>
        </div>

        <div className="space-y-2">
          <Textarea
            label="Reason"
            required
            rows={2}
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="Why is stock being adjusted?"
          />
          <div className="flex flex-wrap gap-1.5">
            {REASONS.map((r) => (
              <button
                key={r}
                type="button"
                onClick={() => setNote(r)}
                className="rounded-full border border-slate-200 px-2.5 py-1 text-xs text-slate-600 transition hover:border-brand-300 hover:text-brand-700"
              >
                {r}
              </button>
            ))}
          </div>
        </div>

        {error && (
          <p className="rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-700" role="alert">
            {error}
          </p>
        )}
      </form>
    </Modal>
  );
}
