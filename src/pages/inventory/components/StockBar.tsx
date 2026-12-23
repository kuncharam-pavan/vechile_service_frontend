import type { Part } from '../types';
import { stockPercent, stockState } from '../utils';

const barColor = { out: 'bg-rose-500', low: 'bg-amber-500', ok: 'bg-emerald-500' } as const;
const label = { out: 'Out of stock', low: 'Low stock', ok: 'In stock' } as const;
const text = { out: 'text-rose-600', low: 'text-amber-700', ok: 'text-slate-500' } as const;

/** Compact stock level indicator: count, reorder level and a coloured fill bar. */
export function StockBar({ part }: { part: Pick<Part, 'availableStock' | 'minimumStock'> }) {
  const state = stockState(part);
  const pct = stockPercent(part);
  return (
    <div className="w-36" title={`${label[state]} — reorder at ${part.minimumStock}`}>
      <div className="flex items-baseline justify-between gap-2">
        <span className="text-sm font-semibold tabular-nums text-slate-900">{part.availableStock}</span>
        <span className={`text-[11px] font-medium ${text[state]}`}>
          {state === 'ok' ? `min ${part.minimumStock}` : label[state]}
        </span>
      </div>
      <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-slate-100" role="meter" aria-valuenow={part.availableStock} aria-valuemin={0} aria-label="Stock level">
        <div className={`h-full rounded-full transition-all ${barColor[state]}`} style={{ width: `${Math.max(pct, state === 'out' ? 0 : 4)}%` }} />
      </div>
    </div>
  );
}
