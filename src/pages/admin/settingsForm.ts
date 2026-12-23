import type { WorkshopSettings } from './types';

// Client-side mirror of backend/src/settings/DTO/settings.dto.ts and the
// opening/closing check in settings.service.ts.

export type SettingsKey = keyof WorkshopSettings;
export type SettingsForm = Record<SettingsKey, string>;
export type SettingsErrors = Partial<Record<SettingsKey, string>>;

export const SETTINGS_KEYS: SettingsKey[] = [
  'workshopName',
  'tagline',
  'address',
  'phone',
  'email',
  'gstNumber',
  'currency',
  'invoiceDueDays',
  'bookingSlotCapacity',
  'openingTime',
  'closingTime',
  'reminderIntervalMonths',
  'reminderIntervalKm',
];

export const SETTINGS_LABELS: Record<SettingsKey, string> = {
  workshopName: 'Workshop name',
  tagline: 'Tagline',
  address: 'Address',
  phone: 'Phone',
  email: 'E-mail',
  gstNumber: 'GSTIN',
  currency: 'Currency',
  invoiceDueDays: 'Invoice due days',
  bookingSlotCapacity: 'Booking slot capacity',
  openingTime: 'Opening time',
  closingTime: 'Closing time',
  reminderIntervalMonths: 'Reminder interval (months)',
  reminderIntervalKm: 'Reminder interval (km)',
};

/** Integer settings and their inclusive server limits. */
export const NUMBER_LIMITS = {
  invoiceDueDays: { min: 0, max: 365 },
  bookingSlotCapacity: { min: 1, max: 100 },
  reminderIntervalMonths: { min: 1, max: 60 },
  reminderIntervalKm: { min: 500, max: 100_000 },
} as const;
type NumberKey = keyof typeof NUMBER_LIMITS;

const isNumberKey = (key: SettingsKey): key is NumberKey => key in NUMBER_LIMITS;

const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;
const GSTIN = /^\d{2}[A-Z]{5}\d{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/;
const PHONE = /^[+\d][\d\s()-]{5,24}$/;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const CURRENCY = /^[A-Z]{3}$/;

export function settingsToForm(s: WorkshopSettings): SettingsForm {
  const form = {} as SettingsForm;
  for (const key of SETTINGS_KEYS) form[key] = s[key] === null || s[key] === undefined ? '' : String(s[key]);
  return form;
}

/** Applies the server DTO's transforms; integers that do not parse stay as text (and fail validation). */
function normalise(key: SettingsKey, raw: string): string | number {
  const value = raw.trim();
  if (key === 'email') return value.toLowerCase();
  if (key === 'gstNumber' || key === 'currency') return value.toUpperCase();
  if (isNumberKey(key)) return /^\d+$/.test(value) ? Number(value) : value;
  return value;
}

/** The fields that differ from the saved settings, normalised for PUT /settings. */
export function diffSettings(original: WorkshopSettings, form: SettingsForm): Partial<WorkshopSettings> {
  const out: Record<string, string | number> = {};
  for (const key of SETTINGS_KEYS) {
    const value = normalise(key, form[key]);
    if (value !== original[key]) out[key] = value;
  }
  return out as Partial<WorkshopSettings>;
}

function validateField(key: SettingsKey, value: string | number): string | undefined {
  if (isNumberKey(key)) {
    const { min, max } = NUMBER_LIMITS[key];
    if (typeof value !== 'number') return 'Enter a whole number';
    if (value < min || value > max) return `Enter a value from ${min.toLocaleString('en-IN')} to ${max.toLocaleString('en-IN')}`;
    return undefined;
  }
  const text = String(value);
  switch (key) {
    case 'workshopName':
      if (text.length < 2) return 'Enter at least 2 characters';
      if (text.length > 120) return 'Keep it under 120 characters';
      return undefined;
    case 'tagline':
      return text.length > 160 ? 'Keep it under 160 characters' : undefined;
    case 'address':
      return text.length > 300 ? 'Keep it under 300 characters' : undefined;
    case 'phone':
      return PHONE.test(text) ? undefined : 'Enter a valid phone number, e.g. +91 40 4000 1234';
    case 'email':
      if (!EMAIL.test(text)) return 'Enter a valid e-mail address';
      return text.length > 160 ? 'Keep it under 160 characters' : undefined;
    case 'gstNumber':
      return text === '' || GSTIN.test(text) ? undefined : 'Enter a valid 15-character GSTIN, or leave it empty';
    case 'currency':
      return CURRENCY.test(text) ? undefined : 'Use a 3-letter ISO code such as INR';
    case 'openingTime':
    case 'closingTime':
      return TIME.test(text) ? undefined : 'Use the 24-hour HH:mm format';
    default:
      return undefined;
  }
}

/**
 * Validates the fields that will be sent (the changed ones) and, like the server,
 * the resulting opening/closing hours even when only one of them changed.
 */
export function validateSettings(original: WorkshopSettings, form: SettingsForm): SettingsErrors {
  const changes = diffSettings(original, form);
  const errors: SettingsErrors = {};
  for (const key of Object.keys(changes) as SettingsKey[]) {
    const message = validateField(key, changes[key] as string | number);
    if (message) errors[key] = message;
  }
  const opening = String(changes.openingTime ?? original.openingTime);
  const closing = String(changes.closingTime ?? original.closingTime);
  if (!errors.openingTime && !errors.closingTime && TIME.test(opening) && TIME.test(closing) && opening >= closing) {
    errors.closingTime = 'The closing time must be after the opening time';
  }
  return errors;
}
