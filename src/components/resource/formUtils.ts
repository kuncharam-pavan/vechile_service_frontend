import type { ApiError, Query } from '../../lib/api';
import { fromDateTimeInput, toDateInput, toDateTimeInput } from '../../lib/format';

/* Pure helpers behind ResourceForm: initial values, validation, payload
   conversion and mapping of server validation messages onto fields. */

export type FieldType =
  | 'text'
  | 'email'
  | 'tel'
  | 'number'
  | 'money'
  | 'date'
  | 'datetime'
  | 'textarea'
  | 'select'
  | 'async-select'
  | 'checkbox'
  | 'tags'
  | 'password';

export type FormMode = 'create' | 'edit';

export interface FieldOption {
  value: string;
  label: string;
}

/** Options for an `async-select`, loaded from a list endpoint (first 100 rows, searchable beyond that). */
export interface FieldSource {
  path: string;
  query?: Query;
  // Rows come from arbitrary list endpoints, so callers annotate the row type they expect.
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  label(row: any): string;
  /** Defaults to `row.id`. */
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  value?(row: any): string;
}

export interface FieldDef {
  name: string;
  label: string;
  type: FieldType;
  required?: boolean;
  placeholder?: string;
  options?: FieldOption[];
  source?: FieldSource;
  /** Numbers/money: value range. Text, e-mail, phone, textarea and password: length range. */
  min?: number;
  max?: number;
  step?: number;
  hint?: string;
  span?: 1 | 2;
  createOnly?: boolean;
  editOnly?: boolean;
  /**
   * Value used on create when `initial` has none. Without it, checkboxes named
   * isActive / isAvailable / isEnabled start checked (new records are active),
   * other checkboxes unchecked, tags empty and everything else blank.
   */
  defaultValue?: unknown;
  /** Passed to the input's autocomplete attribute. */
  autoComplete?: string;
  /** Textarea height in rows (default 3). */
  rows?: number;
}

export type FormValues = Record<string, unknown>;
export type FormErrors = Record<string, string>;

const TEXT_LIKE: FieldType[] = ['text', 'email', 'tel', 'textarea', 'password'];
const ACTIVE_FLAG = /^is(Active|Available|Enabled)$/;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const TEL_CHARS = /^[0-9+\-\s().]+$/;

export function isFieldVisible(field: FieldDef, mode: FormMode): boolean {
  if (field.createOnly && mode !== 'create') return false;
  if (field.editOnly && mode !== 'edit') return false;
  return true;
}

export function visibleFields(fields: FieldDef[], mode: FormMode): FieldDef[] {
  return fields.filter((f) => isFieldVisible(f, mode));
}

/** "a, b ,, c" → ['a', 'b', 'c'] (trimmed, empty entries and case-insensitive duplicates dropped). */
export function parseTags(value: unknown): string[] {
  const parts = Array.isArray(value)
    ? value.map((v) => String(v))
    : typeof value === 'string'
      ? value.split(/[,\n]/)
      : [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of parts) {
    const tag = raw.trim();
    if (!tag) continue;
    const key = tag.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(tag);
  }
  return out;
}

export function isEmptyValue(value: unknown): boolean {
  if (value === undefined || value === null) return true;
  if (typeof value === 'string') return value.trim() === '';
  if (Array.isArray(value)) return value.length === 0;
  return false;
}

function typeDefault(field: FieldDef): unknown {
  if (field.type === 'checkbox') return ACTIVE_FLAG.test(field.name);
  if (field.type === 'tags') return [];
  return '';
}

/** Normalises a stored value into what the input for `field` displays. */
function toInputValue(field: FieldDef, value: unknown): unknown {
  if (value === undefined || value === null) return field.type === 'checkbox' ? false : field.type === 'tags' ? [] : '';
  switch (field.type) {
    case 'checkbox':
      return Boolean(value);
    case 'tags':
      return parseTags(value);
    case 'date':
      return typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) ? value : toDateInput(value as string);
    case 'datetime':
      return typeof value === 'string' && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value)
        ? value
        : toDateTimeInput(value as string);
    case 'number':
    case 'money':
      return typeof value === 'number' ? String(value) : value;
    default:
      return typeof value === 'number' || typeof value === 'boolean' ? String(value) : value;
  }
}

/**
 * Form state for the given mode: `initial` values (normalised for their inputs),
 * then field defaults on create. Keys in `initial` that are not fields are kept
 * so a custom `toPayload` can read them.
 */
export function initialFormValues(fields: FieldDef[], initial: FormValues | undefined, mode: FormMode): FormValues {
  const values: FormValues = { ...(initial ?? {}) };
  for (const field of fields) {
    const given = initial?.[field.name];
    if (given !== undefined) {
      values[field.name] = toInputValue(field, given);
    } else if (mode === 'create' && field.defaultValue !== undefined) {
      values[field.name] = toInputValue(field, field.defaultValue);
    } else {
      values[field.name] = typeDefault(field);
    }
  }
  return values;
}

function numberOf(value: unknown): number | null {
  if (typeof value === 'number') return Number.isFinite(value) ? value : null;
  if (typeof value !== 'string' || value.trim() === '') return null;
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
}

/** Client-side checks mirroring the common server rules. Returns field → message. */
export function validateForm(fields: FieldDef[], values: FormValues, mode: FormMode): FormErrors {
  const errors: FormErrors = {};
  for (const field of visibleFields(fields, mode)) {
    const value = values[field.name];
    const empty = field.type === 'checkbox' ? value !== true : isEmptyValue(value);
    if (empty) {
      // Passwords on edit are "leave blank to keep"; anything else required must be filled.
      if (field.required && !(field.type === 'password' && mode === 'edit')) {
        errors[field.name] =
          field.type === 'checkbox'
            ? 'This must be checked'
            : field.type === 'select' || field.type === 'async-select'
              ? `Select ${field.label.toLowerCase()}`
              : `${field.label} is required`;
      }
      continue;
    }

    if (field.type === 'number' || field.type === 'money') {
      const n = numberOf(value);
      if (n === null) {
        errors[field.name] = 'Enter a valid number';
      } else if (field.min !== undefined && n < field.min) {
        errors[field.name] = `Must be at least ${field.min}`;
      } else if (field.max !== undefined && n > field.max) {
        errors[field.name] = `Must be at most ${field.max}`;
      } else if (field.type === 'number' && field.step !== undefined && Number.isInteger(field.step) && !Number.isInteger(n)) {
        // An integer step (1, 5, 500 …) marks a whole-number field such as stock or a year.
        errors[field.name] = 'Enter a whole number';
      }
      continue;
    }

    if (TEXT_LIKE.includes(field.type)) {
      const s = String(value);
      const len = field.type === 'password' ? s.length : s.trim().length;
      if (field.min !== undefined && len < field.min) {
        errors[field.name] = `Must be at least ${field.min} characters`;
        continue;
      }
      if (field.max !== undefined && len > field.max) {
        errors[field.name] = `Must be at most ${field.max} characters`;
        continue;
      }
      if (field.type === 'email' && !EMAIL_RE.test(s.trim())) {
        errors[field.name] = 'Enter a valid e-mail address';
      } else if (field.type === 'tel') {
        const digits = s.replace(/\D/g, '');
        if (!TEL_CHARS.test(s.trim()) || digits.length < 7 || digits.length > 15) {
          errors[field.name] = 'Enter a valid phone number';
        }
      }
      continue;
    }

    if (field.type === 'date' && !/^\d{4}-\d{2}-\d{2}$/.test(String(value))) {
      errors[field.name] = 'Enter a valid date';
    } else if (field.type === 'datetime' && fromDateTimeInput(String(value)) === '') {
      errors[field.name] = 'Enter a valid date and time';
    }
  }
  return errors;
}

/**
 * Default payload conversion: numbers/money → Number, datetime → ISO, tags →
 * string[], text trimmed. Empty optional values are omitted on create; on edit
 * they are sent as `null` (text, selects, dates) so the server clears them, or
 * omitted (numbers). Blank passwords are always omitted. Only fields visible in
 * the current mode are included.
 */
export function toDefaultPayload(fields: FieldDef[], values: FormValues, mode: FormMode): FormValues {
  const payload: FormValues = {};
  for (const field of visibleFields(fields, mode)) {
    const value = values[field.name];
    switch (field.type) {
      case 'checkbox':
        payload[field.name] = value === true;
        break;
      case 'tags': {
        const tags = parseTags(value);
        if (tags.length > 0 || mode === 'edit') payload[field.name] = tags;
        break;
      }
      case 'number':
      case 'money': {
        const n = numberOf(value);
        if (n !== null) payload[field.name] = n;
        break;
      }
      case 'password':
        if (typeof value === 'string' && value !== '') payload[field.name] = value;
        break;
      case 'datetime': {
        const iso = typeof value === 'string' ? fromDateTimeInput(value) : '';
        if (iso) payload[field.name] = iso;
        else if (mode === 'edit') payload[field.name] = null;
        break;
      }
      default: {
        const s = typeof value === 'string' ? value.trim() : value === undefined || value === null ? '' : String(value);
        if (s !== '') payload[field.name] = s;
        else if (mode === 'edit') payload[field.name] = null;
      }
    }
  }
  return payload;
}

function capitalise(s: string): string {
  return s.charAt(0).toUpperCase() + s.slice(1);
}

/**
 * Splits a server error into per-field messages and form-level messages.
 * class-validator messages start with the property name ("phone must be …");
 * unique-constraint conflicts read "A record with this email already exists".
 */
export function mapServerErrors(
  fields: FieldDef[],
  error: Pick<ApiError, 'message' | 'errors'>,
): { fieldErrors: FormErrors; messages: string[] } {
  const all = error.errors && error.errors.length > 0 ? error.errors : [error.message];
  const fieldErrors: FormErrors = {};
  const messages: string[] = [];
  for (const message of all) {
    const field = fields.find((f) => message.startsWith(`${f.name} `));
    if (field) {
      if (!fieldErrors[field.name]) fieldErrors[field.name] = capitalise(message.slice(field.name.length + 1));
      continue;
    }
    const conflict = /with this ([\w, ]+?) already exists/i.exec(message);
    if (conflict) {
      const names = conflict[1].split(',').map((n) => n.trim());
      const hits = fields.filter((f) => names.includes(f.name));
      if (hits.length > 0) {
        for (const f of hits) fieldErrors[f.name] = `This ${f.label.toLowerCase()} is already in use`;
        continue;
      }
    }
    messages.push(message);
  }
  return { fieldErrors, messages };
}
