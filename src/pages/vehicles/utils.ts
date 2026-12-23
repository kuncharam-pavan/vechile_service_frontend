// Pure helpers for the vehicle pages: due-date status, next-service reminders,
// the list query and the PATCH payload builder.

import type { Query } from '../../lib/api';
import type { Tone } from '../../lib/format';
import type { VehicleReminder, VehicleRecord } from './types';
import {
  daysUntil,
  normaliseReg,
  normaliseVin,
  type RegistrationForm,
  type VehicleForm,
} from './validation';

export type DueState = 'none' | 'overdue' | 'today' | 'soon' | 'ok';

export interface DueInfo {
  state: DueState;
  /** Whole days from today (negative once passed); null without a date. */
  days: number | null;
}

/** Classifies a due date: passed, today, within `soonDays`, or comfortably ahead. */
export function dueStatus(value: string | null | undefined, now: Date = new Date(), soonDays = 30): DueInfo {
  const days = daysUntil(value, now);
  if (days === null) return { state: 'none', days: null };
  if (days < 0) return { state: 'overdue', days };
  if (days === 0) return { state: 'today', days };
  if (days <= soonDays) return { state: 'soon', days };
  return { state: 'ok', days };
}

/** "1 day" / "12 days" */
export function dayCount(n: number): string {
  const abs = Math.abs(n);
  return `${abs} ${abs === 1 ? 'day' : 'days'}`;
}

/** Reminders still waiting for the vehicle's next visit. */
export const OPEN_REMINDER_STATUSES = ['PENDING', 'SENT'];

type ReminderLike = Pick<VehicleReminder, 'reminderDate' | 'reminderMileage' | 'reminderStatus'>;

function reminderTime(r: ReminderLike): number {
  if (!r.reminderDate) return Number.POSITIVE_INFINITY;
  const t = new Date(r.reminderDate).getTime();
  return Number.isNaN(t) ? Number.POSITIVE_INFINITY : t;
}

/**
 * The reminder that defines the next service: the earliest dated open reminder,
 * otherwise an open mileage-only reminder; null when nothing is scheduled.
 */
export function nextServiceReminder<T extends ReminderLike>(reminders: T[] | null | undefined): T | null {
  const open = (reminders ?? []).filter((r) => OPEN_REMINDER_STATUSES.includes(r.reminderStatus));
  if (open.length === 0) return null;
  return open.reduce((best, r) => (reminderTime(r) < reminderTime(best) ? r : best));
}

/** Groups reminders per vehicle and keeps each vehicle's next-service reminder. */
export function nextServiceByVehicle<T extends ReminderLike & { vehicleId: string }>(reminders: T[]): Map<string, T> {
  const grouped = new Map<string, T[]>();
  for (const r of reminders) {
    const list = grouped.get(r.vehicleId);
    if (list) list.push(r);
    else grouped.set(r.vehicleId, [r]);
  }
  const out = new Map<string, T>();
  for (const [vehicleId, list] of grouped) {
    const next = nextServiceReminder(list);
    if (next) out.set(vehicleId, next);
  }
  return out;
}

export interface VehicleListFilters {
  search: string;
  type: string;
  /** Fuel as kept in the page URL (`?fuel=`); the API matches it case-insensitively. */
  fuel: string;
  page: number;
}

/** GET /vehicles query: every filter is applied (and paginated) by the server; blanks are dropped. */
export function vehicleListQuery(f: VehicleListFilters, limit: number): Query {
  return {
    search: f.search.trim() || undefined,
    type: f.type || undefined,
    fuelType: f.fuel.trim() || undefined,
    page: f.page,
    limit,
  };
}

export type ConflictField = 'registrationNumber' | 'vin' | 'phone' | 'email';

/** Which form field a 409 from POST /vehicles(/register) is about. */
export function conflictField(message: string | null | undefined): ConflictField | null {
  if (!message) return null;
  if (/registration/i.test(message)) return 'registrationNumber';
  if (/\bvin\b/i.test(message)) return 'vin';
  if (/phone/i.test(message)) return 'phone';
  if (/e-?mail/i.test(message)) return 'email';
  return null;
}

export const vehicleTitle = (v: Pick<VehicleRecord, 'brand' | 'model' | 'variant'>) =>
  [v.brand, v.model, v.variant].filter(Boolean).join(' ');

/** "2022 · Petrol · Automatic · Polar White" */
export const vehicleSpecLine = (
  v: Pick<VehicleRecord, 'manufacturingYear' | 'fuelType' | 'transmission' | 'color'>,
) => [v.manufacturingYear, v.fuelType, v.transmission, v.color].filter(Boolean).join(' · ');

const dateOnly = (value: string | null | undefined) => (value ? value.slice(0, 10) : '');

/** Form state for editing an existing vehicle. */
export function formsFromVehicle(v: VehicleRecord): { vehicle: VehicleForm; registration: RegistrationForm } {
  return {
    vehicle: {
      type: v.type,
      brand: v.brand,
      model: v.model,
      variant: v.variant ?? '',
      manufacturingYear: v.manufacturingYear != null ? String(v.manufacturingYear) : '',
      fuelType: v.fuelType ?? '',
      transmission: v.transmission ?? '',
      color: v.color ?? '',
      currentMileage: v.currentMileage != null ? String(v.currentMileage) : '',
    },
    registration: {
      registrationNumber: v.registrationNumber,
      vin: v.vin ?? '',
      engineNumber: v.engineNumber ?? '',
      registrationDate: dateOnly(v.registrationDate),
      insuranceProvider: v.insuranceProvider ?? '',
      insuranceExpiry: dateOnly(v.insuranceExpiry),
    },
  };
}

const textOrNull = (value: string) => {
  const t = value.trim();
  return t ? t : null;
};
const numberOrNull = (value: string) => (value.trim() ? Number(value) : null);

/** Every field PATCH /vehicles/:id accepts, as the API stores it (null = not recorded). */
export type VehicleChanges = {
  registrationNumber: string;
  type: string;
  brand: string;
  model: string;
  variant: string | null;
  manufacturingYear: number | null;
  color: string | null;
  fuelType: string | null;
  transmission: string | null;
  currentMileage: number | null;
  vin: string | null;
  engineNumber: string | null;
  /** YYYY-MM-DD */
  registrationDate: string | null;
  insuranceProvider: string | null;
  /** YYYY-MM-DD */
  insuranceExpiry: string | null;
};

export type VehicleUpdatePayload = Partial<VehicleChanges> & { customerId?: string };

function vehicleValues(v: VehicleForm, r: RegistrationForm): VehicleChanges {
  return {
    registrationNumber: normaliseReg(r.registrationNumber),
    type: v.type,
    brand: v.brand.trim(),
    model: v.model.trim(),
    variant: textOrNull(v.variant),
    manufacturingYear: numberOrNull(v.manufacturingYear),
    color: textOrNull(v.color),
    fuelType: textOrNull(v.fuelType),
    transmission: textOrNull(v.transmission),
    currentMileage: numberOrNull(v.currentMileage),
    vin: r.vin.trim() ? normaliseVin(r.vin) : null,
    engineNumber: r.engineNumber.trim() ? r.engineNumber.trim().toUpperCase() : null,
    registrationDate: r.registrationDate || null,
    insuranceProvider: textOrNull(r.insuranceProvider),
    insuranceExpiry: r.insuranceExpiry || null,
  };
}

/**
 * PATCH /vehicles/:id body: only the fields that differ from the saved vehicle.
 * An optional value that was emptied is sent as null so the server clears it;
 * dates go out as YYYY-MM-DD. The odometer is never lowered or cleared — see
 * validateVehicleEdit, and the server refuses it too.
 */
export function buildVehicleUpdatePayload(original: VehicleRecord, v: VehicleForm, r: RegistrationForm): VehicleUpdatePayload {
  const saved = formsFromVehicle(original);
  const before = vehicleValues(saved.vehicle, saved.registration);
  const after = vehicleValues(v, r);
  const payload: VehicleUpdatePayload = {};
  const copy = <K extends keyof VehicleChanges>(key: K) => {
    if (after[key] !== before[key]) payload[key] = after[key];
  };
  for (const key of Object.keys(after) as (keyof VehicleChanges)[]) copy(key);
  return payload;
}

export interface HistoryOrderLike {
  id: string;
  orderNumber: string;
  status: string;
}

/** The job card that is still open for the vehicle (one per vehicle at most). */
export function openJob<T extends HistoryOrderLike>(orders: T[] | null | undefined): T | null {
  return (orders ?? []).find((o) => o.status !== 'DELIVERED' && o.status !== 'CANCELLED') ?? null;
}

export interface ServiceHistoryCopy {
  subtitle: string;
  emptyTitle: string;
  emptyDescription: string;
}

/** Service-history wording: technicians (MECHANIC) only receive the job cards assigned to them. */
export function serviceHistoryCopy(role: string | null | undefined): ServiceHistoryCopy {
  if (role === 'MECHANIC') {
    return {
      subtitle: 'Job cards assigned to you, newest first.',
      emptyTitle: 'No job cards assigned to you',
      emptyDescription: 'Job cards for this vehicle that are assigned to you will appear here with their work, parts and invoices.',
    };
  }
  return {
    subtitle: 'Every job card for this vehicle, newest first.',
    emptyTitle: 'No service history yet',
    emptyDescription: 'Job cards opened for this vehicle will appear here with their work, parts and invoices.',
  };
}

/** Badge tone for each due state. */
export const DUE_TONE: Record<DueState, Tone> = {
  none: 'gray',
  overdue: 'red',
  today: 'amber',
  soon: 'amber',
  ok: 'green',
};

/** "Expired 3 days ago" / "Due today" / "Due in 12 days" / "In 90 days" / "Not set" */
export function dueLabel(info: DueInfo, pastWord = 'Overdue'): string {
  if (info.state === 'none' || info.days === null) return 'Not set';
  if (info.state === 'overdue') return `${pastWord} ${dayCount(info.days)} ago`;
  if (info.state === 'today') return 'Due today';
  if (info.state === 'soon') return `Due in ${dayCount(info.days)}`;
  return `In ${dayCount(info.days)}`;
}

/**
 * Rule the edit form must respect on top of the shared validation: the API
 * never lowers or removes a recorded odometer reading. (Saved dates and other
 * optional details can be cleared.)
 */
export function validateVehicleEdit(
  original: Pick<VehicleRecord, 'currentMileage'>,
  v: Pick<VehicleForm, 'currentMileage'>,
): { currentMileage?: string } {
  const recorded = original.currentMileage ?? null;
  if (recorded === null) return {};
  if (!v.currentMileage.trim()) return { currentMileage: `Odometer is recorded at ${recorded.toLocaleString('en-IN')} km and cannot be removed` };
  if (Number(v.currentMileage) < recorded) return { currentMileage: `Cannot be lower than the recorded ${recorded.toLocaleString('en-IN')} km` };
  return {};
}
