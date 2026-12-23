import { describe, expect, it } from 'vitest';
import { formatKm, formatMinutes, normaliseCode } from './utils';

describe('formatMinutes', () => {
  it('formats hours and minutes', () => {
    expect(formatMinutes(90)).toBe('1h 30m');
    expect(formatMinutes(45)).toBe('45m');
    expect(formatMinutes(120)).toBe('2h');
  });

  it('returns a dash for empty or invalid values', () => {
    expect(formatMinutes(0)).toBe('—');
    expect(formatMinutes(null)).toBe('—');
    expect(formatMinutes(undefined)).toBe('—');
    expect(formatMinutes(Number.NaN)).toBe('—');
  });
});

describe('formatKm', () => {
  it('uses Indian digit grouping', () => {
    expect(formatKm(10000)).toBe('10,000 km');
    expect(formatKm(150000)).toBe('1,50,000 km');
  });

  it('returns a dash when not set', () => {
    expect(formatKm(null)).toBe('—');
    expect(formatKm(0)).toBe('—');
  });
});

describe('normaliseCode', () => {
  it('upper-cases and hyphenates', () => {
    expect(normaliseCode('  gen service ')).toBe('GEN-SERVICE');
    expect(normaliseCode('ac-01')).toBe('AC-01');
  });

  it('returns undefined for blanks and non-strings', () => {
    expect(normaliseCode('   ')).toBeUndefined();
    expect(normaliseCode(42)).toBeUndefined();
  });
});
