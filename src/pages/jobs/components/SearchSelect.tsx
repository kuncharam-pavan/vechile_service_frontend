import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { Check, ChevronDown, Search, X } from 'lucide-react';
import type { Query } from '../../../lib/api';
import { useDebounced, useList } from '../../../lib/hooks';
import { Field } from '../../../components/ui';

interface SearchSelectProps<T extends { id: string }> {
  label: string;
  path: string;
  query?: Query;
  value: string;
  onChange: (id: string, row: T | undefined) => void;
  optionLabel: (row: T) => string;
  optionMeta?: (row: T) => ReactNode;
  optionDisabled?: (row: T) => boolean;
  selectedLabel?: string;
  placeholder?: string;
  required?: boolean;
  error?: string;
  hint?: string;
  disabled?: boolean;
  clearable?: boolean;
}

/** Remote, searchable combobox backed by a paginated list endpoint. */
export function SearchSelect<T extends { id: string }>({
  label,
  path,
  query,
  value,
  onChange,
  optionLabel,
  optionMeta,
  optionDisabled,
  selectedLabel,
  placeholder = 'Search…',
  required,
  error,
  hint,
  disabled,
  clearable = true,
}: SearchSelectProps<T>) {
  const [open, setOpen] = useState(false);
  const [text, setText] = useState('');
  const [active, setActive] = useState(0);
  const [picked, setPicked] = useState<T | undefined>(undefined);
  const debounced = useDebounced(text, 250);
  const listId = useId();
  const wrapRef = useRef<HTMLDivElement>(null);

  const { rows, loading } = useList<T>(open ? path : null, { ...query, search: debounced || undefined, limit: 20 });

  useEffect(() => {
    if (!value) setPicked(undefined);
  }, [value]);

  useEffect(() => {
    const onDoc = (e: MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', onDoc);
    return () => document.removeEventListener('mousedown', onDoc);
  }, []);

  const shown = picked && picked.id === value ? optionLabel(picked) : value ? (selectedLabel ?? '') : '';

  const choose = (row: T) => {
    if (optionDisabled?.(row)) return;
    setPicked(row);
    onChange(row.id, row);
    setText('');
    setOpen(false);
  };

  return (
    <Field label={label} required={required} error={error} hint={hint}>
      <div ref={wrapRef} className="relative">
        <div
          className={`flex h-10 items-center gap-2 rounded-xl border bg-white px-3 text-sm transition focus-within:border-brand-500 focus-within:ring-4 focus-within:ring-brand-500/10 ${
            error ? 'border-red-300' : 'border-slate-200'
          } ${disabled ? 'cursor-not-allowed bg-slate-50 opacity-70' : ''}`}
        >
          <Search className="h-4 w-4 shrink-0 text-slate-400" aria-hidden />
          <input
            role="combobox"
            aria-expanded={open}
            aria-controls={listId}
            aria-autocomplete="list"
            disabled={disabled}
            className="h-full min-w-0 flex-1 bg-transparent outline-none placeholder:text-slate-400"
            placeholder={shown || placeholder}
            value={open ? text : shown}
            onFocus={() => {
              setOpen(true);
              setActive(0);
            }}
            onChange={(e) => {
              setText(e.target.value);
              setOpen(true);
              setActive(0);
            }}
            onKeyDown={(e) => {
              if (e.key === 'ArrowDown') {
                e.preventDefault();
                setActive((a) => Math.min(a + 1, rows.length - 1));
              } else if (e.key === 'ArrowUp') {
                e.preventDefault();
                setActive((a) => Math.max(a - 1, 0));
              } else if (e.key === 'Enter' && open && rows[active]) {
                e.preventDefault();
                choose(rows[active]);
              } else if (e.key === 'Escape') {
                setOpen(false);
              }
            }}
          />
          {clearable && value && !disabled ? (
            <button
              type="button"
              aria-label={`Clear ${label}`}
              className="rounded-md p-0.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
              onClick={() => {
                setPicked(undefined);
                onChange('', undefined);
              }}
            >
              <X className="h-4 w-4" />
            </button>
          ) : (
            <ChevronDown className="h-4 w-4 shrink-0 text-slate-400" aria-hidden />
          )}
        </div>
        {open && !disabled && (
          <ul
            id={listId}
            role="listbox"
            className="absolute z-30 mt-1.5 max-h-64 w-full overflow-auto rounded-xl border border-slate-200 bg-white p-1 shadow-xl shadow-slate-900/10 animate-fade-in"
          >
            {loading && rows.length === 0 && <li className="px-3 py-2.5 text-sm text-slate-500">Searching…</li>}
            {!loading && rows.length === 0 && <li className="px-3 py-2.5 text-sm text-slate-500">No matches</li>}
            {rows.map((row, i) => {
              const isDisabled = optionDisabled?.(row) ?? false;
              return (
                <li
                  key={row.id}
                  role="option"
                  aria-selected={row.id === value}
                  aria-disabled={isDisabled}
                  onMouseDown={(e) => {
                    e.preventDefault();
                    choose(row);
                  }}
                  onMouseEnter={() => setActive(i)}
                  className={`flex cursor-pointer items-center justify-between gap-3 rounded-lg px-3 py-2 text-sm ${
                    i === active ? 'bg-slate-100' : ''
                  } ${isDisabled ? 'cursor-not-allowed opacity-50' : ''}`}
                >
                  <span className="min-w-0">
                    <span className="block truncate font-medium text-slate-800">{optionLabel(row)}</span>
                    {optionMeta && <span className="block truncate text-xs text-slate-500">{optionMeta(row)}</span>}
                  </span>
                  {row.id === value && <Check className="h-4 w-4 shrink-0 text-brand-600" />}
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </Field>
  );
}
