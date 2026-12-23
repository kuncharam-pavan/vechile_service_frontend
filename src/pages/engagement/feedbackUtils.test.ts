import { describe, expect, it } from 'vitest';
import { distributionRows, ratingQuery, validateResponse } from './feedbackUtils';

describe('distributionRows', () => {
  it('lists 5 to 1 stars with whole-number shares', () => {
    expect(distributionRows({ distribution: { 1: 1, 2: 0, 3: 1, 4: 3, 5: 3 } })).toEqual([
      { rating: 5, count: 3, percent: 38 },
      { rating: 4, count: 3, percent: 38 },
      { rating: 3, count: 1, percent: 13 },
      { rating: 2, count: 0, percent: 0 },
      { rating: 1, count: 1, percent: 13 },
    ]);
  });

  it('handles no reviews and missing keys', () => {
    expect(distributionRows({ distribution: {} }).every((r) => r.count === 0 && r.percent === 0)).toBe(true);
  });
});

describe('ratingQuery', () => {
  it('maps exact and minimum filters', () => {
    expect(ratingQuery('4')).toEqual({ rating: 4 });
    expect(ratingQuery('3+')).toEqual({ minRating: 3 });
    expect(ratingQuery('')).toEqual({});
    expect(ratingQuery('6')).toEqual({});
    expect(ratingQuery('abc')).toEqual({});
  });
});

describe('validateResponse', () => {
  it('requires text within the server limit', () => {
    expect(validateResponse('  ')).toMatch(/Write/);
    expect(validateResponse('x'.repeat(1001))).toMatch(/1000/);
    expect(validateResponse('Thank you for visiting!')).toBeUndefined();
  });
});
