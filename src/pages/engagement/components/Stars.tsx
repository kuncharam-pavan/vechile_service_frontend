import { Star } from 'lucide-react';

/** Read-only star rating. */
export function Stars({ value, size = 16 }: { value: number; size?: number }) {
  const rounded = Math.round(value);
  return (
    <span className="inline-flex items-center gap-0.5" aria-label={`${value.toFixed(1)} out of 5 stars`}>
      {[1, 2, 3, 4, 5].map((n) => (
        <Star
          key={n}
          size={size}
          className={n <= rounded ? 'fill-amber-400 text-amber-400' : 'fill-slate-100 text-slate-300'}
          aria-hidden
        />
      ))}
    </span>
  );
}

/** Interactive star picker for recording a rating. */
export function StarInput({ value, onChange }: { value: number; onChange: (rating: number) => void }) {
  return (
    <div className="inline-flex items-center gap-1" role="radiogroup" aria-label="Rating">
      {[1, 2, 3, 4, 5].map((n) => (
        <button
          key={n}
          type="button"
          role="radio"
          aria-checked={value === n}
          aria-label={`${n} star${n > 1 ? 's' : ''}`}
          onClick={() => onChange(n)}
          className="rounded-md p-1 transition hover:scale-110 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-500"
        >
          <Star size={28} className={n <= value ? 'fill-amber-400 text-amber-400' : 'fill-slate-100 text-slate-300'} />
        </button>
      ))}
    </div>
  );
}
