// Pure billing rules for the invoice, payment and pricing pages. The money rules
// mirror backend/src/invoices/billing-math.ts and backend/src/common/money.ts so
// previews match what the server will compute; the server stays the authority.

import type { Query } from '../../lib/api';
import { money, toDateInput, type Tone } from '../../lib/format';
import { dueStatus } from '../vehicles/utils';
import type { DiscountType, InvoiceStatus, PaymentMethod, PaymentStatus } from './types';

/** Round half-up to 2 decimals (1.005 → 1.01). */
export function round2(n: number): number {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

function decimalPlaces(raw: string): number {
  const [, frac = ''] = raw.trim().split('.');
  return frac.length;
}

/** Parses a rupee amount typed by the user; NaN when it is not a number. */
export function parseAmount(raw: string): number {
  const t = raw.trim();
  if (!t) return Number.NaN;
  const n = Number(t);
  return Number.isFinite(n) ? n : Number.NaN;
}

/* ───────────────────────── invoices */

/** Balance still owed: never negative, nothing once cancelled. Prefers the API's value. */
export function balanceDue(inv: { status: InvoiceStatus; totalAmount: number; amountPaid: number; balance?: number }): number {
  if (inv.status === 'CANCELLED') return 0;
  if (typeof inv.balance === 'number') return inv.balance;
  return round2(Math.max(inv.totalAmount - inv.amountPaid, 0));
}

export const INVOICE_STATUS_TABS: { id: '' | InvoiceStatus; label: string }[] = [
  { id: '', label: 'All' },
  { id: 'DRAFT', label: 'Draft' },
  { id: 'ISSUED', label: 'Issued' },
  { id: 'PARTIALLY_PAID', label: 'Partially paid' },
  { id: 'PAID', label: 'Paid' },
  { id: 'CANCELLED', label: 'Cancelled' },
];

/** Payments are taken against issued invoices that still have a balance. */
export function canTakePayment(inv: { status: InvoiceStatus; totalAmount: number; amountPaid: number; balance?: number }): boolean {
  return (inv.status === 'ISSUED' || inv.status === 'PARTIALLY_PAID') && balanceDue(inv) > 0;
}

/** Why an invoice cannot be cancelled (backend rules), or null when it can. */
export function cancelBlocker(inv: { status: InvoiceStatus; amountPaid: number; serviceOrder?: { status: string } }): string | null {
  if (inv.status === 'CANCELLED') return 'This invoice is already cancelled.';
  if (inv.amountPaid > 0) return 'Payments are recorded on this invoice. Refund them before cancelling.';
  if (inv.serviceOrder?.status === 'DELIVERED') return 'The vehicle has been delivered, so its invoice can no longer be cancelled.';
  return null;
}

export interface PaymentDue {
  tone: Tone;
  label: string;
  overdue: boolean;
}

/** Due-date wording for an invoice that still has a balance; null when nothing is due. */
export function paymentDue(
  inv: { status: InvoiceStatus; dueAt?: string | null; totalAmount: number; amountPaid: number; balance?: number },
  now: Date = new Date(),
): PaymentDue | null {
  if (!canTakePayment(inv) || !inv.dueAt) return null;
  const due = dueStatus(inv.dueAt, now, 3);
  if (due.days === null) return null;
  if (due.state === 'overdue') {
    const d = Math.abs(due.days);
    return { tone: 'red', label: `Overdue by ${d} ${d === 1 ? 'day' : 'days'}`, overdue: true };
  }
  if (due.state === 'today') return { tone: 'amber', label: 'Due today', overdue: false };
  return {
    tone: due.state === 'soon' ? 'amber' : 'gray',
    label: `Due in ${due.days} ${due.days === 1 ? 'day' : 'days'}`,
    overdue: false,
  };
}

/** A COMPLETED job can be billed when it has no invoice, or only a cancelled one. */
export function isBillable(job: { status: string; invoice?: { status: InvoiceStatus } | null }): boolean {
  return job.status === 'COMPLETED' && (!job.invoice || job.invoice.status === 'CANCELLED');
}

export interface PreviewTotals {
  subtotal: number;
  discount: number;
  taxable: number;
  taxRate: number;
  taxAmount: number;
  totalAmount: number;
}

/** Discount before tax, capped at the subtotal (backend computeTotals). */
export function previewTotals(subtotal: number, discount: number, taxRate: number): PreviewTotals {
  const base = round2(Number.isFinite(subtotal) ? Math.max(subtotal, 0) : 0);
  const applied = round2(Math.min(Math.max(Number.isFinite(discount) ? discount : 0, 0), base));
  const rate = Number.isFinite(taxRate) ? taxRate : 0;
  const taxable = round2(base - applied);
  const taxAmount = round2((taxable * rate) / 100);
  return { subtotal: base, discount: applied, taxable, taxRate: rate, taxAmount, totalAmount: round2(taxable + taxAmount) };
}

/** Validates a manual flat discount against the bill subtotal (when known). */
export function validateManualDiscount(raw: string, subtotal: number | null): string | undefined {
  const amount = parseAmount(raw);
  if (Number.isNaN(amount)) return 'Enter the discount amount.';
  if (amount <= 0) return 'The discount must be more than ₹0 (choose "No discount" to remove it).';
  if (decimalPlaces(raw) > 2) return 'Use at most 2 decimal places.';
  if (subtotal !== null && amount > subtotal) return `The discount cannot exceed the subtotal of ${money(subtotal)}.`;
  return undefined;
}

/* ───────────────────────── discounts */

export interface DiscountRule {
  type: DiscountType;
  value: number;
  maxDiscount?: number | null;
}

/** What a discount takes off a bill of `base`: PERCENT capped by maxDiscount, never more than the base. */
export function discountAmount(rule: DiscountRule, base: number): number {
  if (!(base > 0) || !(rule.value > 0)) return 0;
  let amount = rule.type === 'PERCENT' ? (base * Math.min(rule.value, 100)) / 100 : rule.value;
  if (rule.type === 'PERCENT' && rule.maxDiscount != null) amount = Math.min(amount, rule.maxDiscount);
  return round2(Math.min(amount, base));
}

/** "10% off · up to ₹500" / "₹200 off" */
export function discountLabel(rule: DiscountRule): string {
  if (rule.type === 'FLAT') return `${money(rule.value)} off`;
  const pct = `${Number(rule.value.toFixed(2))}% off`;
  return rule.maxDiscount != null ? `${pct} · up to ${money(rule.maxDiscount)}` : pct;
}

export type DiscountState = 'active' | 'inactive' | 'scheduled' | 'expired' | 'exhausted';

export interface DiscountAvailability {
  isActive: boolean;
  validFrom?: string | null;
  validTo?: string | null;
  usageLimit?: number | null;
  usedCount: number;
}

/** Whether a code can be applied right now (same order of checks as the server). */
export function discountState(d: DiscountAvailability, now: Date = new Date()): DiscountState {
  if (!d.isActive) return 'inactive';
  if (d.validFrom && now.getTime() < new Date(d.validFrom).getTime()) return 'scheduled';
  if (d.validTo && now.getTime() > new Date(d.validTo).getTime()) return 'expired';
  if (d.usageLimit != null && d.usedCount >= d.usageLimit) return 'exhausted';
  return 'active';
}

export const DISCOUNT_STATE_META: Record<DiscountState, { label: string; tone: Tone }> = {
  active: { label: 'Active', tone: 'green' },
  scheduled: { label: 'Scheduled', tone: 'blue' },
  expired: { label: 'Expired', tone: 'gray' },
  exhausted: { label: 'Limit reached', tone: 'amber' },
  inactive: { label: 'Inactive', tone: 'gray' },
};

export interface DiscountForm {
  code: string;
  name: string;
  type: DiscountType;
  value: string;
  maxDiscount: string;
  validFrom: string;
  validTo: string;
  usageLimit: string;
  isActive: boolean;
}

export const emptyDiscountForm = (): DiscountForm => ({
  code: '',
  name: '',
  type: 'PERCENT',
  value: '',
  maxDiscount: '',
  validFrom: '',
  validTo: '',
  usageLimit: '',
  isActive: true,
});

export function discountToForm(d: {
  code: string;
  name: string;
  type: DiscountType;
  value: number;
  maxDiscount?: number | null;
  validFrom?: string | null;
  validTo?: string | null;
  usageLimit?: number | null;
  isActive: boolean;
}): DiscountForm {
  return {
    code: d.code,
    name: d.name,
    type: d.type,
    value: String(d.value),
    maxDiscount: d.maxDiscount != null ? String(d.maxDiscount) : '',
    validFrom: toDateInput(d.validFrom),
    validTo: toDateInput(d.validTo),
    usageLimit: d.usageLimit != null ? String(d.usageLimit) : '',
    isActive: d.isActive,
  };
}

export const normaliseDiscountCode = (value: string) => value.trim().toUpperCase().replace(/\s+/g, '');

export type FormErrors<T> = Partial<Record<keyof T, string>>;

/** Mirrors backend CreateDiscountDto plus the service rules (≤ 100 %, window, usage). */
export function validateDiscountForm(f: DiscountForm, usedCount = 0): FormErrors<DiscountForm> {
  const errors: FormErrors<DiscountForm> = {};
  if (!/^[A-Z0-9_-]{3,20}$/.test(normaliseDiscountCode(f.code))) {
    errors.code = 'Use 3–20 letters, digits, "-" or "_".';
  }
  const name = f.name.trim();
  if (name.length < 2 || name.length > 80) errors.name = 'Name must be 2–80 characters.';

  const value = parseAmount(f.value);
  if (Number.isNaN(value) || value <= 0) errors.value = f.type === 'PERCENT' ? 'Enter a percentage above 0.' : 'Enter an amount above ₹0.';
  else if (decimalPlaces(f.value) > 2) errors.value = 'Use at most 2 decimal places.';
  else if (f.type === 'PERCENT' && value > 100) errors.value = 'A percentage discount cannot exceed 100%.';

  if (f.type === 'PERCENT' && f.maxDiscount.trim()) {
    const cap = parseAmount(f.maxDiscount);
    if (Number.isNaN(cap) || cap <= 0) errors.maxDiscount = 'The cap must be more than ₹0.';
    else if (decimalPlaces(f.maxDiscount) > 2) errors.maxDiscount = 'Use at most 2 decimal places.';
  }

  if (f.validFrom && f.validTo && f.validFrom > f.validTo) errors.validTo = 'The end date must be on or after the start date.';

  if (f.usageLimit.trim()) {
    const limit = Number(f.usageLimit);
    if (!Number.isInteger(limit) || limit < 1) errors.usageLimit = 'Enter a whole number of at least 1.';
    else if (limit < usedCount) errors.usageLimit = `Already used ${usedCount} times — the limit cannot be lower.`;
  }
  return errors;
}

/** POST/PATCH /discounts body. On edit, cleared optional values are sent as null to clear them. */
export function discountPayload(f: DiscountForm, mode: 'create' | 'edit'): Record<string, unknown> {
  const clear = mode === 'edit' ? null : undefined;
  const payload: Record<string, unknown> = {
    code: normaliseDiscountCode(f.code),
    name: f.name.trim(),
    type: f.type,
    value: round2(Number(f.value)),
    maxDiscount: f.type === 'PERCENT' && f.maxDiscount.trim() ? round2(Number(f.maxDiscount)) : clear,
    validFrom: f.validFrom || clear,
    validTo: f.validTo || clear,
    usageLimit: f.usageLimit.trim() ? Number(f.usageLimit) : clear,
    isActive: f.isActive,
  };
  return Object.fromEntries(Object.entries(payload).filter(([, v]) => v !== undefined));
}

/* ───────────────────────── tax rates */

export interface TaxRateForm {
  name: string;
  rate: string;
  isDefault: boolean;
  isActive: boolean;
}

export const emptyTaxRateForm = (): TaxRateForm => ({ name: '', rate: '', isDefault: false, isActive: true });

export function validateTaxRateForm(f: TaxRateForm): FormErrors<TaxRateForm> {
  const errors: FormErrors<TaxRateForm> = {};
  const name = f.name.trim();
  if (name.length < 2 || name.length > 40) errors.name = 'Name must be 2–40 characters.';
  const rate = parseAmount(f.rate);
  if (Number.isNaN(rate) || rate < 0 || rate > 100) errors.rate = 'Enter a rate between 0 and 100.';
  else if (decimalPlaces(f.rate) > 2) errors.rate = 'Use at most 2 decimal places.';
  if (f.isDefault && !f.isActive) errors.isDefault = 'The default tax rate must be active.';
  return errors;
}

export function taxRatePayload(f: TaxRateForm) {
  return { name: f.name.trim(), rate: round2(Number(f.rate)), isDefault: f.isDefault, isActive: f.isActive };
}

/** "18%" / "12.5%" */
export const percent = (rate: number) => `${Number(rate.toFixed(2))}%`;

/* ───────────────────────── payments & refunds */

export const PAYMENT_METHOD_LABEL: Record<PaymentMethod, string> = {
  CASH: 'Cash',
  UPI: 'UPI',
  CARD: 'Card',
  BANK_TRANSFER: 'Bank transfer',
  OTHER: 'Other',
};

export const PAYMENT_METHOD_OPTIONS = (Object.keys(PAYMENT_METHOD_LABEL) as PaymentMethod[]).map((value) => ({
  value,
  label: PAYMENT_METHOD_LABEL[value],
}));

export const PAYMENT_STATUS_OPTIONS: { value: PaymentStatus; label: string }[] = [
  { value: 'COMPLETED', label: 'Completed' },
  { value: 'REFUNDED', label: 'Fully refunded' },
  { value: 'PENDING', label: 'Pending' },
  { value: 'FAILED', label: 'Failed' },
];

/** Methods that normally carry a gateway / UPI / bank reference. */
export const needsReference = (method: PaymentMethod) => method === 'UPI' || method === 'CARD' || method === 'BANK_TRANSFER';

/** Only completed payments can be refunded, up to what has not been refunded yet. */
export function refundableAmount(p: { status: PaymentStatus; amount: number; refundedAmount: number; refundable?: number }): number {
  if (typeof p.refundable === 'number') return p.refundable;
  if (p.status !== 'COMPLETED') return 0;
  return round2(Math.max(p.amount - p.refundedAmount, 0));
}

/** Validates a payment against the invoice balance. */
export function validatePaymentAmount(raw: string, balance: number): string | undefined {
  const amount = parseAmount(raw);
  if (Number.isNaN(amount)) return 'Enter the amount received.';
  if (amount <= 0) return 'The amount must be more than ₹0.';
  if (decimalPlaces(raw) > 2) return 'Use at most 2 decimal places.';
  if (round2(amount) > round2(balance)) return `The amount cannot exceed the balance due of ${money(balance)}.`;
  return undefined;
}

export function validateRefund(raw: string, reason: string, refundable: number): { amount?: string; reason?: string } {
  const errors: { amount?: string; reason?: string } = {};
  const amount = parseAmount(raw);
  if (Number.isNaN(amount)) errors.amount = 'Enter the amount to refund.';
  else if (amount <= 0) errors.amount = 'The refund must be more than ₹0.';
  else if (decimalPlaces(raw) > 2) errors.amount = 'Use at most 2 decimal places.';
  else if (round2(amount) > round2(refundable)) errors.amount = `You can refund at most ${money(refundable)} on this payment.`;
  const r = reason.trim();
  if (r.length < 3) errors.reason = 'Give a reason (at least 3 characters).';
  else if (r.length > 500) errors.reason = 'Keep the reason under 500 characters.';
  return errors;
}

export type PaymentsTab = 'payments' | 'refunds';

/** Filters of the payments page, as read from its URL. */
export interface PaymentFilters {
  tab: PaymentsTab;
  search: string;
  /** Inclusive YYYY-MM-DD bounds ('' = open). */
  from: string;
  to: string;
  method: PaymentMethod | '';
  status: PaymentStatus | '';
}

/** Reads the page filters from the URL; unknown methods/statuses are ignored. */
export function paymentFiltersFromParams(params: URLSearchParams): PaymentFilters {
  const method = params.get('method') ?? '';
  const status = params.get('status') ?? '';
  return {
    tab: params.get('tab') === 'refunds' ? 'refunds' : 'payments',
    search: params.get('search') ?? '',
    from: params.get('from') ?? '',
    to: params.get('to') ?? '',
    method: PAYMENT_METHOD_OPTIONS.find((o) => o.value === method)?.value ?? '',
    status: PAYMENT_STATUS_OPTIONS.find((o) => o.value === status)?.value ?? '',
  };
}

/** Filters shared by GET /payments and GET /payments/summary, so the totals match the list. */
export function paymentQuery(f: PaymentFilters): Query {
  return {
    method: f.method || undefined,
    status: f.status || undefined,
    search: f.search.trim() || undefined,
    from: f.from || undefined,
    to: f.to || undefined,
  };
}

/** Filters shared by GET /payments/refunds and GET /payments/refunds/summary. */
export function refundQuery(f: PaymentFilters): Query {
  return { search: f.search.trim() || undefined, from: f.from || undefined, to: f.to || undefined };
}

/* ───────────────────────── date ranges */

export type RangePreset = 'all' | 'today' | '7d' | '30d' | 'month' | 'last-month' | 'custom';

export const RANGE_PRESETS: { value: RangePreset; label: string }[] = [
  { value: 'all', label: 'All time' },
  { value: 'today', label: 'Today' },
  { value: '7d', label: 'Last 7 days' },
  { value: '30d', label: 'Last 30 days' },
  { value: 'month', label: 'This month' },
  { value: 'last-month', label: 'Last month' },
  { value: 'custom', label: 'Custom range' },
];

/** Inclusive YYYY-MM-DD bounds for a preset (local dates). */
export function rangeForPreset(preset: RangePreset, now: Date = new Date()): { from: string; to: string } {
  const y = now.getFullYear();
  const m = now.getMonth();
  const d = now.getDate();
  const today = toDateInput(now);
  switch (preset) {
    case 'today':
      return { from: today, to: today };
    case '7d':
      return { from: toDateInput(new Date(y, m, d - 6)), to: today };
    case '30d':
      return { from: toDateInput(new Date(y, m, d - 29)), to: today };
    case 'month':
      return { from: toDateInput(new Date(y, m, 1)), to: today };
    case 'last-month':
      return { from: toDateInput(new Date(y, m - 1, 1)), to: toDateInput(new Date(y, m, 0)) };
    default:
      return { from: '', to: '' };
  }
}

/** Which preset a from/to pair corresponds to ('custom' when none). */
export function presetForRange(from: string, to: string, now: Date = new Date()): RangePreset {
  for (const { value } of RANGE_PRESETS) {
    if (value === 'custom') continue;
    const r = rangeForPreset(value, now);
    if (r.from === from && r.to === to) return value;
  }
  return 'custom';
}

/* ───────────────────────── amount in words (Indian numbering) */

const ONES = [
  '',
  'One',
  'Two',
  'Three',
  'Four',
  'Five',
  'Six',
  'Seven',
  'Eight',
  'Nine',
  'Ten',
  'Eleven',
  'Twelve',
  'Thirteen',
  'Fourteen',
  'Fifteen',
  'Sixteen',
  'Seventeen',
  'Eighteen',
  'Nineteen',
];
const TENS = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];

function twoDigits(n: number): string {
  if (n < 20) return ONES[n];
  return TENS[Math.floor(n / 10)] + (n % 10 ? `-${ONES[n % 10]}` : '');
}

function threeDigits(n: number): string {
  const h = Math.floor(n / 100);
  const rest = n % 100;
  return [h ? `${ONES[h]} Hundred` : '', rest ? twoDigits(rest) : ''].filter(Boolean).join(' ');
}

function integerWords(n: number): string {
  if (n === 0) return 'Zero';
  const parts: string[] = [];
  const crore = Math.floor(n / 10_000_000);
  let rest = n % 10_000_000;
  if (crore) parts.push(`${integerWords(crore)} Crore`);
  const lakh = Math.floor(rest / 100_000);
  rest %= 100_000;
  if (lakh) parts.push(`${twoDigits(lakh)} Lakh`);
  const thousand = Math.floor(rest / 1000);
  rest %= 1000;
  if (thousand) parts.push(`${twoDigits(thousand)} Thousand`);
  if (rest) parts.push(threeDigits(rest));
  return parts.join(' ');
}

/** 12345.5 → "Rupees Twelve Thousand Three Hundred Forty-Five and Fifty Paise Only" */
export function amountInWords(amount: number): string {
  const totalPaise = Math.round(Math.abs(Number.isFinite(amount) ? amount : 0) * 100);
  const rupees = Math.floor(totalPaise / 100);
  const paise = totalPaise % 100;
  if (rupees === 0 && paise > 0) return `${twoDigits(paise)} Paise Only`;
  return `Rupees ${integerWords(rupees)}${paise ? ` and ${twoDigits(paise)} Paise` : ''} Only`;
}

/* ───────────────────────── invoice activity */

export interface InvoiceEvent {
  id: string;
  title: string;
  description?: string;
  at: string;
  tone: Tone;
}

/** Chronological activity for an invoice: drafted, issued, payments, refunds. */
export function invoiceTimeline(inv: {
  createdAt: string;
  issuedAt?: string | null;
  status: InvoiceStatus;
  updatedAt?: string;
  payments: {
    id: string;
    paymentNumber?: string | null;
    amount: number;
    method: PaymentMethod;
    paidAt?: string | null;
    createdAt: string;
    receivedBy?: string | null;
    refunds?: { id: string; amount: number; reason: string; createdAt: string; processedBy?: string | null }[];
  }[];
}): InvoiceEvent[] {
  const events: InvoiceEvent[] = [{ id: 'created', title: 'Draft created', at: inv.createdAt, tone: 'gray' }];
  if (inv.issuedAt) events.push({ id: 'issued', title: 'Invoice issued', at: inv.issuedAt, tone: 'blue' });
  for (const p of inv.payments) {
    events.push({
      id: `pay-${p.id}`,
      title: `${money(p.amount)} received · ${PAYMENT_METHOD_LABEL[p.method]}`,
      description: [p.paymentNumber, p.receivedBy ? `by ${p.receivedBy}` : null].filter(Boolean).join(' · ') || undefined,
      at: p.paidAt ?? p.createdAt,
      tone: 'green',
    });
    for (const r of p.refunds ?? []) {
      events.push({
        id: `ref-${r.id}`,
        title: `${money(r.amount)} refunded`,
        description: [r.reason, r.processedBy ? `by ${r.processedBy}` : null].filter(Boolean).join(' · '),
        at: r.createdAt,
        tone: 'violet',
      });
    }
  }
  if (inv.status === 'CANCELLED' && inv.updatedAt) {
    events.push({ id: 'cancelled', title: 'Invoice cancelled', at: inv.updatedAt, tone: 'red' });
  }
  return events.sort((a, b) => new Date(a.at).getTime() - new Date(b.at).getTime());
}
