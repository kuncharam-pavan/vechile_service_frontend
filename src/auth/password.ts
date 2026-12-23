/* Client-side mirrors of the backend auth rules (backend/src/auth/DTO/auth.dto.ts). */

/** 8–72 characters with at least one letter and one digit. */
export const PASSWORD_RULE = /^(?=.*[A-Za-z])(?=.*\d).{8,72}$/;
export const PHONE_RULE = /^[0-9+\-\s]{7,15}$/;
export const EMAIL_RULE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** First unmet password requirement, or null when the password is acceptable. */
export function passwordProblem(password: string): string | null {
  if (!password) return 'Enter a password';
  if (password.length < 8) return 'Use at least 8 characters';
  if (password.length > 72) return 'Use at most 72 characters';
  if (!/[A-Za-z]/.test(password)) return 'Include at least one letter';
  if (!/\d/.test(password)) return 'Include at least one number';
  return null;
}

export interface PasswordStrength {
  /** 0 (empty) … 4 (strong). */
  score: 0 | 1 | 2 | 3 | 4;
  label: '' | 'Too weak' | 'Fair' | 'Good' | 'Strong';
  /** Requirement checklist for the meter. */
  checks: { label: string; met: boolean }[];
}

/** Heuristic strength for the meter; anything failing the rule scores at most 1. */
export function passwordStrength(password: string): PasswordStrength {
  const checks = [
    { label: '8+ characters', met: password.length >= 8 },
    { label: 'A letter', met: /[A-Za-z]/.test(password) },
    { label: 'A number', met: /\d/.test(password) },
    { label: 'Mixed case or symbol (bonus)', met: (/[a-z]/.test(password) && /[A-Z]/.test(password)) || /[^A-Za-z0-9]/.test(password) },
  ];
  if (!password) return { score: 0, label: '', checks };
  if (!PASSWORD_RULE.test(password)) return { score: 1, label: 'Too weak', checks };
  let points = 0;
  if (password.length >= 12) points++;
  if (/[a-z]/.test(password) && /[A-Z]/.test(password)) points++;
  if (/[^A-Za-z0-9]/.test(password)) points++;
  if (/(.)\1{2,}/.test(password) || /^(?:password|qwerty|12345678|abc12345)/i.test(password)) points = Math.max(0, points - 1);
  const score = (points >= 2 ? 4 : points === 1 ? 3 : 2) as 2 | 3 | 4;
  return { score, label: score === 4 ? 'Strong' : score === 3 ? 'Good' : 'Fair', checks };
}

export function emailProblem(email: string): string | null {
  const v = email.trim();
  if (!v) return 'Enter your e-mail address';
  if (v.length > 120 || !EMAIL_RULE.test(v)) return 'Enter a valid e-mail address';
  return null;
}

/** Optional phone: empty is fine, otherwise 7–15 digits, spaces, + or -. */
export function phoneProblem(phone: string): string | null {
  const v = phone.trim();
  if (!v) return null;
  return PHONE_RULE.test(v) ? null : 'Use 7–15 digits (spaces, + and - allowed)';
}

export function nameProblem(name: string): string | null {
  const v = name.trim();
  if (!v) return 'Enter your full name';
  if (v.length < 2) return 'Name is too short';
  if (v.length > 80) return 'Use at most 80 characters';
  return null;
}
