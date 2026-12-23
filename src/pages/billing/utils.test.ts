import { describe, expect, it } from 'vitest';
import {
  amountInWords,
  balanceDue,
  cancelBlocker,
  canTakePayment,
  discountAmount,
  discountLabel,
  discountPayload,
  discountState,
  emptyDiscountForm,
  invoiceTimeline,
  isBillable,
  parseAmount,
  paymentDue,
  paymentFiltersFromParams,
  paymentQuery,
  presetForRange,
  previewTotals,
  rangeForPreset,
  refundableAmount,
  refundQuery,
  taxRatePayload,
  validateDiscountForm,
  validateManualDiscount,
  validatePaymentAmount,
  validateRefund,
  validateTaxRateForm,
} from './utils';

describe('amounts', () => {
  it('parses typed amounts', () => {
    expect(parseAmount('1250.50')).toBe(1250.5);
    expect(parseAmount(' 99 ')).toBe(99);
    expect(parseAmount('')).toBeNaN();
    expect(parseAmount('abc')).toBeNaN();
  });
});

describe('invoice balance and actions', () => {
  const issued = { status: 'ISSUED' as const, totalAmount: 1180, amountPaid: 500 };

  it('computes the balance and prefers the API value', () => {
    expect(balanceDue(issued)).toBe(680);
    expect(balanceDue({ ...issued, balance: 12 })).toBe(12);
    expect(balanceDue({ ...issued, amountPaid: 2000 })).toBe(0);
    expect(balanceDue({ ...issued, status: 'CANCELLED', balance: 680 })).toBe(0);
  });

  it('only takes payments on issued invoices with a balance', () => {
    expect(canTakePayment(issued)).toBe(true);
    expect(canTakePayment({ ...issued, status: 'PARTIALLY_PAID' })).toBe(true);
    expect(canTakePayment({ ...issued, status: 'DRAFT' })).toBe(false);
    expect(canTakePayment({ ...issued, amountPaid: 1180 })).toBe(false);
  });

  it('explains why an invoice cannot be cancelled', () => {
    expect(cancelBlocker({ status: 'DRAFT', amountPaid: 0, serviceOrder: { status: 'COMPLETED' } })).toBeNull();
    expect(cancelBlocker({ status: 'ISSUED', amountPaid: 10 })).toMatch(/Refund/);
    expect(cancelBlocker({ status: 'ISSUED', amountPaid: 0, serviceOrder: { status: 'DELIVERED' } })).toMatch(/delivered/);
    expect(cancelBlocker({ status: 'CANCELLED', amountPaid: 0 })).toMatch(/already/);
  });

  it('describes the payment due date', () => {
    const now = new Date(2026, 11, 18, 10, 0);
    expect(paymentDue({ ...issued, dueAt: '2026-12-15T10:00:00' }, now)).toMatchObject({ overdue: true, tone: 'red', label: 'Overdue by 3 days' });
    expect(paymentDue({ ...issued, dueAt: '2026-12-18T18:00:00' }, now)?.label).toBe('Due today');
    expect(paymentDue({ ...issued, dueAt: '2026-12-20T10:00:00' }, now)).toMatchObject({ tone: 'amber', label: 'Due in 2 days' });
    expect(paymentDue({ ...issued, dueAt: '2026-12-30T10:00:00' }, now)).toMatchObject({ tone: 'gray', label: 'Due in 12 days' });
    expect(paymentDue({ ...issued, amountPaid: 1180, dueAt: '2026-12-15T10:00:00' }, now)).toBeNull();
    expect(paymentDue({ ...issued, dueAt: null }, now)).toBeNull();
  });

  it('identifies billable jobs', () => {
    expect(isBillable({ status: 'COMPLETED', invoice: null })).toBe(true);
    expect(isBillable({ status: 'COMPLETED', invoice: { status: 'CANCELLED' } })).toBe(true);
    expect(isBillable({ status: 'COMPLETED', invoice: { status: 'DRAFT' } })).toBe(false);
    expect(isBillable({ status: 'IN_PROGRESS' })).toBe(false);
  });
});

describe('previewTotals', () => {
  it('applies the discount before tax', () => {
    expect(previewTotals(1000, 100, 18)).toEqual({
      subtotal: 1000,
      discount: 100,
      taxable: 900,
      taxRate: 18,
      taxAmount: 162,
      totalAmount: 1062,
    });
  });

  it('never discounts more than the subtotal and rounds half-up', () => {
    expect(previewTotals(500, 900, 18).totalAmount).toBe(0);
    expect(previewTotals(10.05, 0, 10).taxAmount).toBe(1.01);
  });
});

describe('discounts', () => {
  it('caps percentage discounts and never exceeds the bill', () => {
    expect(discountAmount({ type: 'PERCENT', value: 10 }, 4500)).toBe(450);
    expect(discountAmount({ type: 'PERCENT', value: 10, maxDiscount: 300 }, 4500)).toBe(300);
    expect(discountAmount({ type: 'FLAT', value: 800 }, 500)).toBe(500);
    expect(discountAmount({ type: 'PERCENT', value: 150 }, 200)).toBe(200);
    expect(discountAmount({ type: 'FLAT', value: 100 }, 0)).toBe(0);
  });

  it('labels discount rules', () => {
    expect(discountLabel({ type: 'PERCENT', value: 12.5 })).toBe('12.5% off');
    expect(discountLabel({ type: 'PERCENT', value: 10, maxDiscount: 500 })).toMatch(/^10% off · up to ₹500\.00$/);
    expect(discountLabel({ type: 'FLAT', value: 200 })).toMatch(/^₹200\.00 off$/);
  });

  it('reports availability like the server', () => {
    const now = new Date('2026-12-18T12:00:00');
    const base = { isActive: true, usedCount: 0 };
    expect(discountState(base, now)).toBe('active');
    expect(discountState({ ...base, isActive: false }, now)).toBe('inactive');
    expect(discountState({ ...base, validFrom: '2026-12-20T00:00:00' }, now)).toBe('scheduled');
    expect(discountState({ ...base, validTo: '2026-12-17T23:59:59' }, now)).toBe('expired');
    expect(discountState({ ...base, usageLimit: 5, usedCount: 5 }, now)).toBe('exhausted');
  });

  it('validates manual discounts against the subtotal', () => {
    expect(validateManualDiscount('', 1000)).toMatch(/Enter/);
    expect(validateManualDiscount('0', 1000)).toMatch(/more than/);
    expect(validateManualDiscount('10.555', 1000)).toMatch(/2 decimal/);
    expect(validateManualDiscount('1500', 1000)).toMatch(/exceed/);
    expect(validateManualDiscount('250', null)).toBeUndefined();
    expect(validateManualDiscount('250', 1000)).toBeUndefined();
  });

  it('validates the discount form', () => {
    const ok = { ...emptyDiscountForm(), code: 'diwali-10', name: 'Diwali offer', value: '10' };
    expect(validateDiscountForm(ok)).toEqual({});
    expect(validateDiscountForm({ ...ok, code: 'A!' }).code).toBeDefined();
    expect(validateDiscountForm({ ...ok, value: '120' }).value).toMatch(/100%/);
    expect(validateDiscountForm({ ...ok, type: 'FLAT', value: '120' }).value).toBeUndefined();
    expect(validateDiscountForm({ ...ok, validFrom: '2026-12-20', validTo: '2026-12-01' }).validTo).toBeDefined();
    expect(validateDiscountForm({ ...ok, usageLimit: '2' }, 5).usageLimit).toMatch(/Already used 5/);
    expect(validateDiscountForm({ ...ok, maxDiscount: '-5' }).maxDiscount).toBeDefined();
  });

  it('builds create and edit payloads', () => {
    const form = { ...emptyDiscountForm(), code: ' diwali10 ', name: ' Diwali ', type: 'FLAT' as const, value: '200', maxDiscount: '50' };
    expect(discountPayload(form, 'create')).toEqual({ code: 'DIWALI10', name: 'Diwali', type: 'FLAT', value: 200, isActive: true });
    expect(discountPayload(form, 'edit')).toEqual({
      code: 'DIWALI10',
      name: 'Diwali',
      type: 'FLAT',
      value: 200,
      maxDiscount: null,
      validFrom: null,
      validTo: null,
      usageLimit: null,
      isActive: true,
    });
  });
});

describe('tax rates', () => {
  it('validates and builds the payload', () => {
    expect(validateTaxRateForm({ name: 'GST 18%', rate: '18', isDefault: true, isActive: true })).toEqual({});
    expect(validateTaxRateForm({ name: 'G', rate: '101', isDefault: false, isActive: true })).toMatchObject({
      name: expect.any(String),
      rate: expect.any(String),
    });
    expect(validateTaxRateForm({ name: 'Old', rate: '5', isDefault: true, isActive: false }).isDefault).toBeDefined();
    expect(taxRatePayload({ name: ' GST 5% ', rate: '5', isDefault: false, isActive: true })).toEqual({
      name: 'GST 5%',
      rate: 5,
      isDefault: false,
      isActive: true,
    });
  });
});

describe('payments and refunds', () => {
  it('limits payments to the balance', () => {
    expect(validatePaymentAmount('', 500)).toMatch(/Enter/);
    expect(validatePaymentAmount('0', 500)).toMatch(/more than/);
    expect(validatePaymentAmount('100.001', 500)).toMatch(/2 decimal/);
    expect(validatePaymentAmount('500.01', 500)).toMatch(/exceed/);
    expect(validatePaymentAmount('500', 500)).toBeUndefined();
  });

  it('computes what is refundable', () => {
    expect(refundableAmount({ status: 'COMPLETED', amount: 1000, refundedAmount: 250 })).toBe(750);
    expect(refundableAmount({ status: 'REFUNDED', amount: 1000, refundedAmount: 1000 })).toBe(0);
    expect(refundableAmount({ status: 'FAILED', amount: 1000, refundedAmount: 0 })).toBe(0);
    expect(refundableAmount({ status: 'COMPLETED', amount: 1000, refundedAmount: 0, refundable: 400 })).toBe(400);
  });

  it('limits refunds and requires a reason', () => {
    expect(validateRefund('800', 'Overcharged', 750).amount).toMatch(/at most/);
    expect(validateRefund('100', 'no', 750).reason).toMatch(/reason/);
    expect(validateRefund('750', 'Duplicate charge', 750)).toEqual({});
  });

});

describe('payments page filters', () => {
  it('reads the filters from the URL and ignores unknown methods and statuses', () => {
    expect(paymentFiltersFromParams(new URLSearchParams('method=UPI&status=REFUNDED&search=PAY-1&from=2026-12-01&to=2026-12-18'))).toEqual({
      tab: 'payments',
      search: 'PAY-1',
      from: '2026-12-01',
      to: '2026-12-18',
      method: 'UPI',
      status: 'REFUNDED',
    });
    expect(paymentFiltersFromParams(new URLSearchParams('tab=refunds&method=CHEQUE&status=LOST'))).toMatchObject({
      tab: 'refunds',
      method: '',
      status: '',
    });
    expect(paymentFiltersFromParams(new URLSearchParams('tab=other')).tab).toBe('payments');
  });

  it('builds the same query for the payment list and its summary', () => {
    const f = paymentFiltersFromParams(new URLSearchParams('method=CARD&status=COMPLETED&search=%20Asha%20&from=2026-12-01&to=2026-12-18'));
    expect(paymentQuery(f)).toEqual({ method: 'CARD', status: 'COMPLETED', search: 'Asha', from: '2026-12-01', to: '2026-12-18' });
    expect(paymentQuery(paymentFiltersFromParams(new URLSearchParams()))).toEqual({
      method: undefined,
      status: undefined,
      search: undefined,
      from: undefined,
      to: undefined,
    });
  });

  it('limits refund queries to search and dates', () => {
    const f = paymentFiltersFromParams(new URLSearchParams('tab=refunds&method=CARD&search=duplicate&from=2026-12-01'));
    expect(refundQuery(f)).toEqual({ search: 'duplicate', from: '2026-12-01', to: undefined });
  });
});

describe('date range presets', () => {
  const now = new Date(2026, 11, 18, 15, 0);

  it('computes inclusive ranges', () => {
    expect(rangeForPreset('today', now)).toEqual({ from: '2026-12-18', to: '2026-12-18' });
    expect(rangeForPreset('7d', now)).toEqual({ from: '2026-12-12', to: '2026-12-18' });
    expect(rangeForPreset('month', now)).toEqual({ from: '2026-12-01', to: '2026-12-18' });
    expect(rangeForPreset('last-month', now)).toEqual({ from: '2026-11-01', to: '2026-11-30' });
    expect(rangeForPreset('all', now)).toEqual({ from: '', to: '' });
  });

  it('recognises presets from a range', () => {
    expect(presetForRange('2026-12-01', '2026-12-18', now)).toBe('month');
    expect(presetForRange('', '', now)).toBe('all');
    expect(presetForRange('2026-10-02', '2026-10-09', now)).toBe('custom');
  });
});

describe('amountInWords', () => {
  it('uses the Indian numbering system', () => {
    expect(amountInWords(12345.5)).toBe('Rupees Twelve Thousand Three Hundred Forty-Five and Fifty Paise Only');
    expect(amountInWords(1500000)).toBe('Rupees Fifteen Lakh Only');
    expect(amountInWords(23456789)).toBe('Rupees Two Crore Thirty-Four Lakh Fifty-Six Thousand Seven Hundred Eighty-Nine Only');
    expect(amountInWords(0)).toBe('Rupees Zero Only');
    expect(amountInWords(0.75)).toBe('Seventy-Five Paise Only');
    expect(amountInWords(1180)).toBe('Rupees One Thousand One Hundred Eighty Only');
  });
});

describe('invoiceTimeline', () => {
  it('orders drafting, issue, payments and refunds chronologically', () => {
    const events = invoiceTimeline({
      createdAt: '2026-12-01T10:00:00Z',
      issuedAt: '2026-12-01T11:00:00Z',
      status: 'PARTIALLY_PAID',
      payments: [
        {
          id: 'p1',
          paymentNumber: 'PAY-2026-00001',
          amount: 500,
          method: 'UPI',
          paidAt: '2026-12-02T09:00:00Z',
          createdAt: '2026-12-02T09:00:00Z',
          receivedBy: 'Asha',
          refunds: [{ id: 'r1', amount: 100, reason: 'Overcharge', createdAt: '2026-12-03T09:00:00Z', processedBy: 'Ravi' }],
        },
      ],
    });
    expect(events.map((e) => e.id)).toEqual(['created', 'issued', 'pay-p1', 'ref-r1']);
    expect(events[2].description).toBe('PAY-2026-00001 · by Asha');
  });
});
