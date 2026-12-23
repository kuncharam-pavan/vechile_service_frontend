import { describe, expect, it } from 'vitest';
import {
  buildRegisterPayload,
  daysUntil,
  emptyOwner,
  emptyRegistration,
  emptyVehicle,
  hasErrors,
  normaliseReg,
  validateOwner,
  validatePhone,
  validateRegistration,
  validateRegistrationNumber,
  validateVehicle,
  validateVin,
  validateYear,
} from './validation';

describe('registration number', () => {
  it('normalises spaces, hyphens and case', () => {
    expect(normaliseReg('ts 09-ea 1234')).toBe('TS09EA1234');
  });
  it('accepts valid and rejects invalid numbers', () => {
    expect(validateRegistrationNumber('TS09EA1234')).toBeUndefined();
    expect(validateRegistrationNumber('ka 03 mn 4521')).toBeUndefined();
    expect(validateRegistrationNumber('')).toMatch(/required/);
    expect(validateRegistrationNumber('AB1')).toMatch(/4–12/);
    expect(validateRegistrationNumber('TS09@1234')).toMatch(/4–12/);
  });
});

describe('VIN', () => {
  it('is optional', () => expect(validateVin('')).toBeUndefined());
  it('requires 17 characters', () => expect(validateVin('MA3EWDE1S00123')).toMatch(/17/));
  it('rejects I, O and Q', () => expect(validateVin('MA3EWDE1S0012345O')).toMatch(/I, O or Q/));
  it('accepts a valid VIN in any case', () => expect(validateVin('ma3ewde1s00123456')).toBeUndefined());
});

describe('phone and year', () => {
  it('validates phone numbers', () => {
    expect(validatePhone('98480 22338')).toBeUndefined();
    expect(validatePhone('+919848022338')).toBeUndefined();
    expect(validatePhone('12345')).toMatch(/10–13/);
    expect(validatePhone('')).toMatch(/required/);
  });
  it('bounds the manufacturing year', () => {
    const now = new Date(2026, 5, 1);
    expect(validateYear('', now)).toBeUndefined();
    expect(validateYear('2027', now)).toBeUndefined();
    expect(validateYear('2028', now)).toMatch(/1950 and 2027/);
    expect(validateYear('1949', now)).toMatch(/1950/);
  });
});

describe('form validation', () => {
  it('flags missing owner details', () => {
    const errors = validateOwner(emptyOwner());
    expect(errors.name).toBeDefined();
    expect(errors.email).toBeDefined();
    expect(errors.phone).toBeDefined();
    expect(hasErrors(errors)).toBe(true);
  });

  it('accepts a complete owner', () => {
    const errors = validateOwner({ name: 'Anil Reddy', email: 'anil@example.com', phone: '9848022338', city: '', address: '' });
    expect(hasErrors(errors)).toBe(false);
  });

  it('requires brand and model', () => {
    const errors = validateVehicle(emptyVehicle());
    expect(errors.brand).toBeDefined();
    expect(errors.model).toBeDefined();
    expect(errors.type).toBeUndefined();
  });

  it('rejects insurance expiry before registration', () => {
    const errors = validateRegistration(
      { ...emptyRegistration(), registrationNumber: 'TS09EA1234', registrationDate: '2024-05-01', insuranceExpiry: '2024-01-01' },
      new Date(2026, 0, 1),
    );
    expect(errors.insuranceExpiry).toBeDefined();
    expect(errors.registrationNumber).toBeUndefined();
  });

  it('rejects future registration dates', () => {
    const errors = validateRegistration(
      { ...emptyRegistration(), registrationNumber: 'TS09EA1234', registrationDate: '2030-01-01' },
      new Date(2026, 0, 1),
    );
    expect(errors.registrationDate).toBeDefined();
  });
});

describe('buildRegisterPayload', () => {
  const vehicle = { ...emptyVehicle(), brand: ' Hyundai ', model: 'Creta', manufacturingYear: '2022', currentMileage: '' };
  const reg = { ...emptyRegistration(), registrationNumber: 'ts09 ea 1234', vin: 'ma3ewde1s00123456' };

  it('uses an existing customer id and omits empty fields', () => {
    const payload = buildRegisterPayload({ mode: 'existing', customerId: 'c1' }, vehicle, reg);
    expect(payload).toEqual({
      customerId: 'c1',
      vehicle: {
        registrationNumber: 'TS09EA1234',
        type: 'CAR',
        brand: 'Hyundai',
        model: 'Creta',
        manufacturingYear: 2022,
        vin: 'MA3EWDE1S00123456',
      },
    });
  });

  it('normalises a new customer', () => {
    const payload = buildRegisterPayload(
      { mode: 'new', data: { name: ' Priya ', email: 'PRIYA@Example.com', phone: '98480-22338', city: 'Hyderabad', address: '' } },
      vehicle,
      reg,
    );
    expect(payload).toMatchObject({
      customer: { name: 'Priya', email: 'priya@example.com', phone: '9848022338', city: 'Hyderabad' },
    });
    expect('address' in (payload as { customer: object }).customer).toBe(false);
  });
});

describe('daysUntil', () => {
  const now = new Date(2026, 11, 11, 15, 30);
  it('counts whole days', () => {
    expect(daysUntil('2026-12-21', now)).toBe(10);
    expect(daysUntil('2026-12-11', now)).toBe(0);
    expect(daysUntil('2026-12-01', now)).toBe(-10);
  });
  it('handles missing values', () => {
    expect(daysUntil(null, now)).toBeNull();
    expect(daysUntil('not-a-date', now)).toBeNull();
  });
});
