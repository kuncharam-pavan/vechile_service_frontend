import { useEffect, useId, useMemo, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { AlertCircle } from 'lucide-react';
import { api, ApiError } from '../../lib/api';
import { useList } from '../../lib/hooks';
import { Button } from '../ui/Button';
import { Checkbox, Field, Input, PasswordInput, Select, Textarea, type SelectOption } from '../ui/Input';
import { Combobox } from '../ui/Combobox';
import { TagsInput } from '../ui/TagsInput';
import { cx } from '../ui/tones';
import {
  initialFormValues,
  mapServerErrors,
  parseTags,
  toDefaultPayload,
  validateForm,
  visibleFields,
  type FieldDef,
  type FormErrors,
  type FormMode,
  type FormValues,
} from './formUtils';

export interface ResourceFormProps {
  fields: FieldDef[];
  initial?: Record<string, unknown>;
  mode: FormMode;
  submitLabel?: string;
  /** Receives the converted payload (see toDefaultPayload) — or the raw form state with `rawValues`. Throw to show errors. */
  onSubmit(values: Record<string, unknown>): Promise<unknown>;
  onCancel?(): void;
  /** Hand the raw form state to onSubmit instead of the default payload (for a custom toPayload). */
  rawValues?: boolean;
  /** 'modal' (default) pins the buttons to the bottom of a Modal body; 'page' renders them inline. */
  layout?: 'modal' | 'page';
  /** Optional content rendered between the fields and the buttons. */
  children?: ReactNode;
}

/** Native select up to this many options; a searchable combobox beyond. */
const SEARCHABLE_AFTER = 12;

function toApiError(e: unknown): ApiError {
  if (e instanceof ApiError) return e;
  return new ApiError(e instanceof Error ? e.message : 'Something went wrong. Please try again.', 0);
}

export function ResourceForm({
  fields,
  initial,
  mode,
  submitLabel,
  onSubmit,
  onCancel,
  rawValues = false,
  layout = 'modal',
  children,
}: ResourceFormProps) {
  const formId = useId().replace(/:/g, '');
  // Initialised once: parents often rebuild `initial` on every render.
  const [values, setValues] = useState<FormValues>(() => initialFormValues(fields, initial, mode));
  const [errors, setErrors] = useState<FormErrors>({});
  const [messages, setMessages] = useState<string[]>([]);
  const [submitted, setSubmitted] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  const shown = useMemo(() => visibleFields(fields, mode), [fields, mode]);
  const fieldId = (name: string) => `${formId}-${name}`;

  const setValue = (field: FieldDef, value: unknown) => {
    setValues((prev) => ({ ...prev, [field.name]: value }));
    // Clear the field's error; after a submit attempt, re-check it as the user types.
    setErrors((errs) => {
      const rest = { ...errs };
      delete rest[field.name];
      const again = submitted ? validateForm([field], { [field.name]: value }, mode)[field.name] : undefined;
      if (again) rest[field.name] = again;
      return rest;
    });
  };

  const focusField = (name: string) => {
    const el = document.getElementById(fieldId(name));
    el?.focus();
    el?.scrollIntoView?.({ block: 'center', behavior: 'smooth' });
  };

  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (submitting) return;
    setSubmitted(true);
    setMessages([]);
    const clientErrors = validateForm(fields, values, mode);
    setErrors(clientErrors);
    const firstInvalid = shown.find((f) => clientErrors[f.name]);
    if (firstInvalid) {
      focusField(firstInvalid.name);
      return;
    }
    setSubmitting(true);
    try {
      await onSubmit(rawValues ? values : toDefaultPayload(fields, values, mode));
    } catch (err) {
      if (!mounted.current) return;
      const apiError = toApiError(err);
      const mapped = mapServerErrors(shown, apiError);
      setErrors(mapped.fieldErrors);
      setMessages(mapped.messages);
      const firstServer = shown.find((f) => mapped.fieldErrors[f.name]);
      if (firstServer) focusField(firstServer.name);
    } finally {
      if (mounted.current) setSubmitting(false);
    }
  };

  const fieldErrorCount = Object.keys(errors).length;

  return (
    <form onSubmit={submit} noValidate className="flex flex-col">
      {(messages.length > 0 || (submitted && fieldErrorCount > 0 && messages.length === 0 && !submitting)) && (
        <div
          role="alert"
          className="mb-5 flex gap-3 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800 animate-fade-in"
        >
          <AlertCircle size={18} className="mt-0.5 shrink-0 text-rose-500" aria-hidden />
          <div className="min-w-0">
            {messages.length > 0 ? (
              <>
                <p className="font-medium">{messages.length === 1 ? messages[0] : 'Please fix the following:'}</p>
                {messages.length > 1 && (
                  <ul className="mt-1 list-disc space-y-0.5 pl-4">
                    {messages.map((m) => (
                      <li key={m}>{m}</li>
                    ))}
                  </ul>
                )}
                {fieldErrorCount > 0 && <p className="mt-1">Check the highlighted fields too.</p>}
              </>
            ) : (
              <p className="font-medium">
                {fieldErrorCount === 1 ? 'One field needs your attention.' : `${fieldErrorCount} fields need your attention.`}
              </p>
            )}
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 gap-x-4 gap-y-5 sm:grid-cols-2">
        {shown.map((field) => (
          <FieldInput
            key={field.name}
            field={field}
            id={fieldId(field.name)}
            mode={mode}
            value={values[field.name]}
            error={errors[field.name]}
            onChange={(v) => setValue(field, v)}
          />
        ))}
      </div>

      {children}

      <div
        className={cx(
          'mt-6 flex flex-col-reverse gap-2 border-t border-slate-100 pt-4 sm:flex-row sm:justify-end',
          layout === 'modal' && 'sticky -bottom-5 z-10 -mx-6 -mb-5 bg-white/95 px-6 pb-4 backdrop-blur supports-[backdrop-filter]:bg-white/80',
        )}
      >
        {onCancel && (
          <Button variant="outline" onClick={onCancel} disabled={submitting}>
            Cancel
          </Button>
        )}
        <Button type="submit" loading={submitting}>
          {submitLabel ?? (mode === 'create' ? 'Create' : 'Save changes')}
        </Button>
      </div>
    </form>
  );
}

interface FieldInputProps {
  field: FieldDef;
  id: string;
  mode: FormMode;
  value: unknown;
  error?: string;
  onChange(value: unknown): void;
}

function defaultHint(field: FieldDef, mode: FormMode): string | undefined {
  if (field.hint) return field.hint;
  if (field.type === 'tags') return 'Separate entries with commas or press Enter.';
  if (field.type === 'password' && mode === 'edit') return 'Leave blank to keep the current password.';
  return undefined;
}

function FieldInput({ field, id, mode, value, error, onChange }: FieldInputProps) {
  const hint = defaultHint(field, mode);
  const span = field.span === 2 ? 'sm:col-span-2' : undefined;
  const describedBy = error ? `${id}-error` : hint ? `${id}-hint` : undefined;
  const text = typeof value === 'string' ? value : value === undefined || value === null ? '' : String(value);
  const required = field.required && !(field.type === 'password' && mode === 'edit');

  switch (field.type) {
    case 'checkbox':
      return (
        <div className={cx('flex flex-col gap-1.5', span)}>
          <Checkbox id={id} label={field.label} checked={value === true} onChange={(c) => onChange(c)} description={hint} />
          {error && (
            <p id={`${id}-error`} role="alert" className="text-xs font-medium text-rose-600">
              {error}
            </p>
          )}
        </div>
      );

    case 'textarea':
      return (
        <Textarea
          id={id}
          label={field.label}
          required={required}
          error={error}
          hint={hint}
          rows={field.rows ?? 3}
          maxLength={field.max}
          placeholder={field.placeholder}
          value={text}
          onChange={(e) => onChange(e.target.value)}
          containerClassName={span}
        />
      );

    case 'password':
      return (
        <PasswordInput
          id={id}
          label={field.label}
          required={required}
          error={error}
          hint={hint}
          placeholder={field.placeholder}
          autoComplete={field.autoComplete ?? 'new-password'}
          maxLength={field.max}
          value={text}
          onChange={(e) => onChange(e.target.value)}
          containerClassName={span}
        />
      );

    case 'select': {
      const options = field.options ?? [];
      if (options.length > SEARCHABLE_AFTER) {
        return (
          <Field label={field.label} required={required} error={error} hint={hint} htmlFor={id} className={span}>
            <Combobox
              id={id}
              value={text}
              onChange={onChange}
              options={options}
              placeholder={field.placeholder ?? 'Select…'}
              invalid={Boolean(error)}
              clearable={!field.required}
              aria-describedby={describedBy}
            />
          </Field>
        );
      }
      return (
        <Select
          id={id}
          label={field.label}
          required={required}
          error={error}
          hint={hint}
          options={withCurrent(options, text, undefined)}
          placeholder={field.placeholder ?? (field.required ? 'Select…' : 'None')}
          value={text}
          onChange={(e) => onChange(e.target.value)}
          containerClassName={span}
        />
      );
    }

    case 'async-select':
      return (
        <AsyncSelect
          field={field}
          id={id}
          value={text}
          onChange={onChange}
          required={required}
          error={error}
          hint={hint}
          className={span}
        />
      );

    case 'tags':
      return (
        <Field label={field.label} required={required} error={error} hint={hint} htmlFor={id} className={span}>
          <TagsInput
            id={id}
            value={parseTags(value)}
            onChange={onChange}
            placeholder={field.placeholder}
            invalid={Boolean(error)}
            aria-describedby={describedBy}
          />
        </Field>
      );

    default: {
      const numeric = field.type === 'number' || field.type === 'money';
      const inputType =
        field.type === 'money'
          ? 'number'
          : field.type === 'datetime'
            ? 'datetime-local'
            : field.type;
      return (
        <Input
          id={id}
          type={inputType}
          label={field.label}
          required={required}
          error={error}
          hint={hint}
          placeholder={field.placeholder}
          autoComplete={field.autoComplete ?? (field.type === 'email' ? 'email' : field.type === 'tel' ? 'tel' : undefined)}
          inputMode={field.type === 'money' ? 'decimal' : field.type === 'number' ? (field.step !== undefined && !Number.isInteger(field.step) ? 'decimal' : 'numeric') : undefined}
          min={numeric ? field.min : undefined}
          max={numeric ? field.max : undefined}
          step={numeric ? (field.step ?? (field.type === 'money' ? 0.01 : 'any')) : undefined}
          maxLength={!numeric && field.type !== 'date' && field.type !== 'datetime' ? field.max : undefined}
          leading={field.type === 'money' ? <span className="text-sm font-medium text-slate-500">₹</span> : undefined}
          // A wheel scroll over a focused number field would silently change the value.
          onWheel={numeric ? (e) => e.currentTarget.blur() : undefined}
          value={text}
          onChange={(e) => onChange(e.target.value)}
          containerClassName={span}
        />
      );
    }
  }
}

/** Keeps a value that is not among the options selectable (e.g. an inactive record). */
function withCurrent(options: SelectOption[], value: string, label: string | undefined): SelectOption[] {
  if (!value || options.some((o) => o.value === value)) return options;
  return [{ value, label: label ?? 'Current selection' }, ...options];
}

interface AsyncSelectProps {
  field: FieldDef;
  id: string;
  value: string;
  onChange(value: string): void;
  required?: boolean;
  error?: string;
  hint?: string;
  className?: string;
}

/** Options from `field.source`: native select for short lists, searchable combobox for long ones. */
function AsyncSelect({ field, id, value, onChange, required, error, hint, className }: AsyncSelectProps) {
  const source = field.source;
  const sourceRef = useRef(source);
  sourceRef.current = source;
  const path = source?.path ?? null;
  const [search, setSearch] = useState('');
  const [remote, setRemote] = useState(false);
  const [labels, setLabels] = useState<Record<string, string>>({});
  const { rows, meta, loading, error: loadError } = useList<Record<string, unknown>>(path, {
    limit: 100,
    ...(source?.query ?? {}),
    search: search || undefined,
  });

  // Recomputed only when rows arrive: configs are often rebuilt on every render.
  const options = useMemo<SelectOption[]>(() => {
    const s = sourceRef.current;
    if (!s) return [];
    return rows.map((r) => ({ value: s.value ? s.value(r) : String(r.id), label: s.label(r) }));
  }, [rows]);

  // More rows than one page: switch to server-side search.
  useEffect(() => {
    if (!search && meta && meta.total > rows.length) setRemote(true);
  }, [meta, rows.length, search]);

  // Remember labels so the current choice stays readable while searching.
  useEffect(() => {
    if (options.length === 0) return;
    setLabels((prev) => {
      const next = { ...prev };
      for (const o of options) next[o.value] = o.label;
      return next;
    });
  }, [options]);

  // The current value may be outside the loaded rows (filtered out by the query or beyond page one).
  const missing = Boolean(value) && !loading && !labels[value] && !options.some((o) => o.value === value);
  useEffect(() => {
    const s = sourceRef.current;
    if (!missing || !s || !path) return;
    let cancelled = false;
    api
      .get<Record<string, unknown>>(`${path}/${encodeURIComponent(value)}`)
      .then((row) => {
        if (!cancelled) setLabels((prev) => ({ ...prev, [value]: s.label(row) }));
      })
      .catch(() => {
        if (!cancelled) setLabels((prev) => ({ ...prev, [value]: 'Current selection' }));
      });
    return () => {
      cancelled = true;
    };
  }, [missing, path, value]);

  const helper = loadError ? `Options could not be loaded: ${loadError.message}` : hint;

  if (!source) {
    return (
      <Field label={field.label} required={required} error={error ?? 'No option source configured'} htmlFor={id} className={className}>
        <Select id={id} options={[]} disabled value="" onChange={() => undefined} />
      </Field>
    );
  }

  if (!remote && options.length <= SEARCHABLE_AFTER) {
    return (
      <Select
        id={id}
        label={field.label}
        required={required}
        error={error}
        hint={helper}
        options={withCurrent(options, value, labels[value])}
        placeholder={loading && options.length === 0 ? 'Loading…' : (field.placeholder ?? (field.required ? 'Select…' : 'None'))}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        containerClassName={className}
      />
    );
  }

  return (
    <Field label={field.label} required={required} error={error} hint={helper} htmlFor={id} className={className}>
      <Combobox
        id={id}
        value={value}
        onChange={onChange}
        options={options}
        selectedLabel={labels[value]}
        loading={loading}
        onSearch={remote ? setSearch : undefined}
        placeholder={field.placeholder ?? 'Select…'}
        invalid={Boolean(error)}
        clearable={!field.required}
        aria-describedby={error ? `${id}-error` : helper ? `${id}-hint` : undefined}
      />
    </Field>
  );
}
