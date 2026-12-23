import { describe, expect, it } from 'vitest';
import { isExpired, lineAmount, previewTotals, round2, toItemsPayload, validateLines, type DraftLine } from './utils';

const line = (over: Partial<DraftLine> = {}): DraftLine => ({
  key: 'k',
  type: 'LABOUR',
  description: 'General service labour',
  quantity: 1,
  unitPrice: 1500,
  ...over,
});

describe('previewTotals (mirrors backend computeTotals)', () => {
  it('applies discount before 18% GST', () => {
    const t = previewTotals(
      [
        { quantity: 1, unitPrice: 1500 },
        { quantity: 4, unitPrice: 450 },
      ],
      300,
      18,
    );
    expect(t).toEqual({ subtotal: 3300, discount: 300, taxRate: 18, taxAmount: 540, totalAmount: 3540 });
  });
  it('caps the discount at the subtotal and ignores negatives', () => {
    expect(previewTotals([{ quantity: 1, unitPrice: 100 }], 500, 18).totalAmount).toBe(0);
    expect(previewTotals([{ quantity: 1, unitPrice: 100 }], -50, 0).discount).toBe(0);
  });
  it('rounds half-up to paise', () => {
    expect(round2(1.005)).toBe(1.01);
    expect(lineAmount(2.5, 400)).toBe(1000);
    expect(lineAmount(Number.NaN, 400)).toBe(0);
    expect(previewTotals([{ quantity: 1, unitPrice: 99.99 }], 0, 18).taxAmount).toBe(18);
  });
  it('handles empty input', () => {
    expect(previewTotals([], 0, 18).totalAmount).toBe(0);
  });
});

describe('validateLines', () => {
  it('requires at least one line', () => {
    expect(validateLines([])).toMatch(/at least one/);
  });
  it('validates description, quantity, price and part selection', () => {
    expect(validateLines([line({ description: ' ' })])).toMatch(/description/);
    expect(validateLines([line({ quantity: 0 })])).toMatch(/quantity/);
    expect(validateLines([line({ unitPrice: -1 })])).toMatch(/negative/);
    expect(validateLines([line({ type: 'PART' })])).toMatch(/choose a part/);
    expect(validateLines([line({ type: 'PART', partId: 'p', quantity: 1.5 })])).toMatch(/whole number/);
    expect(validateLines([line()])).toBeNull();
  });
});

describe('toItemsPayload', () => {
  it('omits empty references and trims descriptions', () => {
    expect(toItemsPayload([line({ description: '  Brake pads  ', type: 'PART', partId: 'p1', quantity: 2, unitPrice: 1200.456 })])).toEqual([
      { type: 'PART', description: 'Brake pads', quantity: 2, unitPrice: 1200.46, partId: 'p1' },
    ]);
  });
});

describe('isExpired', () => {
  it('treats the validity date as inclusive', () => {
    const now = new Date('2026-12-11T15:00:00');
    expect(isExpired('2026-12-11', now)).toBe(false);
    expect(isExpired('2026-12-10', now)).toBe(true);
    expect(isExpired(null, now)).toBe(false);
  });
});
