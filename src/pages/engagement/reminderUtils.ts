import { toDateInput } from '../../lib/format';
import type { ReminderRow } from './types';

/** Limits from backend/src/service-reminders/DTO/service-reminder.dto.ts (mileage is a Postgres INT). */
export const REMINDER_MESSAGE_MAX = 500;
export const REMINDER_MILEAGE_MAX = 2_147_483_647;

export type DueState = 'overdue' | 'today' | 'upcoming' | 'none';

const OPEN = new Set(['PENDING', 'SENT']);

/** Where an open reminder's date falls relative to today (local calendar days). */
export function reminderDueState(
  r: Pick<ReminderRow, 'reminderDate' | 'reminderStatus'>,
  now: Date = new Date(),
): DueState {
  if (!r.reminderDate || !OPEN.has(r.reminderStatus)) return 'none';
  const due = toDateInput(r.reminderDate);
  if (!due) return 'none';
  const today = toDateInput(now);
  if (due < today) return 'overdue';
  if (due === today) return 'today';
  return 'upcoming';
}

export interface ReminderActionSet {
  send: boolean;
  complete: boolean;
  cancel: boolean;
  reopen: boolean;
  edit: boolean;
  remove: boolean;
}

/**
 * Actions the server accepts for a reminder in `status`: completed and cancelled
 * reminders cannot be sent, and SENT is only reachable through the send action.
 */
export function reminderActions(status: string): ReminderActionSet {
  const open = OPEN.has(status);
  return {
    send: open,
    complete: open,
    cancel: open,
    reopen: status === 'COMPLETED' || status === 'CANCELLED',
    edit: open,
    remove: true,
  };
}

export interface ReminderDraft {
  vehicleId: string;
  reminderMessage: string;
  reminderDate: string; // YYYY-MM-DD from <input type="date">
  reminderMileage: string;
}

export type ReminderErrors = Partial<Record<keyof ReminderDraft, string>>;

export function reminderToDraft(r?: ReminderRow | null): ReminderDraft {
  return {
    vehicleId: r?.vehicleId ?? '',
    reminderMessage: r?.reminderMessage ?? '',
    reminderDate: r?.reminderDate ? toDateInput(r.reminderDate) : '',
    reminderMileage: r?.reminderMileage != null ? String(r.reminderMileage) : '',
  };
}

export function validateReminder(draft: ReminderDraft, original?: ReminderRow | null): ReminderErrors {
  const errors: ReminderErrors = {};
  if (!draft.vehicleId) errors.vehicleId = 'Choose the vehicle';
  const message = draft.reminderMessage.trim();
  if (!message) errors.reminderMessage = 'Write the reminder message';
  else if (message.length > REMINDER_MESSAGE_MAX) {
    errors.reminderMessage = `Keep the message under ${REMINDER_MESSAGE_MAX} characters`;
  }
  const mileage = draft.reminderMileage.trim();
  if (mileage && (!/^\d+$/.test(mileage) || Number(mileage) > REMINDER_MILEAGE_MAX)) {
    errors.reminderMileage = 'Enter the odometer reading in whole kilometres';
  }
  if (draft.reminderDate && Number.isNaN(new Date(`${draft.reminderDate}T00:00:00`).getTime())) {
    errors.reminderDate = 'Enter a valid date';
  }
  // The server keeps an existing date when none is sent, so a set date can be changed but not cleared.
  if (original?.reminderDate && !draft.reminderDate) {
    errors.reminderDate = 'A scheduled date can be changed but not removed';
  } else if (!draft.reminderDate && !mileage) {
    errors.reminderDate = 'Set a date, a mileage or both';
  }
  return errors;
}

/** Local midnight of a YYYY-MM-DD day as an ISO instant. */
export function localDayToIso(day: string): string {
  const [y, m, d] = day.split('-').map(Number);
  return new Date(y, (m ?? 1) - 1, d ?? 1).toISOString();
}

export interface ReminderPayload {
  vehicleId?: string;
  reminderMessage?: string;
  reminderDate?: string;
  reminderMileage?: number | null;
}

/**
 * Body for POST /service-reminders (no `original`) or PATCH /service-reminders/:id
 * (only the fields that changed; a removed mileage is sent as null to clear it).
 */
export function reminderPayload(draft: ReminderDraft, original?: ReminderRow | null): ReminderPayload {
  const message = draft.reminderMessage.trim();
  const mileage = draft.reminderMileage.trim();
  if (!original) {
    return {
      vehicleId: draft.vehicleId,
      reminderMessage: message,
      ...(draft.reminderDate && { reminderDate: localDayToIso(draft.reminderDate) }),
      ...(mileage && { reminderMileage: Number(mileage) }),
    };
  }
  const before = reminderToDraft(original);
  const out: ReminderPayload = {};
  if (draft.vehicleId !== before.vehicleId) out.vehicleId = draft.vehicleId;
  if (message !== before.reminderMessage.trim()) out.reminderMessage = message;
  if (draft.reminderDate && draft.reminderDate !== before.reminderDate) out.reminderDate = localDayToIso(draft.reminderDate);
  if (mileage !== before.reminderMileage) out.reminderMileage = mileage ? Number(mileage) : null;
  return out;
}
