import { accountState, type UserRow } from './types';

// Mirrors backend/src/users/DTO/user.dto.ts and backend/src/auth/DTO/auth.dto.ts.
export const PASSWORD_RULE = /^(?=.*[A-Za-z])(?=.*\d).{8,72}$/;
export const PASSWORD_HINT = '8–72 characters with at least one letter and one digit.';
const PHONE = /^[0-9+\-\s]{7,15}$/;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function validatePassword(password: string, confirm?: string): { password?: string; confirm?: string } {
  const errors: { password?: string; confirm?: string } = {};
  if (!password) errors.password = 'Enter a password';
  else if (!PASSWORD_RULE.test(password)) errors.password = `Use ${PASSWORD_HINT.charAt(0).toLowerCase()}${PASSWORD_HINT.slice(1)}`;
  if (confirm !== undefined && confirm !== password) errors.confirm = 'The passwords do not match';
  return errors;
}

const LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';
const DIGITS = '23456789';
const SYMBOLS = '@#$%&*?!';

function randomIndex(max: number): number {
  const buf = new Uint32Array(1);
  crypto.getRandomValues(buf);
  return buf[0] % max;
}

/** A random temporary password that satisfies the server rule (letters, digits and symbols). */
export function generatePassword(length = 14): string {
  const all = LETTERS + DIGITS + SYMBOLS;
  const chars = [LETTERS[randomIndex(LETTERS.length)], DIGITS[randomIndex(DIGITS.length)]];
  while (chars.length < Math.min(Math.max(length, 8), 72)) chars.push(all[randomIndex(all.length)]);
  for (let i = chars.length - 1; i > 0; i--) {
    const j = randomIndex(i + 1);
    [chars[i], chars[j]] = [chars[j], chars[i]];
  }
  return chars.join('');
}

export interface UserDraft {
  name: string;
  email: string;
  phone: string;
  role: string;
}

export type UserErrors = Partial<Record<keyof UserDraft | 'password' | 'confirm', string>>;

export function validateUser(draft: UserDraft): UserErrors {
  const errors: UserErrors = {};
  const name = draft.name.trim();
  if (name.length < 2 || name.length > 80) errors.name = 'Enter a name of 2–80 characters';
  if (!EMAIL.test(draft.email.trim())) errors.email = 'Enter a valid e-mail address';
  const phone = draft.phone.trim();
  if (phone && !PHONE.test(phone)) errors.phone = 'Use 7–15 digits (spaces, + and - allowed)';
  if (!draft.role) errors.role = 'Choose a role';
  return errors;
}

export function userToDraft(u?: UserRow | null): UserDraft {
  return { name: u?.name ?? '', email: u?.email ?? '', phone: u?.phone ?? '', role: u?.role ?? '' };
}

/** Body for POST /users. */
export function createUserPayload(draft: UserDraft, password: string) {
  const phone = draft.phone.trim();
  return {
    name: draft.name.trim(),
    email: draft.email.trim().toLowerCase(),
    ...(phone && { phone }),
    role: draft.role,
    password,
  };
}

export interface UserPatch {
  name?: string;
  email?: string;
  phone?: string | null;
  role?: string;
}

/** Changed fields for PATCH /users/:id; a cleared phone is sent as null. */
export function userPatch(original: UserRow, draft: UserDraft): UserPatch {
  const out: UserPatch = {};
  const name = draft.name.trim();
  const email = draft.email.trim().toLowerCase();
  const phone = draft.phone.trim();
  if (name !== original.name) out.name = name;
  if (email !== original.email.toLowerCase()) out.email = email;
  if (phone !== (original.phone ?? '')) out.phone = phone || null;
  // The role is not part of this patch: approved accounts change role through
  // PATCH /users/:id/role with a reason (see validateRoleChange).
  return out;
}

// Mirrors ChangeRoleDto in backend/src/users/DTO/user.dto.ts.
export const ROLE_REASON_MIN = 10;
export const ROLE_REASON_MAX = 300;

/** Errors for the "Change role" dialog: a different role and a 10–300 character reason. */
export function validateRoleChange(currentRole: string, role: string, reason: string): { role?: string; reason?: string } {
  const errors: { role?: string; reason?: string } = {};
  if (!role) errors.role = 'Choose the new role';
  else if (role === currentRole) errors.role = 'Choose a role different from the current one';
  const length = reason.trim().length;
  if (length < ROLE_REASON_MIN) errors.reason = `Explain why the role is changing (at least ${ROLE_REASON_MIN} characters)`;
  else if (length > ROLE_REASON_MAX) errors.reason = `Keep the reason under ${ROLE_REASON_MAX} characters`;
  return errors;
}

export interface UserActionSet {
  approve: boolean;
  deactivate: boolean;
  reactivate: boolean;
  edit: boolean;
  resetPassword: boolean;
  remove: boolean;
  /**
   * Role changes need an approved account (a pending request gets its role when
   * approved) and are blocked for the signed-in admin, as on the server.
   */
  changeRole: boolean;
}

/**
 * What an administrator can do with `user`. Self-service limits mirror the server
 * (no disabling, deleting or demoting your own account); the "last active admin"
 * rule needs the full user list, so it is left to the server's error message.
 */
export function userActions(user: Pick<UserRow, 'id' | 'isActive' | 'lastLoginAt'>, currentUserId?: string | null): UserActionSet {
  const self = Boolean(currentUserId) && user.id === currentUserId;
  const state = accountState(user);
  return {
    approve: state === 'pending',
    deactivate: state === 'active' && !self,
    reactivate: state === 'disabled',
    edit: true,
    resetPassword: !self,
    remove: !self,
    changeRole: !self && state !== 'pending',
  };
}
