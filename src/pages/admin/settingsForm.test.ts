import { describe, expect, it } from 'vitest';
import { diffSettings, settingsToForm, validateSettings } from './settingsForm';
import type { WorkshopSettings } from './types';

const saved: WorkshopSettings = {
  workshopName: 'Apex Auto Care',
  tagline: 'Precision service for every drive',
  address: '42 Ring Road, Hyderabad',
  phone: '+91 40 4000 1234',
  email: 'service@apexautocare.in',
  gstNumber: '36ABCDE1234F1Z5',
  currency: 'INR',
  invoiceDueDays: 7,
  bookingSlotCapacity: 6,
  openingTime: '09:00',
  closingTime: '19:00',
  reminderIntervalMonths: 6,
  reminderIntervalKm: 10000,
};

const form = (over: Partial<Record<keyof WorkshopSettings, string>> = {}) => ({ ...settingsToForm(saved), ...over });

describe('settingsToForm', () => {
  it('turns every value into input text', () => {
    const f = settingsToForm(saved);
    expect(f.invoiceDueDays).toBe('7');
    expect(f.reminderIntervalKm).toBe('10000');
    expect(f.workshopName).toBe('Apex Auto Care');
  });
});

describe('diffSettings', () => {
  it('is empty when nothing changed', () => {
    expect(diffSettings(saved, form())).toEqual({});
  });

  it('normalises like the server before comparing', () => {
    expect(diffSettings(saved, form({ email: ' SERVICE@ApexAutoCare.in ', currency: 'inr', gstNumber: '36abcde1234f1z5 ' }))).toEqual({});
    expect(diffSettings(saved, form({ workshopName: '  Apex Motors ' }))).toEqual({ workshopName: 'Apex Motors' });
  });

  it('sends only changed fields with numbers as numbers', () => {
    expect(diffSettings(saved, form({ invoiceDueDays: '15', closingTime: '20:30' }))).toEqual({
      invoiceDueDays: 15,
      closingTime: '20:30',
    });
  });

  it('allows clearing the GSTIN', () => {
    expect(diffSettings(saved, form({ gstNumber: '' }))).toEqual({ gstNumber: '' });
  });
});

describe('validateSettings', () => {
  it('accepts valid changes', () => {
    expect(validateSettings(saved, form({ invoiceDueDays: '0', bookingSlotCapacity: '100', gstNumber: '' }))).toEqual({});
  });

  it('enforces the DTO limits', () => {
    const e = validateSettings(
      saved,
      form({
        workshopName: 'A',
        phone: '12',
        email: 'not-an-email',
        gstNumber: '36ABCDE1234F1X5',
        currency: 'RUPEE',
        invoiceDueDays: '366',
        bookingSlotCapacity: '0',
        reminderIntervalMonths: '1.5',
        reminderIntervalKm: '499',
        tagline: 'x'.repeat(161),
        address: 'x'.repeat(301),
      }),
    );
    expect(Object.keys(e).sort()).toEqual(
      [
        'address',
        'bookingSlotCapacity',
        'currency',
        'email',
        'gstNumber',
        'invoiceDueDays',
        'phone',
        'reminderIntervalKm',
        'reminderIntervalMonths',
        'tagline',
        'workshopName',
      ].sort(),
    );
  });

  it('rejects a cleared phone or e-mail (the server requires a valid value when sent)', () => {
    expect(validateSettings(saved, form({ phone: '' })).phone).toBeTruthy();
    expect(validateSettings(saved, form({ email: '' })).email).toBeTruthy();
  });

  it('checks the resulting opening hours even when one side changed', () => {
    expect(validateSettings(saved, form({ closingTime: '08:00' })).closingTime).toMatch(/after the opening/);
    expect(validateSettings(saved, form({ openingTime: '19:00' })).closingTime).toMatch(/after the opening/);
    expect(validateSettings(saved, form({ openingTime: '9:00' })).openingTime).toMatch(/HH:mm/);
    expect(validateSettings(saved, form({ openingTime: '07:30', closingTime: '21:00' }))).toEqual({});
  });

  it('ignores unchanged values', () => {
    expect(validateSettings({ ...saved, phone: '' }, settingsToForm({ ...saved, phone: '' }))).toEqual({});
  });
});
