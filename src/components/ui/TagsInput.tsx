import { useId, useRef, useState, type ClipboardEvent, type KeyboardEvent } from 'react';
import { X } from 'lucide-react';
import { cx } from './tones';

export interface TagsInputProps {
  id?: string;
  value: string[];
  onChange: (value: string[]) => void;
  placeholder?: string;
  invalid?: boolean;
  disabled?: boolean;
  'aria-describedby'?: string;
}

/** Adds the comma/newline separated entries in `text` to `tags` (trimmed, no duplicates). */
export function addTags(tags: string[], text: string): string[] {
  const out = [...tags];
  const seen = new Set(tags.map((t) => t.toLowerCase()));
  for (const raw of text.split(/[,\n]/)) {
    const tag = raw.trim();
    if (!tag || seen.has(tag.toLowerCase())) continue;
    seen.add(tag.toLowerCase());
    out.push(tag);
  }
  return out;
}

/** Chip input: Enter or comma adds an entry, Backspace on an empty field removes the last one. */
export function TagsInput({ id, value, onChange, placeholder, invalid = false, disabled = false, 'aria-describedby': describedBy }: TagsInputProps) {
  const auto = useId();
  const inputId = id ?? auto;
  const inputRef = useRef<HTMLInputElement>(null);
  const [draft, setDraft] = useState('');

  const commit = (text: string) => {
    const next = addTags(value, text);
    if (next.length !== value.length) onChange(next);
    setDraft('');
  };

  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter' || e.key === ',') {
      e.preventDefault();
      if (draft.trim()) commit(draft);
    } else if (e.key === 'Backspace' && draft === '' && value.length > 0) {
      onChange(value.slice(0, -1));
    }
  };

  const onPaste = (e: ClipboardEvent<HTMLInputElement>) => {
    const text = e.clipboardData.getData('text');
    if (/[,\n]/.test(text)) {
      e.preventDefault();
      commit(draft + text);
    }
  };

  return (
    <div
      onClick={() => inputRef.current?.focus()}
      className={cx(
        'flex min-h-10 w-full cursor-text flex-wrap items-center gap-1.5 rounded-xl border bg-white px-2 py-1.5 shadow-sm transition focus-within:ring-4',
        invalid
          ? 'border-rose-300 focus-within:border-rose-400 focus-within:ring-rose-500/15'
          : 'border-slate-200 focus-within:border-brand-400 focus-within:ring-brand-500/15',
        disabled && 'cursor-not-allowed bg-slate-50',
      )}
    >
      {value.map((tag) => (
        <span
          key={tag}
          className="inline-flex max-w-full items-center gap-1 rounded-lg bg-slate-100 py-1 pl-2.5 pr-1 text-xs font-medium text-slate-700"
        >
          <span className="truncate">{tag}</span>
          {!disabled && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onChange(value.filter((t) => t !== tag));
              }}
              aria-label={`Remove ${tag}`}
              className="rounded-md p-0.5 text-slate-400 hover:bg-slate-200 hover:text-slate-700"
            >
              <X size={12} aria-hidden />
            </button>
          )}
        </span>
      ))}
      <input
        ref={inputRef}
        id={inputId}
        type="text"
        value={draft}
        disabled={disabled}
        onChange={(e) => setDraft(e.target.value)}
        onKeyDown={onKeyDown}
        onPaste={onPaste}
        onBlur={() => {
          if (draft.trim()) commit(draft);
        }}
        placeholder={value.length === 0 ? placeholder : undefined}
        aria-invalid={invalid || undefined}
        aria-describedby={describedBy}
        className="h-7 min-w-[8rem] flex-1 bg-transparent px-1.5 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none disabled:cursor-not-allowed"
      />
    </div>
  );
}
