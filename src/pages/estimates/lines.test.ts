import { describe, expect, it } from 'vitest';
import type { Estimate, TaxRateRef } from '../jobs/types';
import {
  channelLabel,
  currentEstimate,
  dateAfterDays,
  defaultTaxRateId,
  draftLinesFromItems,
  findTaxRateId,
  isEstimateEditable,
  lineFromLabourRate,
  lineFromPackage,
  lineFromPart,
  totalsByType,
  validUntilPayload,
} from './utils';

const estimate = (id: string, status: Estimate['status'], createdAt: string): Estimate => ({
  id,
  estimateNumber: id,
  status,
  subtotal: 0,
  discount: 0,
  taxRate: 0,
  taxAmount: 0,
  totalAmount: 0,
  createdAt,
  serviceOrderId: 'job',
});

describe('draft line builders', () => {
  it('quotes a part at its selling price with a catalogue reference', () => {
    const l = lineFromPart({ id: 'p1', partName: 'Oil filter', partCode: 'OF-12', partPrice: 320 }, 2);
    expect(l).toMatchObject({ type: 'PART', description: 'Oil filter (OF-12)', quantity: 2, unitPrice: 320, partId: 'p1' });
  });

  it('starts labour rates and packages at one unit', () => {
    expect(lineFromLabourRate({ id: 'r1', name: 'Wheel alignment', amount: 600 })).toMatchObject({
      type: 'LABOUR',
      quantity: 1,
      unitPrice: 600,
      labourRateId: 'r1',
    });
    expect(lineFromPackage({ id: 'k1', name: 'Periodic service', labourCharge: 1800 })).toMatchObject({
      type: 'PACKAGE',
      quantity: 1,
      unitPrice: 1800,
      packageId: 'k1',
    });
  });

  it('gives each line a unique key', () => {
    const a = lineFromLabourRate({ id: 'r1', name: 'A', amount: 1 });
    const b = lineFromLabourRate({ id: 'r1', name: 'A', amount: 1 });
    expect(a.key).not.toBe(b.key);
  });

  it('copies saved items without empty references', () => {
    const lines = draftLinesFromItems([
      { id: 'i1', type: 'PART', description: 'Pads', quantity: 1, unitPrice: 900, amount: 900, partId: 'p9', labourRateId: null },
      { id: 'i2', type: 'OTHER', description: 'Towing', quantity: 1, unitPrice: 500, amount: 500 },
    ]);
    expect(lines[0]).toMatchObject({ type: 'PART', partId: 'p9' });
    expect(lines[0]).not.toHaveProperty('labourRateId');
    expect(lines[1]).not.toHaveProperty('partId');
    expect(draftLinesFromItems(undefined)).toEqual([]);
  });
});

describe('estimate state', () => {
  it('picks the newest estimate that is not superseded', () => {
    const list = [
      estimate('old', 'SUPERSEDED', '2026-12-01T00:00:00Z'),
      estimate('mid', 'REJECTED', '2026-12-02T00:00:00Z'),
      estimate('new', 'SUPERSEDED', '2026-12-03T00:00:00Z'),
    ];
    expect(currentEstimate(list)?.id).toBe('mid');
    expect(currentEstimate([])).toBeUndefined();
    expect(currentEstimate(undefined)).toBeUndefined();
  });

  it('allows editing drafts only while the job is in inspection or awaiting approval', () => {
    expect(isEstimateEditable('DRAFT', 'INSPECTION')).toBe(true);
    expect(isEstimateEditable('DRAFT', 'AWAITING_APPROVAL')).toBe(true);
    expect(isEstimateEditable('DRAFT', 'IN_PROGRESS')).toBe(false);
    expect(isEstimateEditable('SENT', 'AWAITING_APPROVAL')).toBe(false);
    expect(isEstimateEditable('DRAFT', undefined)).toBe(false);
  });
});

describe('validity dates', () => {
  it('adds calendar days in local time', () => {
    expect(dateAfterDays(15, new Date(2026, 11, 20, 10, 0))).toBe('2027-01-04');
    expect(dateAfterDays(0, new Date(2026, 1, 28, 23, 0))).toBe('2026-02-28');
  });

  it('sends the end of the chosen local day', () => {
    const iso = validUntilPayload('2026-12-31');
    const d = new Date(iso);
    expect([d.getFullYear(), d.getMonth(), d.getDate(), d.getHours(), d.getMinutes()]).toEqual([2026, 11, 31, 23, 59]);
  });
});

describe('tax rates and labels', () => {
  const rates: TaxRateRef[] = [
    { id: 'gst5', name: 'GST 5%', rate: 5, isDefault: false, isActive: true },
    { id: 'gst18', name: 'GST 18%', rate: 18, isDefault: true, isActive: true },
  ];
  it('matches a stored percentage back to a rate', () => {
    expect(findTaxRateId(rates, 18)).toBe('gst18');
    expect(findTaxRateId(rates, 12)).toBe('');
    expect(defaultTaxRateId(rates)).toBe('gst18');
    expect(defaultTaxRateId([])).toBe('');
  });
  it('labels approval channels', () => {
    expect(channelLabel('PHONE')).toBe('Phone call');
    expect(channelLabel(null)).toBe('—');
  });
});

describe('totalsByType', () => {
  it('sums line amounts per type with 2-decimal rounding', () => {
    expect(
      totalsByType([
        { type: 'LABOUR', quantity: 1.5, unitPrice: 800 },
        { type: 'PART', quantity: 3, unitPrice: 33.335 },
        { type: 'LABOUR', quantity: 1, unitPrice: 300 },
      ]),
    ).toEqual({ LABOUR: 1500, PART: 100.01, PACKAGE: 0, OTHER: 0 });
  });
});
