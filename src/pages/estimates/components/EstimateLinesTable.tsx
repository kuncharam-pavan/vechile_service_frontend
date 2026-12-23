import { Badge } from '../../../components/ui';
import { money, num } from '../../../lib/format';
import type { Tone } from '../../../lib/format';
import type { LineItemType } from '../../jobs/types';
import { LINE_TYPE_LABEL } from '../utils';

export interface LineRow {
  id?: string;
  type: LineItemType;
  description: string;
  quantity: number;
  unitPrice: number;
  amount: number;
}

export interface TotalsRow {
  subtotal: number;
  discount: number;
  taxRate: number;
  taxAmount: number;
  totalAmount: number;
}

const TYPE_TONE: Record<LineItemType, Tone> = { LABOUR: 'blue', PART: 'violet', PACKAGE: 'orange', OTHER: 'gray' };

export function LineTypeBadge({ type }: { type: LineItemType }) {
  return <Badge tone={TYPE_TONE[type]}>{LINE_TYPE_LABEL[type]}</Badge>;
}

/** Read-only estimate lines with the totals block (screen and print). */
export function EstimateLinesTable({ items, totals }: { items: LineRow[]; totals: TotalsRow }) {
  return (
    <div className="space-y-4">
      <div className="scrollbar-thin overflow-x-auto rounded-xl border border-slate-200/80">
        <table className="min-w-full divide-y divide-slate-100 text-sm">
          <thead className="bg-slate-50/80">
            <tr className="text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
              <th scope="col" className="px-4 py-2.5">
                Item
              </th>
              <th scope="col" className="px-4 py-2.5 text-right">
                Qty
              </th>
              <th scope="col" className="px-4 py-2.5 text-right">
                Unit price
              </th>
              <th scope="col" className="px-4 py-2.5 text-right">
                Amount
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {items.map((it, i) => (
              <tr key={it.id ?? i}>
                <td className="px-4 py-3">
                  <div className="flex min-w-[220px] items-start gap-2">
                    <span className="print:hidden">
                      <LineTypeBadge type={it.type} />
                    </span>
                    <span className="hidden text-xs font-medium uppercase text-slate-500 print:inline">
                      {LINE_TYPE_LABEL[it.type]}
                    </span>
                    <span className="text-slate-800">{it.description}</span>
                  </div>
                </td>
                <td className="whitespace-nowrap px-4 py-3 text-right tabular-nums text-slate-700">{num(it.quantity)}</td>
                <td className="whitespace-nowrap px-4 py-3 text-right tabular-nums text-slate-700">{money(it.unitPrice)}</td>
                <td className="whitespace-nowrap px-4 py-3 text-right font-medium tabular-nums text-slate-900">
                  {money(it.amount)}
                </td>
              </tr>
            ))}
            {items.length === 0 && (
              <tr>
                <td colSpan={4} className="px-4 py-6 text-center text-sm text-slate-500">
                  No lines on this estimate.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      <TotalsBlock totals={totals} />
    </div>
  );
}

export function TotalsBlock({ totals, className = '' }: { totals: TotalsRow; className?: string }) {
  return (
    <dl className={`ml-auto w-full max-w-xs space-y-1.5 text-sm ${className}`}>
      <div className="flex justify-between gap-4 text-slate-600">
        <dt>Subtotal</dt>
        <dd className="tabular-nums">{money(totals.subtotal)}</dd>
      </div>
      {totals.discount > 0 && (
        <div className="flex justify-between gap-4 text-emerald-700">
          <dt>Discount</dt>
          <dd className="tabular-nums">− {money(totals.discount)}</dd>
        </div>
      )}
      <div className="flex justify-between gap-4 text-slate-600">
        <dt>Tax ({num(totals.taxRate)}%)</dt>
        <dd className="tabular-nums">{money(totals.taxAmount)}</dd>
      </div>
      <div className="flex justify-between gap-4 border-t border-slate-200 pt-2 text-base font-semibold text-slate-900">
        <dt>Total</dt>
        <dd className="tabular-nums">{money(totals.totalAmount)}</dd>
      </div>
    </dl>
  );
}
