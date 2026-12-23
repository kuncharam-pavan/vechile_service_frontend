import { describe, expect, it } from 'vitest';
import {
  MAX_RANGE_DAYS,
  daysBetween,
  firstName,
  formatHours,
  greeting,
  groupStatuses,
  isOverdue,
  monthLabel,
  parseLocalDate,
  periodQuery,
  spansYears,
  ymd,
} from './dashboardUtils';

const today = new Date(2026, 11, 20, 15, 0);

describe('periodQuery', () => {
  it('builds the last N days ending today (inclusive)', () => {
    expect(periodQuery('7', { from: '', to: '' }, today)).toEqual({ query: { from: '2026-12-14', to: '2026-12-20' }, error: null });
    expect(periodQuery('30', { from: '', to: '' }, today).query).toEqual({ from: '2026-11-21', to: '2026-12-20' });
  });

  it('validates a custom range', () => {
    expect(periodQuery('custom', { from: '', to: '2026-12-01' }, today).error).toBe('Choose a start and an end date');
    expect(periodQuery('custom', { from: '2026-13-01', to: '2026-12-01' }, today).error).toBe('Enter valid dates');
    expect(periodQuery('custom', { from: '2026-12-10', to: '2026-12-01' }, today).error).toBe(
      'The start date must be on or before the end date',
    );
    expect(periodQuery('custom', { from: '2024-01-01', to: '2026-12-01' }, today).error).toBe(`Choose at most ${MAX_RANGE_DAYS} days`);
    expect(periodQuery('custom', { from: '2026-12-01', to: '2026-12-10' }, today)).toEqual({
      query: { from: '2026-12-01', to: '2026-12-10' },
      error: null,
    });
  });
});

describe('date helpers', () => {
  it('parses and formats local dates', () => {
    expect(ymd(new Date(2026, 0, 5))).toBe('2026-01-05');
    expect(parseLocalDate('2026-02')?.getDate()).toBe(1);
    expect(parseLocalDate('20-02-2026')).toBeNull();
    expect(daysBetween('2026-12-01', '2026-12-01')).toBe(1);
    expect(daysBetween('2026-01-01', '2026-12-31')).toBe(365);
  });

  it('labels months, with the year when the series spans years', () => {
    expect(spansYears(['2025-12', '2026-01'])).toBe(true);
    expect(spansYears(['2026-01', '2026-02'])).toBe(false);
    expect(monthLabel('2026-12', true)).toMatch(/'26$/);
    expect(monthLabel('nope')).toBe('nope');
  });
});

describe('groupStatuses', () => {
  it('folds every open status into a workflow stage', () => {
    const stages = groupStatuses([
      { status: 'PENDING', count: 2 },
      { status: 'INSPECTION', count: 1 },
      { status: 'AWAITING_APPROVAL', count: 3 },
      { status: 'IN_PROGRESS', count: 4 },
      { status: 'READY_FOR_DELIVERY', count: 1 },
      { status: 'COMPLETED', count: 1 },
    ]);
    expect(stages).toEqual([
      { label: 'Checked in', value: 2 },
      { label: 'Inspection & approval', value: 4 },
      { label: 'In service', value: 4 },
      { label: 'On hold', value: 0 },
      { label: 'Quality check', value: 0 },
      { label: 'Ready for delivery', value: 2 },
    ]);
  });
});

describe('small formatters', () => {
  it('greets by time of day', () => {
    expect(greeting(9)).toBe('Good morning');
    expect(greeting(14)).toBe('Good afternoon');
    expect(greeting(20)).toBe('Good evening');
  });

  it('extracts first names and formats hours', () => {
    expect(firstName('  Asha  Rao ')).toBe('Asha');
    expect(firstName(null)).toBe('');
    expect(formatHours(5.25)).toBe('5.3 h');
    expect(formatHours(50)).toBe('2.1 days');
    expect(formatHours(null)).toBe('—');
  });

  it('flags overdue promises', () => {
    expect(isOverdue('2026-12-20T10:00:00', today)).toBe(true);
    expect(isOverdue('2026-12-21T10:00:00', today)).toBe(false);
    expect(isOverdue(null, today)).toBe(false);
  });
});
