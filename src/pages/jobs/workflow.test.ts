import { describe, expect, it } from 'vitest';
import type { Permission } from '../../lib/types';
import type { Estimate, EstimateItem, PartUsage } from './types';
import {
  ALL_STATUSES,
  buildChecklistDraft,
  byUrgency,
  checklistCounts,
  countForStatuses,
  defaultJobTab,
  groupByArea,
  jobAbilities,
  overdueLabel,
  parseStatusList,
  quotedParts,
  suggestOverall,
  toChecklistPayload,
  validateChecklist,
  type ChecklistDraftItem,
  type JobActor,
} from './utils';

const actor = (perms: Permission[], owns = true): JobActor => ({
  can: (...p) => p.every((x) => perms.includes(x)),
  ownsJob: () => owns,
});

describe('overdueLabel', () => {
  const now = new Date('2026-12-20T12:00:00Z');
  it('labels open jobs past their promised time', () => {
    expect(overdueLabel('2026-12-20T09:00:00Z', 'IN_PROGRESS', now)).toBe('Overdue 3h');
  });
  it('is null when on time, unset or closed', () => {
    expect(overdueLabel('2026-12-20T15:00:00Z', 'IN_PROGRESS', now)).toBeNull();
    expect(overdueLabel(null, 'IN_PROGRESS', now)).toBeNull();
    expect(overdueLabel('2026-12-19T09:00:00Z', 'DELIVERED', now)).toBeNull();
  });
});

describe('countForStatuses / parseStatusList', () => {
  it('sums board counts for the given statuses, or all statuses when empty', () => {
    const counts = { PENDING: 2, INSPECTION: 3, DELIVERED: 5 };
    expect(countForStatuses(['PENDING', 'INSPECTION'], counts)).toBe(5);
    expect(countForStatuses([], counts)).toBe(10);
    expect(countForStatuses(['PENDING'], undefined)).toBeUndefined();
  });
  it('parses comma-separated statuses and drops unknown values', () => {
    expect(parseStatusList('pending, IN_PROGRESS,bogus')).toEqual(['PENDING', 'IN_PROGRESS']);
    expect(parseStatusList('')).toEqual([]);
    expect(parseStatusList(null)).toEqual([]);
  });
});

describe('defaultJobTab', () => {
  it('opens the tab holding the next piece of work', () => {
    expect(defaultJobTab('PENDING')).toBe('inspection');
    expect(defaultJobTab('AWAITING_APPROVAL')).toBe('estimates');
    expect(defaultJobTab('ON_HOLD')).toBe('work');
    expect(defaultJobTab('QUALITY_CHECK')).toBe('quality');
    expect(defaultJobTab('DELIVERED')).toBe('details');
  });
  it('covers every status', () => {
    for (const s of ALL_STATUSES) expect(['details', 'inspection', 'estimates', 'work', 'quality']).toContain(defaultJobTab(s));
  });
});

describe('jobAbilities', () => {
  it('lets the assigned mechanic progress work but not bill or deliver', () => {
    const a = jobAbilities(
      { status: 'IN_PROGRESS', mechanicId: 'm1' },
      actor(['jobs.read', 'jobs.progress', 'inspections.write', 'estimates.read']),
    );
    expect(a.work).toBe(true);
    expect(a.editNotes).toBe(true);
    expect(a.editDetails).toBe(false);
    expect(a.generateInvoice).toBe(false);
    expect(a.deliver).toBe(false);
    expect(a.assign).toBe(false);
  });
  it('blocks work on jobs the mechanic does not own', () => {
    const a = jobAbilities({ status: 'IN_PROGRESS', mechanicId: 'other' }, actor(['jobs.progress'], false));
    expect(a.work).toBe(false);
    expect(a.editNotes).toBe(false);
  });
  it('allows invoicing only for completed jobs without an active invoice', () => {
    const perms = actor(['billing.write']);
    expect(jobAbilities({ status: 'COMPLETED', mechanicId: null }, perms).generateInvoice).toBe(true);
    expect(jobAbilities({ status: 'COMPLETED', mechanicId: null, invoice: { status: 'ISSUED' } }, perms).generateInvoice).toBe(false);
    expect(jobAbilities({ status: 'COMPLETED', mechanicId: null, invoice: { status: 'CANCELLED' } }, perms).generateInvoice).toBe(true);
  });
  it('prefers the server-computed canCancel flag', () => {
    expect(jobAbilities({ status: 'PENDING', mechanicId: null, canCancel: false }, actor(['jobs.write'])).cancel).toBe(false);
    expect(jobAbilities({ status: 'PENDING', mechanicId: null }, actor(['jobs.write'])).cancel).toBe(true);
  });
  it('offers estimate decisions and feedback only in the right status', () => {
    const p = actor(['estimates.approve', 'feedback.write']);
    expect(jobAbilities({ status: 'AWAITING_APPROVAL', mechanicId: null }, p).decideEstimate).toBe(true);
    expect(jobAbilities({ status: 'APPROVED', mechanicId: null }, p).decideEstimate).toBe(false);
    expect(jobAbilities({ status: 'DELIVERED', mechanicId: null }, p).recordFeedback).toBe(true);
    expect(jobAbilities({ status: 'DELIVERED', mechanicId: null, feedback: { id: 'f' } }, p).recordFeedback).toBe(false);
  });
});

describe('inspection checklist helpers', () => {
  const template = [
    { item: 'Brake pads', area: 'Brakes' },
    { item: 'Engine oil', area: 'Engine' },
  ];

  it('builds a draft from the template when nothing is saved', () => {
    const draft = buildChecklistDraft(template, null);
    expect(draft).toHaveLength(2);
    expect(draft.every((d) => d.condition === null && !d.custom)).toBe(true);
  });

  it('keeps saved items, marks extras as custom and appends missing template items', () => {
    const draft = buildChecklistDraft(template, [
      { item: 'brake pads ', area: 'brakes', condition: 'ATTENTION', notes: 'Worn' },
      { item: 'Wiper blades', area: 'Exterior', condition: 'GOOD' },
    ]);
    expect(draft.map((d) => d.item)).toEqual(['brake pads ', 'Wiper blades', 'Engine oil']);
    expect(draft[0]).toMatchObject({ condition: 'ATTENTION', notes: 'Worn', custom: false });
    expect(draft[1].custom).toBe(true);
    expect(draft[2].condition).toBeNull();
  });

  it('counts conditions and suggests the most severe one', () => {
    const items = [{ condition: 'GOOD' as const }, { condition: 'CRITICAL' as const }, { condition: null }, { condition: 'NOT_APPLICABLE' as const }];
    expect(checklistCounts(items)).toMatchObject({ GOOD: 1, CRITICAL: 1, NOT_APPLICABLE: 1, unset: 1, total: 4 });
    expect(suggestOverall(items)).toBe('CRITICAL');
    expect(suggestOverall([{ condition: 'NOT_APPLICABLE' }, { condition: 'GOOD' }])).toBe('GOOD');
    expect(suggestOverall([])).toBe('GOOD');
  });

  it('groups rows by area in first-seen order', () => {
    const groups = groupByArea([
      { area: 'Brakes', id: 1 },
      { area: 'Engine', id: 2 },
      { area: 'Brakes', id: 3 },
      { area: ' ', id: 4 },
    ]);
    expect(groups.map((g) => g.area)).toEqual(['Brakes', 'Engine', 'General']);
    expect(groups[0].items.map((i) => i.id)).toEqual([1, 3]);
  });

  it('validates the sheet and builds the payload', () => {
    const row = (over: Partial<ChecklistDraftItem>): ChecklistDraftItem => ({
      key: 'k',
      item: 'Brake pads',
      area: 'Brakes',
      condition: 'GOOD',
      notes: '',
      custom: false,
      ...over,
    });
    expect(validateChecklist([])).toMatch(/at least one/);
    expect(validateChecklist([row({ item: ' ' })])).toMatch(/area and a name/);
    expect(validateChecklist([row({ condition: null }), row({ condition: null })])).toBe('Set a condition for 2 remaining items.');
    expect(validateChecklist([row({})])).toBeNull();
    expect(toChecklistPayload([row({ item: ' Brake pads ', notes: '  Worn  ' }), row({ notes: ' ' })])).toEqual([
      { item: 'Brake pads', area: 'Brakes', condition: 'GOOD', notes: 'Worn' },
      { item: 'Brake pads', area: 'Brakes', condition: 'GOOD' },
    ]);
  });
});

describe('quotedParts', () => {
  const item = (over: Partial<EstimateItem>): EstimateItem => ({
    id: Math.random().toString(36),
    type: 'PART',
    description: 'Oil filter',
    quantity: 1,
    unitPrice: 250,
    amount: 250,
    partId: 'p1',
    ...over,
  });
  const estimate = (status: Estimate['status'], items: EstimateItem[]): Estimate => ({
    id: status,
    estimateNumber: status,
    status,
    subtotal: 0,
    discount: 0,
    taxRate: 0,
    taxAmount: 0,
    totalAmount: 0,
    createdAt: '2026-12-01T00:00:00Z',
    serviceOrderId: 'j1',
    items,
  });
  const usage = (partId: string, quantity: number): PartUsage => ({
    id: `${partId}-${quantity}`,
    quantity,
    unitPrice: 250,
    createdAt: '2026-12-02T00:00:00Z',
    partId,
    serviceOrderId: 'j1',
  });

  it('compares approved PART lines with fitted quantities', () => {
    const rows = quotedParts(
      [
        estimate('SUPERSEDED', [item({ partId: 'old', quantity: 9 })]),
        estimate('APPROVED', [item({ quantity: 1 }), item({ quantity: 2 }), item({ partId: 'p2', description: 'Pads' }), item({ type: 'LABOUR', partId: null })]),
      ],
      [usage('p1', 2), usage('p2', 3)],
    );
    expect(rows).toEqual([
      { partId: 'p1', description: 'Oil filter', unitPrice: 250, quoted: 3, fitted: 2, remaining: 1 },
      { partId: 'p2', description: 'Pads', unitPrice: 250, quoted: 1, fitted: 3, remaining: 0 },
    ]);
  });

  it('is empty without an approved estimate', () => {
    expect(quotedParts([estimate('SENT', [item({})])], [])).toEqual([]);
    expect(quotedParts(undefined, undefined)).toEqual([]);
  });
});

describe('byUrgency', () => {
  it('orders by priority, then promised time (unset last), then age', () => {
    const jobs = [
      { id: 'normal-late', priority: 'NORMAL', promisedAt: '2026-12-21T10:00:00Z', createdAt: '2026-12-19T00:00:00Z' },
      { id: 'urgent', priority: 'URGENT', promisedAt: null, createdAt: '2026-12-20T00:00:00Z' },
      { id: 'normal-none-old', priority: 'NORMAL', promisedAt: null, createdAt: '2026-12-10T00:00:00Z' },
      { id: 'normal-soon', priority: 'NORMAL', promisedAt: '2026-12-20T15:00:00Z', createdAt: '2026-12-20T00:00:00Z' },
      { id: 'normal-none-new', priority: 'NORMAL', promisedAt: null, createdAt: '2026-12-18T00:00:00Z' },
      { id: 'low', priority: 'LOW', promisedAt: '2026-12-20T09:00:00Z', createdAt: '2026-12-01T00:00:00Z' },
    ];
    expect([...jobs].sort(byUrgency).map((j) => j.id)).toEqual([
      'urgent',
      'normal-soon',
      'normal-late',
      'normal-none-old',
      'normal-none-new',
      'low',
    ]);
  });
});
