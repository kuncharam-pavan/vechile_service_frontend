import { describe, expect, it } from 'vitest';
import { accessChange, groupPermissions, permissionLabel, roleLabel } from './permissionGroups';

describe('accessChange', () => {
  it('lists what a role change adds and removes', () => {
    const permissions = ['customers.read', 'customers.write', 'billing.read', 'jobs.progress'];
    const roles = {
      MECHANIC: ['customers.read', 'jobs.progress'],
      ACCOUNTANT: ['customers.read', 'billing.read'],
    };
    const { gained, lost } = accessChange(permissions, roles, 'MECHANIC', 'ACCOUNTANT');
    expect(gained.flatMap((g) => g.items.map((i) => i.key))).toEqual(['billing.read']);
    expect(lost.flatMap((g) => g.items.map((i) => i.key))).toEqual(['jobs.progress']);
  });
});

describe('groupPermissions', () => {
  it('groups by area in server order', () => {
    const groups = groupPermissions(['customers.read', 'customers.write', 'jobs.read', 'customers.delete', 'jobs.qc']);
    expect(groups.map((g) => g.group)).toEqual(['customers', 'jobs']);
    expect(groups[0].items.map((i) => i.key)).toEqual(['customers.read', 'customers.write', 'customers.delete']);
    expect(groups[1].label).toBe('Job cards');
  });

  it('labels actions readably', () => {
    expect(permissionLabel('payments.refund')).toBe('Issue refunds');
    expect(permissionLabel('jobs.qc')).toBe('Quality check');
    expect(permissionLabel('custom.thing')).toBe('Thing');
  });

  it('falls back for unknown roles', () => {
    expect(roleLabel('SERVICE_ADVISOR')).toBe('Service Advisor');
    expect(roleLabel('OWNER')).toBe('OWNER');
  });
});
