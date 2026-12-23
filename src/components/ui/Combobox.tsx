import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { Check, ChevronDown, Loader2, Search, X } from 'lucide-react';
import type { SelectOption } from './Input';
import { cx } from './tones';

export interface ComboboxProps {
  id?: string;
  value: string;
  onChange: (value: string) => void;
  options: SelectOption[];
  /** Shown when nothing is selected. */
  placeholder?: string;
  searchPlaceholder?: string;
  loading?: boolean;
  /** Server-side search (called debounced). When omitted the options are filtered locally. */
  onSearch?: (query: string) => void;
  /** Label for a value that is not among `options` (e.g. outside the first page of results). */
  selectedLabel?: string;
  invalid?: boolean;
  disabled?: boolean;
  /** Show a clear button when a value is selected. */
  clearable?: boolean;
  emptyText?: string;
  className?: string;
  'aria-describedby'?: string;
  'aria-label'?: string;
}

function scrollParentOf(el: HTMLElement | null): HTMLElement | null {
  let node = el?.parentElement ?? null;
  while (node && node !== document.body) {
    const { overflowY } = window.getComputedStyle(node);
    if (overflowY === 'auto' || overflowY === 'scroll') return node;
    node = node.parentElement;
  }
  return null;
}

/** Searchable single select for long option lists (keyboard and screen-reader friendly). */
export function Combobox({
  id,
  value,
  onChange,
  options,
  placeholder = 'Select…',
  searchPlaceholder = 'Type to search…',
  loading = false,
  onSearch,
  selectedLabel,
  invalid = false,
  disabled = false,
  clearable = false,
  emptyText = 'No matches',
  className,
  'aria-describedby': describedBy,
  'aria-label': ariaLabel,
}: ComboboxProps) {
  const auto = useId();
  const triggerId = id ?? auto;
  const listId = `${triggerId}-list`;
  const rootRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [active, setActive] = useState(0);
  const [dropUp, setDropUp] = useState(false);
  const onSearchRef = useRef(onSearch);
  onSearchRef.current = onSearch;
  const lastQuery = useRef('');

  const filtered = useMemo(() => {
    if (onSearch) return options;
    const q = query.trim().toLowerCase();
    return q ? options.filter((o) => o.label.toLowerCase().includes(q)) : options;
  }, [options, query, onSearch]);

  const current = options.find((o) => o.value === value);
  const display = current?.label ?? (value ? (selectedLabel ?? (loading ? 'Loading…' : value)) : '');

  // Debounced server-side search.
  useEffect(() => {
    const q = query.trim();
    if (!onSearchRef.current || q === lastQuery.current) return;
    const t = window.setTimeout(() => {
      lastQuery.current = q;
      onSearchRef.current?.(q);
    }, 250);
    return () => window.clearTimeout(t);
  }, [query]);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', onDown);
    return () => document.removeEventListener('mousedown', onDown);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    document.getElementById(`${listId}-${active}`)?.scrollIntoView({ block: 'nearest' });
  }, [active, open, listId]);

  const openList = () => {
    if (disabled) return;
    const root = rootRef.current;
    if (root) {
      const rect = root.getBoundingClientRect();
      const parent = scrollParentOf(root);
      const bounds = parent?.getBoundingClientRect();
      const below = (bounds ? bounds.bottom : window.innerHeight) - rect.bottom;
      const above = rect.top - (bounds ? bounds.top : 0);
      setDropUp(below < 280 && above > below);
    }
    setQuery('');
    const index = options.findIndex((o) => o.value === value);
    setActive(index >= 0 ? index : 0);
    setOpen(true);
    requestAnimationFrame(() => searchRef.current?.focus());
  };

  const close = (refocus: boolean) => {
    setOpen(false);
    if (refocus) triggerRef.current?.focus();
  };

  const choose = (option: SelectOption) => {
    onChange(option.value);
    close(true);
  };

  const onSearchKey = (e: KeyboardEvent<HTMLInputElement>) => {
    switch (e.key) {
      case 'ArrowDown':
        e.preventDefault();
        setActive((i) => Math.min(i + 1, Math.max(filtered.length - 1, 0)));
        break;
      case 'ArrowUp':
        e.preventDefault();
        setActive((i) => Math.max(i - 1, 0));
        break;
      case 'Home':
        e.preventDefault();
        setActive(0);
        break;
      case 'End':
        e.preventDefault();
        setActive(Math.max(filtered.length - 1, 0));
        break;
      case 'Enter':
        e.preventDefault();
        if (filtered[active]) choose(filtered[active]);
        break;
      case 'Escape':
        // Keep the surrounding dialog open: only the list closes.
        e.preventDefault();
        e.stopPropagation();
        close(true);
        break;
      case 'Tab':
        setOpen(false);
        break;
      default:
    }
  };

  return (
    <div ref={rootRef} className={cx('relative', className)}>
      <button
        ref={triggerRef}
        id={triggerId}
        type="button"
        disabled={disabled}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? listId : undefined}
        aria-invalid={invalid || undefined}
        aria-describedby={describedBy}
        aria-label={ariaLabel}
        onClick={() => (open ? close(false) : openList())}
        onKeyDown={(e) => {
          if (!open && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) {
            e.preventDefault();
            openList();
          }
        }}
        className={cx(
          'flex h-10 w-full items-center gap-2 rounded-xl border bg-white px-3.5 text-left text-sm shadow-sm transition focus:outline-none focus:ring-4 disabled:cursor-not-allowed disabled:bg-slate-50',
          invalid
            ? 'border-rose-300 focus:border-rose-400 focus:ring-rose-500/15'
            : 'border-slate-200 focus:border-brand-400 focus:ring-brand-500/15',
          clearable && value ? 'pr-16' : 'pr-9',
        )}
      >
        <span className={cx('min-w-0 flex-1 truncate', display ? 'text-slate-900' : 'text-slate-400')}>
          {display || placeholder}
        </span>
      </button>
      {clearable && value && !disabled && (
        <button
          type="button"
          onClick={() => {
            onChange('');
            triggerRef.current?.focus();
          }}
          aria-label="Clear selection"
          className="absolute right-8 top-1/2 -translate-y-1/2 rounded-md p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
        >
          <X size={14} aria-hidden />
        </button>
      )}
      <ChevronDown
        size={16}
        className={cx(
          'pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 transition-transform',
          open && 'rotate-180',
        )}
        aria-hidden
      />
      {open && (
        <div
          className={cx(
            'absolute inset-x-0 z-30 animate-scale-in overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xl shadow-slate-900/10',
            dropUp ? 'bottom-full mb-1.5' : 'top-full mt-1.5',
          )}
        >
          <div className="relative border-b border-slate-100">
            <Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" aria-hidden />
            <input
              ref={searchRef}
              type="text"
              role="combobox"
              aria-expanded="true"
              aria-controls={listId}
              aria-autocomplete="list"
              aria-activedescendant={filtered[active] ? `${listId}-${active}` : undefined}
              aria-label={searchPlaceholder}
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setActive(0);
              }}
              onKeyDown={onSearchKey}
              placeholder={searchPlaceholder}
              className="h-10 w-full bg-transparent pl-9 pr-9 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none"
            />
            {loading && <Loader2 size={15} className="absolute right-3 top-1/2 -translate-y-1/2 animate-spin text-brand-500" aria-hidden />}
          </div>
          <ul id={listId} role="listbox" className="scrollbar-thin max-h-60 overflow-y-auto py-1">
            {filtered.length === 0 ? (
              <li className="px-3.5 py-3 text-sm text-slate-500">{loading ? 'Loading…' : emptyText}</li>
            ) : (
              filtered.map((o, i) => {
                const selected = o.value === value;
                return (
                  <li
                    key={o.value}
                    id={`${listId}-${i}`}
                    role="option"
                    aria-selected={selected}
                    onMouseDown={(e) => e.preventDefault()}
                    onMouseEnter={() => setActive(i)}
                    onClick={() => choose(o)}
                    className={cx(
                      'flex cursor-pointer items-center gap-2 px-3.5 py-2 text-sm',
                      i === active ? 'bg-brand-50 text-brand-900' : 'text-slate-700',
                    )}
                  >
                    <span className="min-w-0 flex-1 truncate">{o.label}</span>
                    {selected && <Check size={15} className="shrink-0 text-brand-600" aria-hidden />}
                  </li>
                );
              })
            )}
          </ul>
        </div>
      )}
    </div>
  );
}
