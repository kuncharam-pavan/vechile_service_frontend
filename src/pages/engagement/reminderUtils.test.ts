import { describe, expect, it } from 'vitest';
import {
  localDayToIso,
  reminderActions,
  reminderDueState,
  reminderPayload,
  reminderToDraft,
  validateReminder,
  type ReminderDraft,
} from './reminderUtils';
import type { ReminderRow } from './types';

const now = new Date(2026, 11, 18, 15, 30); // 18 Dec 2026, local

const row = (over: Partial<ReminderRow> = {}): ReminderRow => ({
  id: 'r1',
  reminderMessage: 'Periodic service due',
  reminderDate: new Date(2026, 11, 20).toISOString(),
  reminderMileage: 25000,
  reminderStatus: 'PENDING',
  createdAt: new Date(2026, 5, 1).toISOString(),
  vehicleId: 'v1',
  ...over,
});

const draft = (over: Partial<ReminderDraft> = {}): ReminderDraft => ({
  vehicleId: 'v1',
  reminderMessage: 'Periodic service due',
  reminderDate: '2026-12-20',
  reminderMileage: '',
  ...over,
});

describe('reminderDueState', () => {
  it('classifies open reminders by local day', () => {
    expect(reminderDueState(row({ reminderDate: new Date(2026, 11, 17, 23, 0).toISOString() }), now)).toBe('overdue');
    expect(reminderDueState(row({ reminderDate: new Date(2026, 11, 18, 0, 0).toISOString() }), now)).toBe('today');
    expect(reminderDueState(row({ reminderDate: new Date(2026, 11, 19).toISOString() }), now)).toBe('upcoming');
  });

  it('ignores closed reminders and mileage-only reminders', () => {
    expect(reminderDueState(row({ reminderStatus: 'COMPLETED', reminderDate: new Date(2026, 0, 1).toISOString() }), now)).toBe('none');
    expect(reminderDueState(row({ reminderStatus: 'CANCELLED' }), now)).toBe('none');
    expect(reminderDueState(row({ reminderDate: null }), now)).toBe('none');
  });

  it('treats sent reminders as still open', () => {
    expect(reminderDueState(row({ reminderStatus: 'SENT', reminderDate: new Date(2026, 10, 1).toISOString() }), now)).toBe('overdue');
  });
});

describe('reminderActions', () => {
  it('allows sending and closing open reminders', () => {
    for (const s of ['PENDING', 'SENT']) {
      expect(reminderActions(s)).toEqual({ send: true, complete: true, cancel: true, reopen: false, edit: true, remove: true });
    }
  });

  it('only reopens or deletes closed reminders', () => {
    for (const s of ['COMPLETED', 'CANCELLED']) {
      expect(reminderActions(s)).toEqual({ send: false, complete: false, cancel: false, reopen: true, edit: false, remove: true });
    }
  });
});

describe('validateReminder', () => {
  it('accepts a date-only or mileage-only reminder', () => {
    expect(validateReminder(draft())).toEqual({});
    expect(validateReminder(draft({ reminderDate: '', reminderMileage: '30000' }))).toEqual({});
  });

  it('requires vehicle, message and a date or mileage', () => {
    const e = validateReminder(draft({ vehicleId: '', reminderMessage: ' ', reminderDate: '' }));
    expect(e.vehicleId).toBeTruthy();
    expect(e.reminderMessage).toBeTruthy();
    expect(e.reminderDate).toMatch(/date, a mileage/);
  });

  it('rejects fractional, negative or oversized mileage and long messages', () => {
    expect(validateReminder(draft({ reminderMileage: '120.5' })).reminderMileage).toBeTruthy();
    expect(validateReminder(draft({ reminderMileage: '-5' })).reminderMileage).toBeTruthy();
    expect(validateReminder(draft({ reminderMileage: '9999999999' })).reminderMileage).toBeTruthy();
    expect(validateReminder(draft({ reminderMessage: 'x'.repeat(501) })).reminderMessage).toMatch(/500/);
  });

  it('does not let an existing date be cleared (the server would keep it)', () => {
    expect(validateReminder(draft({ reminderDate: '', reminderMileage: '30000' }), row()).reminderDate).toMatch(/not removed/);
    expect(validateReminder(draft({ reminderDate: '', reminderMileage: '30000' }), row({ reminderDate: null }))).toEqual({});
  });
});

describe('reminderPayload', () => {
  it('builds a create body with local-midnight dates', () => {
    expect(reminderPayload(draft({ reminderMileage: '30000' }))).toEqual({
      vehicleId: 'v1',
      reminderMessage: 'Periodic service due',
      reminderDate: new Date(2026, 11, 20).toISOString(),
      reminderMileage: 30000,
    });
    expect(reminderPayload(draft({ reminderDate: '', reminderMileage: '0' }))).toEqual({
      vehicleId: 'v1',
      reminderMessage: 'Periodic service due',
      reminderMileage: 0,
    });
  });

  it('sends only changed fields on edit and clears a removed mileage', () => {
    const original = row();
    const same = reminderToDraft(original);
    expect(reminderPayload(same, original)).toEqual({});
    expect(reminderPayload({ ...same, reminderMessage: 'Brake check due ' }, original)).toEqual({ reminderMessage: 'Brake check due' });
    expect(reminderPayload({ ...same, reminderMileage: '' }, original)).toEqual({ reminderMileage: null });
    expect(reminderPayload({ ...same, reminderDate: '2027-01-05' }, original)).toEqual({ reminderDate: localDayToIso('2027-01-05') });
    expect(reminderPayload({ ...same, vehicleId: 'v2' }, original)).toEqual({ vehicleId: 'v2' });
  });

  it('round-trips a row into a draft', () => {
    expect(reminderToDraft(row())).toEqual({
      vehicleId: 'v1',
      reminderMessage: 'Periodic service due',
      reminderDate: '2026-12-20',
      reminderMileage: '25000',
    });
    expect(reminderToDraft(null)).toEqual({ vehicleId: '', reminderMessage: '', reminderDate: '', reminderMileage: '' });
  });
});
