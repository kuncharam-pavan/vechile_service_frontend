import { describe, expect, it } from 'vitest';
import { PASSWORD_RULE, emailProblem, nameProblem, passwordProblem, passwordStrength, phoneProblem } from './password';

describe('passwordProblem (mirrors the backend rule)', () => {
  it('reports the first unmet requirement', () => {
    expect(passwordProblem('')).toBe('Enter a password');
    expect(passwordProblem('abc1')).toBe('Use at least 8 characters');
    expect(passwordProblem('a1'.repeat(37))).toBe('Use at most 72 characters');
    expect(passwordProblem('12345678')).toBe('Include at least one letter');
    expect(passwordProblem('abcdefgh')).toBe('Include at least one number');
    expect(passwordProblem('service24')).toBeNull();
  });

  it('agrees with PASSWORD_RULE', () => {
    for (const p of ['', 'abc1', '12345678', 'abcdefgh', 'service24', 'Garage#2026']) {
      expect(passwordProblem(p) === null).toBe(PASSWORD_RULE.test(p));
    }
  });
});

describe('passwordStrength', () => {
  it('scores empty and rule-breaking passwords low', () => {
    expect(passwordStrength('').score).toBe(0);
    expect(passwordStrength('abcdefgh')).toMatchObject({ score: 1, label: 'Too weak' });
  });

  it('rewards length, mixed case and symbols', () => {
    expect(passwordStrength('service24')).toMatchObject({ score: 2, label: 'Fair' });
    expect(passwordStrength('Service24')).toMatchObject({ score: 3, label: 'Good' });
    expect(passwordStrength('Service#2026x')).toMatchObject({ score: 4, label: 'Strong' });
  });

  it('penalises repeated characters and common prefixes', () => {
    expect(passwordStrength('Password1').score).toBe(2);
    expect(passwordStrength('Aaaa1111bb').score).toBe(2);
  });

  it('reports the checklist', () => {
    const { checks } = passwordStrength('abc');
    expect(checks.map((c) => c.met)).toEqual([false, true, false, false]);
  });
});

describe('field checks', () => {
  it('validates e-mail', () => {
    expect(emailProblem(' ')).toBe('Enter your e-mail address');
    expect(emailProblem('advisor@')).toBe('Enter a valid e-mail address');
    expect(emailProblem(' advisor@apex.in ')).toBeNull();
  });

  it('treats phone as optional and mirrors the backend pattern', () => {
    expect(phoneProblem('')).toBeNull();
    expect(phoneProblem('+91 98765-43210')).toBeNull();
    expect(phoneProblem('12345')).not.toBeNull();
    expect(phoneProblem('98765abc43')).not.toBeNull();
  });

  it('validates the name', () => {
    expect(nameProblem('')).toBe('Enter your full name');
    expect(nameProblem('A')).toBe('Name is too short');
    expect(nameProblem('Asha Rao')).toBeNull();
  });
});
