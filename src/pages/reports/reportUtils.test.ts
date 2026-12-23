import { describe, expect, it } from 'vitest';
import { presetRange, rangeToQuery, toCsv, validateRange, ymd } from './reportUtils';

describe('presetRange', () => {
  const now = new Date(2026, 11, 11, 18, 45); // 11 Dec 2026, local

  it('covers the last N days including today', () => {
    expect(presetRange('7d', now)).toEqual({ from: '2026-12-05', to: '2026-12-11' });
    expect(presetRange('30d', now)).toEqual({ from: '2026-11-12', to: '2026-12-11' });
    expect(presetRange('90d', now)).toEqual({ from: '2026-09-13', to: '2026-12-11' });
  });

  it('starts "this month" on the 1st', () => {
    expect(presetRange('month', now)).toEqual({ from: '2026-12-01', to: '2026-12-11' });
  });

  it('formats local dates', () => {
    expect(ymd(new Date(2026, 0, 5))).toBe('2026-01-05');
  });
});

describe('validateRange', () => {
  it('accepts a valid range', () => expect(validateRange({ from: '2026-01-01', to: '2026-01-31' })).toBeUndefined());
  it('rejects inverted ranges', () => expect(validateRange({ from: '2026-02-01', to: '2026-01-01' })).toMatch(/on or before/));
  it('rejects ranges over 366 days', () => expect(validateRange({ from: '2024-01-01', to: '2025-12-31' })).toMatch(/366/));
  it('requires both dates', () => expect(validateRange({ from: '', to: '2026-01-01' })).toMatch(/both/));
});

describe('rangeToQuery', () => {
  it('makes the end date inclusive', () => {
    const q = rangeToQuery({ from: '2026-12-01', to: '2026-12-11' });
    const from = new Date(q.from);
    const to = new Date(q.to);
    expect(from.getHours()).toBe(0);
    expect(to.getHours()).toBe(23);
    expect(to.getMinutes()).toBe(59);
    expect(to.getDate()).toBe(11);
  });
});

describe('toCsv', () => {
  const rows = [
    { name: 'Oil change, synthetic', count: 3, note: 'said "great"' },
    { name: '=HYPERLINK("x")', count: 1, note: null },
  ];
  const csv = toCsv(rows, [
    { header: 'Service', value: (r) => r.name },
    { header: 'Count', value: (r) => r.count },
    { header: 'Note', value: (r) => r.note },
  ]);

  it('writes a header and CRLF rows', () => {
    expect(csv.split('\r\n')).toHaveLength(3);
    expect(csv.startsWith('Service,Count,Note')).toBe(true);
  });

  it('quotes commas and doubles quotes', () => {
    expect(csv).toContain('"Oil change, synthetic",3,"said ""great"""');
  });

  it('neutralises formula injection and blanks nulls', () => {
    expect(csv.split('\r\n')[2]).toBe(`"'=HYPERLINK(""x"")",1,`);
  });
});
