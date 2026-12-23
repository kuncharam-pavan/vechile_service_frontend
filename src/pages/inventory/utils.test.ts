import { describe, expect, it } from 'vitest';
import type { PurchaseLine, PurchaseOrder, PurchasePayload } from './types';
import {
  addLine,
  buildPurchaseUpdatePayload,
  expectedDateInput,
  isPurchaseOverdue,
  lineAmount,
  purchaseTimeline,
  purchaseTotal,
  purchaseUnits,
  signed,
  stockPercent,
  stockState,
  validateAdjustment,
  validatePurchase,
} from './utils';

const line = (over: Partial<PurchaseLine> = {}): PurchaseLine => ({
  partId: 'p1',
  partName: 'Oil filter',
  partCode: 'OF-01',
  availableStock: 4,
  quantity: 2,
  unitCost: 150.5,
  ...over,
});

describe('stock helpers', () => {
  it('classifies stock levels', () => {
    expect(stockState({ availableStock: 0, minimumStock: 5 })).toBe('out');
    expect(stockState({ availableStock: 5, minimumStock: 5 })).toBe('low');
    expect(stockState({ availableStock: 6, minimumStock: 5 })).toBe('ok');
  });

  it('computes a bounded fill percentage', () => {
    expect(stockPercent({ availableStock: 5, minimumStock: 5 })).toBe(50);
    expect(stockPercent({ availableStock: 50, minimumStock: 5 })).toBe(100);
    expect(stockPercent({ availableStock: 0, minimumStock: 0 })).toBe(0);
  });
});

describe('purchase totals', () => {
  it('multiplies and rounds line amounts', () => {
    expect(lineAmount(3, 0.1)).toBe(0.3);
    expect(lineAmount(2, 150.5)).toBe(301);
  });

  it('sums lines', () => {
    expect(purchaseTotal([line(), line({ partId: 'p2', quantity: 1, unitCost: 99.99 })])).toBe(400.99);
    expect(purchaseTotal([])).toBe(0);
  });
});

describe('validatePurchase', () => {
  it('requires a supplier and lines', () => {
    expect(validatePurchase('', [line()])).toMatch(/supplier/i);
    expect(validatePurchase('s1', [])).toMatch(/at least one/i);
  });

  it('rejects duplicate parts, bad quantities and negative costs', () => {
    expect(validatePurchase('s1', [line(), line()])).toMatch(/twice/);
    expect(validatePurchase('s1', [line({ quantity: 0 })])).toMatch(/Quantity/);
    expect(validatePurchase('s1', [line({ quantity: 1.5 })])).toMatch(/Quantity/);
    expect(validatePurchase('s1', [line({ unitCost: -1 })])).toMatch(/negative/);
  });

  it('accepts a valid draft', () => {
    expect(validatePurchase('s1', [line()])).toBeUndefined();
  });
});

describe('addLine', () => {
  const part = { id: 'p9', partName: 'Brake pad', partCode: 'BP-9', availableStock: 2, costPrice: 820, partPrice: 1200 };

  it('adds a new line pre-filled with the cost price', () => {
    const lines = addLine([], part);
    expect(lines).toHaveLength(1);
    expect(lines[0]).toMatchObject({ partId: 'p9', quantity: 1, unitCost: 820 });
  });

  it('increments quantity when the part is already listed', () => {
    const lines = addLine(addLine([], part), part);
    expect(lines).toHaveLength(1);
    expect(lines[0].quantity).toBe(2);
  });
});

describe('validateAdjustment', () => {
  it('validates quantity, available stock and note', () => {
    expect(validateAdjustment('in', 0, 'count', 5)).toMatch(/at least 1/);
    expect(validateAdjustment('out', 6, 'damaged', 5)).toMatch(/Only 5/);
    expect(validateAdjustment('in', 2, 'ab', 5)).toMatch(/reason/);
    expect(validateAdjustment('out', 5, 'damaged in storage', 5)).toBeUndefined();
  });
});

describe('signed', () => {
  it('formats signed quantities', () => {
    expect(signed(5)).toBe('+5');
    expect(signed(-3)).toBe('−3');
    expect(signed(0)).toBe('0');
  });
});

describe('purchase order helpers', () => {
  const base = {
    createdAt: '2026-12-01T10:00:00.000Z',
    orderDate: '2026-12-01T10:00:00.000Z',
    receivedAt: null,
    expectedAt: null,
    updatedAt: '2026-12-05T10:00:00.000Z',
  };

  it('sums units and ignores invalid quantities', () => {
    expect(purchaseUnits([{ quantity: 3 }, { quantity: 2 }])).toBe(5);
    expect(purchaseUnits([{ quantity: Number.NaN }, { quantity: 1 }])).toBe(1);
    expect(purchaseUnits(undefined)).toBe(0);
  });

  it('flags ordered purchases past their expected day only', () => {
    const now = new Date(2026, 11, 10, 9, 0);
    expect(isPurchaseOverdue({ status: 'ORDERED', expectedAt: '2026-12-09' }, now)).toBe(true);
    expect(isPurchaseOverdue({ status: 'ORDERED', expectedAt: new Date(2026, 11, 10, 18).toISOString() }, now)).toBe(false);
    expect(isPurchaseOverdue({ status: 'RECEIVED', expectedAt: '2026-12-01' }, now)).toBe(false);
    expect(isPurchaseOverdue({ status: 'ORDERED', expectedAt: null }, now)).toBe(false);
  });

  it('builds the status timeline for each state', () => {
    expect(purchaseTimeline({ ...base, status: 'DRAFT' }).map((s) => s.state)).toEqual(['current', 'upcoming', 'upcoming']);
    const ordered = purchaseTimeline({ ...base, status: 'ORDERED', orderDate: '2026-12-02T10:00:00.000Z', expectedAt: '2026-12-08' });
    expect(ordered.map((s) => s.state)).toEqual(['done', 'done', 'current']);
    expect(ordered[2].at).toBe('2026-12-08');
    const received = purchaseTimeline({ ...base, status: 'RECEIVED', receivedAt: '2026-12-07T10:00:00.000Z' });
    expect(received[2]).toMatchObject({ label: 'Received into stock', state: 'done' });
  });

  it('shows the placed step only for orders cancelled after placing', () => {
    expect(purchaseTimeline({ ...base, status: 'CANCELLED' }).map((s) => s.id)).toEqual(['created', 'cancelled']);
    expect(purchaseTimeline({ ...base, status: 'CANCELLED', orderDate: '2026-12-03T10:00:00.000Z' }).map((s) => s.id)).toEqual([
      'created',
      'ordered',
      'cancelled',
    ]);
  });
});

describe('buildPurchaseUpdatePayload', () => {
  // A local-midnight timestamp, so the form shows 2026-12-24 in any time zone.
  const expected = new Date(2026, 11, 24).toISOString();
  const draft: Pick<PurchaseOrder, 'supplierId' | 'expectedAt' | 'notes' | 'items'> = {
    supplierId: 's1',
    expectedAt: expected,
    notes: 'Deliver to bay 2',
    items: [
      { id: 'i1', partId: 'p1', quantity: 2, unitCost: 150.5, amount: 301 },
      { id: 'i2', partId: 'p2', quantity: 1, unitCost: 99.99, amount: 99.99 },
    ],
  };
  // What the form submits when nothing was touched.
  const unchanged: PurchasePayload = {
    supplierId: 's1',
    expectedAt: '2026-12-24',
    notes: 'Deliver to bay 2',
    items: [
      { partId: 'p1', quantity: 2, unitCost: 150.5 },
      { partId: 'p2', quantity: 1, unitCost: 99.99 },
    ],
  };

  it('starts the form from the saved expected date as YYYY-MM-DD', () => {
    expect(expectedDateInput(draft)).toBe('2026-12-24');
    expect(expectedDateInput({ expectedAt: null })).toBe('');
    expect(expectedDateInput(undefined)).toBe('');
  });

  it('omits everything that did not change', () => {
    expect(buildPurchaseUpdatePayload(draft, unchanged)).toEqual({});
    expect(buildPurchaseUpdatePayload({ ...draft, notes: 'Deliver to bay 2  ' }, unchanged)).toEqual({});
  });

  it('sends null for a cleared expected date and cleared notes', () => {
    expect(buildPurchaseUpdatePayload(draft, { ...unchanged, expectedAt: undefined, notes: undefined })).toEqual({
      expectedAt: null,
      notes: null,
    });
  });

  it('sends edited values, with the date as YYYY-MM-DD', () => {
    expect(buildPurchaseUpdatePayload(draft, { ...unchanged, supplierId: 's2', expectedAt: '2027-01-05', notes: ' Call before delivery ' })).toEqual({
      supplierId: 's2',
      expectedAt: '2027-01-05',
      notes: 'Call before delivery',
    });
  });

  it('sends the whole item list only when an item changed', () => {
    const items = [{ partId: 'p1', quantity: 3, unitCost: 150.5 }, unchanged.items[1]];
    expect(buildPurchaseUpdatePayload(draft, { ...unchanged, items })).toEqual({ items });
    expect(buildPurchaseUpdatePayload(draft, { ...unchanged, items: [unchanged.items[0]] })).toEqual({ items: [unchanged.items[0]] });
    expect(buildPurchaseUpdatePayload(draft, { ...unchanged, items: [unchanged.items[1], unchanged.items[0]] })).toHaveProperty('items');
  });

  it('adds values a draft did not have yet and leaves empty ones out', () => {
    const bare = { ...draft, expectedAt: null, notes: null };
    expect(buildPurchaseUpdatePayload(bare, { ...unchanged, expectedAt: undefined, notes: undefined })).toEqual({});
    expect(buildPurchaseUpdatePayload(bare, { ...unchanged, expectedAt: '2026-12-30', notes: undefined })).toEqual({ expectedAt: '2026-12-30' });
  });
});
