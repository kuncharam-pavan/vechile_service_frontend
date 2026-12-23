import { describe, expect, it } from 'vitest';
import type { UserRow } from './types';
import {
  createUserPayload,
  generatePassword,
  PASSWORD_RULE,
  userActions,
  userPatch,
  userToDraft,
  validatePassword,
  validateRoleChange,
  validateUser,
} from './userRules';

const user = (over: Partial<UserRow> = {}): UserRow => ({
  id: 'u1',
  name: 'Ravi Kumar',
  email: 'ravi@apex.in',
  phone: '9848022338',
  role: 'SERVICE_ADVISOR',
  isActive: true,
  lastLoginAt: '2026-12-01T10:00:00.000Z',
  createdAt: '2026-01-01T10:00:00.000Z',
  ...over,
});

describe('validatePassword', () => {
  it('mirrors the server rule', () => {
    expect(validatePassword('abc12345')).toEqual({});
    expect(validatePassword('short1').password).toBeTruthy();
    expect(validatePassword('allletters').password).toBeTruthy();
    expect(validatePassword('12345678').password).toBeTruthy();
    expect(validatePassword(`a1${'x'.repeat(71)}`).password).toBeTruthy();
    expect(validatePassword('').password).toMatch(/Enter/);
  });

  it('checks the confirmation', () => {
    expect(validatePassword('abc12345', 'abc12346').confirm).toBeTruthy();
    expect(validatePassword('abc12345', 'abc12345')).toEqual({});
  });
});

describe('generatePassword', () => {
  it('always satisfies the rule', () => {
    for (let i = 0; i < 50; i++) {
      const p = generatePassword();
      expect(p).toHaveLength(14);
      expect(PASSWORD_RULE.test(p)).toBe(true);
    }
    expect(generatePassword(4)).toHaveLength(8);
  });
});

describe('validateUser', () => {
  it('accepts a valid draft and an empty phone', () => {
    expect(validateUser({ name: 'Asha', email: 'asha@apex.in', phone: '', role: 'MECHANIC' })).toEqual({});
  });

  it('flags each invalid field', () => {
    const e = validateUser({ name: 'A', email: 'nope', phone: '12', role: '' });
    expect(Object.keys(e).sort()).toEqual(['email', 'name', 'phone', 'role']);
  });
});

describe('payloads', () => {
  it('builds a create body without an empty phone', () => {
    expect(createUserPayload({ name: ' Asha ', email: ' Asha@Apex.in ', phone: ' ', role: 'MECHANIC' }, 'abc12345')).toEqual({
      name: 'Asha',
      email: 'asha@apex.in',
      role: 'MECHANIC',
      password: 'abc12345',
    });
  });

  it('patches only what changed and clears a removed phone', () => {
    const u = user();
    expect(userPatch(u, userToDraft(u))).toEqual({});
    expect(userPatch(u, { ...userToDraft(u), phone: '' })).toEqual({ phone: null });
    // The role changes only through the "Change role" dialog, which needs a reason.
    expect(userPatch(u, { ...userToDraft(u), name: 'Ravi K', role: 'ADMIN' })).toEqual({ name: 'Ravi K' });
    expect(userPatch(u, { ...userToDraft(u), email: 'RAVI@apex.in' })).toEqual({});
  });
});

describe('userActions', () => {
  it('offers approval for signup requests', () => {
    const a = userActions(user({ isActive: false, lastLoginAt: null }), 'admin');
    expect(a.approve).toBe(true);
    expect(a.reactivate).toBe(false);
    expect(a.deactivate).toBe(false);
    expect(a.remove).toBe(true);
  });

  it('reactivates accounts that were disabled after signing in', () => {
    const a = userActions(user({ isActive: false }), 'admin');
    expect(a.reactivate).toBe(true);
    expect(a.approve).toBe(false);
  });

  it('deactivates other active accounts', () => {
    expect(userActions(user(), 'admin').deactivate).toBe(true);
  });

  it('protects the signed-in account', () => {
    const a = userActions(user({ id: 'admin' }), 'admin');
    expect(a).toMatchObject({ deactivate: false, remove: false, changeRole: false, resetPassword: false, edit: true });
  });

  it('changes roles only on approved accounts', () => {
    expect(userActions(user(), 'admin').changeRole).toBe(true);
    expect(userActions(user({ isActive: false }), 'admin').changeRole).toBe(true);
    expect(userActions(user({ isActive: false, lastLoginAt: null }), 'admin').changeRole).toBe(false);
  });
});

describe('validateRoleChange', () => {
  it('needs a different role and a proper reason', () => {
    expect(validateRoleChange('MECHANIC', 'ACCOUNTANT', 'Moved to the accounts team')).toEqual({});
    expect(validateRoleChange('MECHANIC', '', 'Moved to the accounts team').role).toBeTruthy();
    expect(validateRoleChange('MECHANIC', 'MECHANIC', 'Moved to the accounts team').role).toBeTruthy();
    expect(validateRoleChange('MECHANIC', 'ACCOUNTANT', '  short   ').reason).toBeTruthy();
    expect(validateRoleChange('MECHANIC', 'ACCOUNTANT', 'x'.repeat(301)).reason).toBeTruthy();
  });
});
