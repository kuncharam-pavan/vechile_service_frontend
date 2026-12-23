import { useState } from 'react';
import { Car, Check, X } from 'lucide-react';
import { SearchInput, Skeleton } from '../../../components/ui';
import { useList } from '../../../lib/hooks';
import { PlateBadge } from '../../vehicles/components/PlateBadge';

export interface PickedVehicle {
  id: string;
  registrationNumber: string;
  brand: string;
  model: string;
  currentMileage?: number | null;
  customer?: { id: string; name: string; phone?: string };
}

interface Props {
  value: PickedVehicle | null;
  onChange: (vehicle: PickedVehicle | null) => void;
  /** Locks the current choice (no "Change" button). */
  locked?: boolean;
  lockedHint?: string;
}

/** Search-as-you-type vehicle selector backed by GET /vehicles (registration no, brand, model, owner). */
export function VehiclePicker({ value, onChange, locked = false, lockedHint }: Props) {
  const [search, setSearch] = useState('');
  const { rows, loading, error } = useList<PickedVehicle>(value ? null : '/vehicles', {
    search: search.trim() || undefined,
    limit: 6,
  });

  if (value) {
    return (
      <div className="flex items-start justify-between gap-4 rounded-xl border border-brand-200 bg-brand-50/60 p-4">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <PlateBadge value={value.registrationNumber} />
            <Check size={16} className="text-emerald-600" aria-label="Selected" />
          </div>
          <p className="mt-1.5 truncate text-sm font-medium text-slate-900">
            {value.brand} {value.model}
          </p>
          {value.customer && (
            <p className="truncate text-xs text-slate-500">
              {value.customer.name}
              {value.customer.phone ? ` · ${value.customer.phone}` : ''}
            </p>
          )}
          {locked && lockedHint && <p className="mt-1 text-xs text-slate-500">{lockedHint}</p>}
        </div>
        {!locked && (
          <button
            type="button"
            onClick={() => onChange(null)}
            className="inline-flex shrink-0 items-center gap-1 rounded-lg px-2 py-1 text-sm font-medium text-slate-600 hover:bg-white hover:text-slate-900"
          >
            <X size={14} /> Change
          </button>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <SearchInput value={search} onChange={setSearch} placeholder="Search registration no, brand, model or owner" className="sm:w-full" />
      <div className="divide-y divide-slate-100 overflow-hidden rounded-xl border border-slate-200 bg-white">
        {loading &&
          Array.from({ length: 3 }).map((_, i) => (
            <div key={i} className="flex items-center gap-3 p-3">
              <Skeleton className="h-6 w-24" />
              <Skeleton className="h-3 w-40" />
            </div>
          ))}
        {!loading && error && <p className="p-4 text-sm text-rose-600">{error.message}</p>}
        {!loading && !error && rows.length === 0 && (
          <p className="flex items-center gap-3 p-4 text-sm text-slate-500">
            <Car size={18} aria-hidden />
            {search.trim() ? `No vehicles match “${search.trim()}”.` : 'No vehicles registered yet.'}
          </p>
        )}
        {!loading &&
          rows.map((v) => (
            <button
              key={v.id}
              type="button"
              onClick={() => onChange(v)}
              className="flex w-full items-center gap-3 p-3 text-left transition hover:bg-slate-50 focus:bg-slate-50 focus:outline-none"
            >
              <PlateBadge value={v.registrationNumber} />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-medium text-slate-900">
                  {v.brand} {v.model}
                </span>
                {v.customer && <span className="block truncate text-xs text-slate-500">{v.customer.name}</span>}
              </span>
            </button>
          ))}
      </div>
    </div>
  );
}
