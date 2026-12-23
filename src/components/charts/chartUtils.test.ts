import { describe, expect, it } from 'vitest';
import {
  CHART_COLORS,
  barPath,
  describeSeries,
  isEmptySeries,
  nearestIndex,
  niceTicks,
  percent,
  pickTickIndices,
} from './chartUtils';

describe('niceTicks', () => {
  it('produces round steps from a zero baseline', () => {
    expect(niceTicks(0, 87)).toEqual([0, 25, 50, 75, 100]);
    expect(niceTicks(3, 9)).toEqual([0, 2.5, 5, 7.5, 10]);
  });

  it('keeps steps whole for counts', () => {
    const ticks = niceTicks(0, 3, 4, true);
    expect(ticks.every((t) => Number.isInteger(t))).toBe(true);
    expect(ticks[0]).toBe(0);
    expect(ticks[ticks.length - 1]).toBeGreaterThanOrEqual(3);
  });

  it('handles an all-zero series', () => {
    expect(niceTicks(0, 0)).toEqual([0, 0.25, 0.5, 0.75, 1]);
    expect(niceTicks(0, 0, 4, true)).toEqual([0, 1, 2, 3, 4]);
  });

  it('covers negative values', () => {
    const ticks = niceTicks(-40, 60);
    expect(ticks[0]).toBeLessThanOrEqual(-40);
    expect(ticks).toContain(0);
    expect(ticks[ticks.length - 1]).toBeGreaterThanOrEqual(60);
  });
});

describe('pickTickIndices', () => {
  it('returns every index when they fit', () => {
    expect(pickTickIndices(4, 6)).toEqual([0, 1, 2, 3]);
  });
  it('spreads indices with a whole-number step and keeps both ends', () => {
    expect(pickTickIndices(31, 5)).toEqual([0, 8, 16, 30]);
    expect(pickTickIndices(13, 5)).toEqual([0, 3, 6, 9, 12]);
  });
  it('never puts two labels on neighbouring points when thinning', () => {
    // 14 days in room for 10 labels: rounding a fractional step used to pick 12 and 13 ("20 Dec21 Dec").
    for (const [count, max] of [[14, 10], [15, 8], [31, 12], [90, 11], [7, 4]]) {
      const picked = pickTickIndices(count, max);
      expect(picked[0]).toBe(0);
      expect(picked[picked.length - 1]).toBe(count - 1);
      expect(picked.length).toBeLessThanOrEqual(max);
      const step = Math.ceil((count - 1) / (max - 1));
      for (let i = 1; i < picked.length; i++) expect(picked[i] - picked[i - 1]).toBeGreaterThanOrEqual(step);
    }
  });
  it('handles degenerate inputs', () => {
    expect(pickTickIndices(0, 5)).toEqual([]);
    expect(pickTickIndices(10, 1)).toEqual([9]);
  });
});

describe('isEmptySeries', () => {
  it('treats no rows or all zeros as empty', () => {
    expect(isEmptySeries([])).toBe(true);
    expect(isEmptySeries([{ value: 0 }, { value: 0 }])).toBe(true);
    expect(isEmptySeries([{ value: 0 }, { value: 3 }])).toBe(false);
  });
});

describe('nearestIndex', () => {
  it('snaps to the closest evenly spaced point and clamps', () => {
    expect(nearestIndex(0, 0, 100, 5)).toBe(0);
    expect(nearestIndex(60, 0, 100, 5)).toBe(2);
    expect(nearestIndex(500, 0, 100, 5)).toBe(4);
    expect(nearestIndex(-20, 0, 100, 5)).toBe(0);
    expect(nearestIndex(42, 0, 100, 1)).toBe(0);
  });
});

describe('barPath', () => {
  it('draws nothing for a zero-height bar', () => {
    expect(barPath(10, 20, 100, 100)).toBe('');
  });
  it('rounds only the data end of a positive bar', () => {
    const d = barPath(10, 20, 40, 100);
    expect(d.startsWith('M 10 100')).toBe(true);
    expect(d).toContain('V 44');
    expect(d.endsWith('V 100 Z')).toBe(true);
  });
  it('limits the radius for very short bars', () => {
    expect(barPath(0, 20, 98, 100)).toContain('V 100');
  });
});

describe('percent and describeSeries', () => {
  it('formats shares', () => {
    expect(percent(1, 4)).toBe('25%');
    expect(percent(1, 500)).toBe('<1%');
    expect(percent(3, 0)).toBe('0%');
  });

  it('summarises a series for screen readers', () => {
    const text = describeSeries('Revenue', [
      { label: 'Mon', value: 10 },
      { label: 'Tue', value: 30 },
      { label: 'Wed', value: 20 },
    ], String);
    expect(text).toBe('Revenue: 3 points from Mon to Wed. Highest 30 (Tue), lowest 10 (Mon), total 60.');
    expect(describeSeries('Revenue', [], String)).toBe('Revenue: no data.');
  });
});

describe('CHART_COLORS', () => {
  it('starts with the brand accent and has distinct entries', () => {
    expect(CHART_COLORS[0]).toBe('#f2602b');
    expect(new Set(CHART_COLORS).size).toBe(CHART_COLORS.length);
  });
});
