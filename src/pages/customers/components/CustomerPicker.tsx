import { useState } from 'react';
import { Check, Mail, MapPin, Phone, UserRound, X } from 'lucide-react';
import { useDebounced, useList } from '../../../lib/hooks';
import { Avatar, SearchInput, Skeleton } from '../../../components/ui';
import type { CustomerRow } from '../types';

interface Props {
  value: CustomerRow | null;
  onChange: (customer: CustomerRow | null) => void;
  error?: string;
  autoFocusHint?: string;
}

/** Search-as-you-type customer selector backed by GET /customers. */
export function CustomerPicker({ value, onChange, error, autoFocusHint }: Props) {
  const [search, setSearch] = useState('');
  const term = useDebounced(search.trim(), 300);
  const { rows, loading, error: loadError } = useList<CustomerRow>(value ? null : '/customers', {
    search: term || undefined,
    limit: 6,
  });

  if (value) {
    return (
      <div className="flex items-start justify-between gap-4 rounded-xl border border-brand-200 bg-brand-50/60 p-4">
        <div className="flex items-start gap-3">
          <Avatar name={value.name} />
          <div className="min-w-0">
            <p className="flex items-center gap-1.5 font-semibold text-slate-900">
              {value.name}
              <Check size={16} className="text-emerald-600" aria-label="Selected" />
            </p>
            <p className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-sm text-slate-600">
              <span className="inline-flex items-center gap-1">
                <Phone size={14} /> {value.phone}
              </span>
              <span className="inline-flex items-center gap-1">
                <Mail size={14} /> {value.email}
              </span>
              {value.city && (
                <span className="inline-flex items-center gap-1">
                  <MapPin size={14} /> {value.city}
                </span>
              )}
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => onChange(null)}
          className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-sm font-medium text-slate-600 hover:bg-white hover:text-slate-900"
        >
          <X size={14} /> Change
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <SearchInput value={search} onChange={setSearch} placeholder={autoFocusHint ?? 'Search by name, phone, email or registration number'} />
      <div className="divide-y divide-slate-100 overflow-hidden rounded-xl border border-slate-200 bg-white">
        {loading &&
          Array.from({ length: 3 }).map((_, i) => (
            <div key={i} className="flex items-center gap-3 p-3">
              <Skeleton className="h-9 w-9 rounded-full" />
              <div className="flex-1 space-y-2">
                <Skeleton className="h-3 w-40" />
                <Skeleton className="h-3 w-24" />
              </div>
            </div>
          ))}
        {!loading && loadError && <p className="p-4 text-sm text-red-600">{loadError.message}</p>}
        {!loading && !loadError && rows.length === 0 && (
          <div className="flex items-center gap-3 p-4 text-sm text-slate-500">
            <UserRound size={18} />
            {term ? `No customers match “${term}”.` : 'No customers yet.'}
          </div>
        )}
        {!loading &&
          rows.map((c) => (
            <button
              key={c.id}
              type="button"
              onClick={() => onChange(c)}
              className="flex w-full items-center gap-3 p-3 text-left transition hover:bg-slate-50 focus:bg-slate-50 focus:outline-none"
            >
              <Avatar name={c.name} />
              <span className="min-w-0 flex-1">
                <span className="block truncate font-medium text-slate-900">{c.name}</span>
                <span className="block truncate text-xs text-slate-500">
                  {c.phone} · {c.email}
                  {c.vehicles && c.vehicles.length > 0 && ` · ${c.vehicles.map((v) => v.registrationNumber).join(', ')}`}
                </span>
              </span>
            </button>
          ))}
      </div>
      {error && <p className="text-sm text-red-600">{error}</p>}
    </div>
  );
}

export default CustomerPicker;
