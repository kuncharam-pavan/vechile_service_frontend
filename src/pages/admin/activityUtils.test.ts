import { describe, expect, it } from 'vitest';
import { actionLabel, actionTone, activityLink, entityLabel, validateActivityRange } from './activityUtils';

const entry = (entity: string, action = 'update', entityId: string | null = 'abc-123') => ({ entity, action, entityId });

describe('activityLink', () => {
  it('maps entities with a page to their detail route', () => {
    expect(activityLink(entry('ServiceOrder'))).toBe('/jobs/abc-123');
    expect(activityLink(entry('VehicleInspection', 'create'))).toBe('/jobs/abc-123');
    expect(activityLink(entry('Customer'))).toBe('/customers/abc-123');
    expect(activityLink(entry('Vehicle', 'register'))).toBe('/vehicles/abc-123');
    expect(activityLink(entry('Invoice', 'issue'))).toBe('/invoices/abc-123');
    expect(activityLink(entry('Estimate', 'approve'))).toBe('/estimates/abc-123');
    expect(activityLink(entry('PurchaseOrder', 'receive'))).toBe('/purchases/abc-123');
    expect(activityLink(entry('Mechanic'))).toBe('/mechanics/abc-123');
  });

  it('returns null without a page, an id, or after a delete', () => {
    expect(activityLink(entry('Payment', 'payment'))).toBeNull();
    expect(activityLink(entry('Setting', 'update', null))).toBeNull();
    expect(activityLink(entry('Customer', 'update', null))).toBeNull();
    expect(activityLink(entry('Customer', 'delete'))).toBeNull();
  });

  it('respects the viewer permissions', () => {
    expect(activityLink(entry('Invoice'), (p) => p !== 'billing.read')).toBeNull();
    expect(activityLink(entry('Invoice'), (p) => p === 'billing.read')).toBe('/invoices/abc-123');
  });
});

describe('labels', () => {
  it('humanises entity names', () => {
    expect(entityLabel('ServiceOrder')).toBe('Job card');
    expect(entityLabel('ServiceReminder')).toBe('Service reminder');
    expect(entityLabel('TaxRate')).toBe('Tax rate');
    expect(entityLabel('Customer')).toBe('Customer');
  });

  it('humanises action codes', () => {
    expect(actionLabel('check_in')).toBe('Check in');
    expect(actionLabel('password_reset_request')).toBe('Password reset request');
    expect(actionLabel('create')).toBe('Create');
  });

  it('colours actions by their effect', () => {
    expect(actionTone('create')).toBe('green');
    expect(actionTone('delete')).toBe('red');
    expect(actionTone('update')).toBe('blue');
    expect(actionTone('reset_password')).toBe('amber');
    expect(actionTone('labour')).toBe('gray');
  });
});

describe('validateActivityRange', () => {
  it('rejects inverted ranges only', () => {
    expect(validateActivityRange('2026-12-10', '2026-12-01')).toMatch(/on or before/);
    expect(validateActivityRange('2026-12-01', '2026-12-10')).toBeUndefined();
    expect(validateActivityRange('', '2026-12-10')).toBeUndefined();
  });
});
