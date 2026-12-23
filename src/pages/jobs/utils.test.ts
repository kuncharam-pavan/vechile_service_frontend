import { describe, expect, it } from 'vitest';
import {
  ageLabel,
  deliveryBlockers,
  invoiceBalance,
  isOverdue,
  LABOUR_RATE_CARD_REQUIRED,
  labourAmountPreview,
  labourFormProblem,
  labourRequestBody,
  lifecycleIndex,
  LIFECYCLE,
  manualTransitions,
  nextStepHint,
  parsePriority,
  priorityTone,
  transitionLabel,
  type LabourDraft,
} from './utils';
import type { InvoiceSummary } from './types';

const invoice = (over: Partial<InvoiceSummary> = {}): InvoiceSummary => ({
  id: 'inv',
  invoiceNumber: 'INV-2026-00001',
  status: 'ISSUED',
  totalAmount: 1180,
  amountPaid: 0,
  ...over,
});

describe('lifecycleIndex', () => {
  it('orders the happy path', () => {
    expect(lifecycleIndex('PENDING')).toBe(0);
    expect(lifecycleIndex('DELIVERED')).toBe(LIFECYCLE.length - 1);
  });
  it('places ON_HOLD at the in-progress step and CANCELLED outside', () => {
    expect(lifecycleIndex('ON_HOLD')).toBe(lifecycleIndex('IN_PROGRESS'));
    expect(lifecycleIndex('CANCELLED')).toBe(-1);
  });
});

describe('manualTransitions', () => {
  it('uses allowedTransitions from the API and drops system-only targets', () => {
    expect(
      manualTransitions({
        status: 'IN_PROGRESS',
        mechanicId: 'm1',
        allowedTransitions: ['ON_HOLD', 'QUALITY_CHECK', 'CANCELLED', 'COMPLETED'],
      }),
    ).toEqual(['ON_HOLD', 'QUALITY_CHECK']);
  });
  it('hides "start work" until a technician is assigned', () => {
    expect(manualTransitions({ status: 'APPROVED', mechanicId: null })).toEqual(['ON_HOLD']);
    expect(manualTransitions({ status: 'APPROVED', mechanicId: 'm1' })).toEqual(['IN_PROGRESS', 'ON_HOLD']);
  });
  it('falls back to the client mirror when the API sends none', () => {
    expect(manualTransitions({ status: 'PENDING', mechanicId: null })).toEqual(['INSPECTION']);
    expect(manualTransitions({ status: 'AWAITING_APPROVAL', mechanicId: null })).toEqual([]);
    expect(manualTransitions({ status: 'DELIVERED', mechanicId: 'm1' })).toEqual([]);
  });
});

describe('transitionLabel', () => {
  it('labels resume vs start', () => {
    expect(transitionLabel('ON_HOLD', 'IN_PROGRESS')).toBe('Resume work');
    expect(transitionLabel('APPROVED', 'IN_PROGRESS')).toBe('Start work');
    expect(transitionLabel('PENDING', 'INSPECTION')).toBe('Start inspection');
  });
});

describe('deliveryBlockers', () => {
  it('is empty only when ready and fully paid', () => {
    expect(deliveryBlockers({ status: 'READY_FOR_DELIVERY', invoice: invoice({ status: 'PAID', amountPaid: 1180 }) })).toEqual([]);
  });
  it('explains a missing or unpaid invoice', () => {
    expect(deliveryBlockers({ status: 'READY_FOR_DELIVERY', invoice: invoice() })[0]).toMatch(/Payment pending/);
    expect(deliveryBlockers({ status: 'COMPLETED', invoice: null })[0]).toMatch(/not been generated/);
    expect(deliveryBlockers({ status: 'COMPLETED', invoice: invoice({ status: 'DRAFT' }) })[0]).toMatch(/draft/);
  });
  it('treats a cancelled invoice as missing', () => {
    expect(deliveryBlockers({ status: 'COMPLETED', invoice: invoice({ status: 'CANCELLED' }) })[0]).toMatch(/not been generated/);
  });
  it('requires earlier stages to be finished', () => {
    expect(deliveryBlockers({ status: 'IN_PROGRESS', invoice: null })).toContain(
      'Work, quality check and billing must be completed first.',
    );
  });
});

describe('helpers', () => {
  it('computes invoice balance', () => {
    expect(invoiceBalance(invoice({ amountPaid: 500 }))).toBe(680);
    expect(invoiceBalance(invoice({ balance: 10 }))).toBe(10);
    expect(invoiceBalance(null)).toBe(0);
  });
  it('formats ages', () => {
    const now = new Date('2026-12-11T12:00:00Z');
    expect(ageLabel('2026-12-11T11:15:00Z', now)).toBe('45m');
    expect(ageLabel('2026-12-11T07:00:00Z', now)).toBe('5h');
    expect(ageLabel('2026-12-09T08:00:00Z', now)).toBe('2d 4h');
    expect(ageLabel('2026-12-09T12:00:00Z', now)).toBe('2d');
  });
  it('flags overdue promises only for open jobs', () => {
    const now = new Date('2026-12-11T12:00:00Z');
    expect(isOverdue('2026-12-10T12:00:00Z', 'IN_PROGRESS', now)).toBe(true);
    expect(isOverdue('2026-12-10T12:00:00Z', 'DELIVERED', now)).toBe(false);
    expect(isOverdue(null, 'IN_PROGRESS', now)).toBe(false);
  });
  it('maps priority tones', () => {
    expect(priorityTone('URGENT')).toBe('red');
    expect(priorityTone('NORMAL')).toBe('blue');
  });
  it('gives a next step for every status', () => {
    expect(nextStepHint({ status: 'APPROVED', mechanicId: null })).toMatch(/Assign a technician/);
    expect(nextStepHint({ status: 'READY_FOR_DELIVERY', mechanicId: 'm', invoice: invoice() })).toMatch(/Collect the payment/);
    expect(nextStepHint({ status: 'COMPLETED', mechanicId: 'm', invoice: null })).toMatch(/Generate the invoice/);
  });
});

describe('add-labour form', () => {
  const draft = (over: Partial<LabourDraft> = {}): LabourDraft => ({
    rateId: '',
    description: 'Replace front brake pads',
    hours: '1.5',
    rate: '800',
    mechanicId: '',
    ...over,
  });
  const HOURS = 'Hours must be between 0.01 and 999.';

  describe('labourFormProblem', () => {
    it('requires a rate-card pick when pricing is rate-card only', () => {
      expect(labourFormProblem(draft(), true)).toBe(LABOUR_RATE_CARD_REQUIRED);
      expect(LABOUR_RATE_CARD_REQUIRED).toBe('Pick a labour rate from the rate card. A service advisor can add custom-priced labour.');
      // Checked before anything else, even an empty form.
      expect(labourFormProblem(draft({ description: '', hours: '', rate: '' }), true)).toBe(LABOUR_RATE_CARD_REQUIRED);
      expect(labourFormProblem(draft({ rateId: 'lr1' }), true)).toBeNull();
    });

    it('does not check the rate when the rate card sets it', () => {
      expect(labourFormProblem(draft({ rateId: 'lr1', rate: '' }), true)).toBeNull();
      expect(labourFormProblem(draft({ rateId: 'lr1', rate: '-5' }), true)).toBeNull();
    });

    it('allows custom labour with or without a rate card when pricing is open', () => {
      expect(labourFormProblem(draft(), false)).toBeNull();
      expect(labourFormProblem(draft({ rateId: 'lr1', rate: '950' }), false)).toBeNull();
      expect(labourFormProblem(draft({ rate: '0' }), false)).toBeNull();
    });

    it('requires a rate of zero or more for custom pricing', () => {
      const RATE = 'Enter the rate (zero or more).';
      expect(labourFormProblem(draft({ rate: '' }), false)).toBe(RATE);
      expect(labourFormProblem(draft({ rate: '   ' }), false)).toBe(RATE);
      expect(labourFormProblem(draft({ rate: '-1' }), false)).toBe(RATE);
      expect(labourFormProblem(draft({ rate: 'abc' }), false)).toBe(RATE);
    });

    it('requires a description', () => {
      expect(labourFormProblem(draft({ description: '   ' }), false)).toBe('Describe the work or pick a labour rate.');
      expect(labourFormProblem(draft({ rateId: 'lr1', description: '' }), true)).toBe('Describe the work or pick a labour rate.');
    });

    it('keeps hours within 0.01–999 as they will be sent (rounded to 2 dp)', () => {
      for (const ok of ['0.01', '0.005', '1', '999', '999.004']) {
        expect(labourFormProblem(draft({ hours: ok }), false)).toBeNull();
      }
      for (const bad of ['', '0', '0.004', '-1', '999.01', '1000', 'two']) {
        expect(labourFormProblem(draft({ hours: bad }), false)).toBe(HOURS);
      }
    });
  });

  describe('labourRequestBody', () => {
    it('omits the rate for rate-card-only callers and sends the rate-card id', () => {
      const body = labourRequestBody(draft({ rateId: 'lr1', rate: '800' }), true);
      expect(body).toEqual({ description: 'Replace front brake pads', hours: 1.5, labourRateId: 'lr1' });
      expect('rate' in body).toBe(false);
    });

    it('sends a custom rate when pricing is open', () => {
      expect(labourRequestBody(draft(), false)).toEqual({ description: 'Replace front brake pads', hours: 1.5, rate: 800 });
      expect(labourRequestBody(draft({ rateId: 'lr1', rate: '950' }), false)).toEqual({
        description: 'Replace front brake pads',
        hours: 1.5,
        rate: 950,
        labourRateId: 'lr1',
      });
    });

    it('trims the description and rounds hours and rate to 2 dp', () => {
      expect(labourRequestBody(draft({ description: '  Wheel alignment ', hours: '1.236', rate: '499.999' }), false)).toEqual({
        description: 'Wheel alignment',
        hours: 1.24,
        rate: 500,
      });
    });

    it('includes the technician only when one was picked', () => {
      expect(labourRequestBody(draft(), false)).not.toHaveProperty('mechanicId');
      expect(labourRequestBody(draft({ mechanicId: 'm2' }), false).mechanicId).toBe('m2');
      expect(labourRequestBody(draft({ rateId: 'lr1', mechanicId: 'm2' }), true).mechanicId).toBe('m2');
    });
  });

  it('previews the amount, 0 until hours and rate are valid', () => {
    expect(labourAmountPreview({ hours: '1.5', rate: '800' })).toBe(1200);
    expect(labourAmountPreview({ hours: '0.333', rate: '100' })).toBe(33.3);
    expect(labourAmountPreview({ hours: '', rate: '800' })).toBe(0);
    expect(labourAmountPreview({ hours: '2', rate: '' })).toBe(0);
  });
});

describe('parsePriority', () => {
  it('accepts known priorities case-insensitively and drops anything else', () => {
    expect(parsePriority('URGENT')).toBe('URGENT');
    expect(parsePriority(' high ')).toBe('HIGH');
    expect(parsePriority('bogus')).toBe('');
    expect(parsePriority('')).toBe('');
    expect(parsePriority(null)).toBe('');
  });
});
