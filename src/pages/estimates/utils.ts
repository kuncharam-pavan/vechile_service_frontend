import type {
  ApprovalChannel,
  Estimate,
  EstimateItem,
  EstimateStatus,
  LabourRateRef,
  LineItemType,
  PartRef,
  ServicePackageRef,
  ServiceStatus,
  TaxRateRef,
} from '../jobs/types';
import { ESTIMATE_EDITABLE_STATUSES } from '../jobs/utils';

/** Round half-up to 2 decimals, matching backend/src/common/money.ts. */
export function round2(n: number): number {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

export interface PreviewTotals {
  subtotal: number;
  discount: number;
  taxRate: number;
  taxAmount: number;
  totalAmount: number;
}

/**
 * Live preview of the totals the server will compute (backend computeTotals):
 * discount applies before tax and never exceeds the subtotal.
 */
export function previewTotals(
  lines: { quantity: number; unitPrice: number }[],
  discount: number,
  taxRate: number,
): PreviewTotals {
  const subtotal = round2(lines.reduce((s, l) => s + lineAmount(l.quantity, l.unitPrice), 0));
  const applied = round2(Math.min(Math.max(Number.isFinite(discount) ? discount : 0, 0), subtotal));
  const taxable = subtotal - applied;
  const rate = Number.isFinite(taxRate) ? taxRate : 0;
  const taxAmount = round2((taxable * rate) / 100);
  return { subtotal, discount: applied, taxRate: rate, taxAmount, totalAmount: round2(taxable + taxAmount) };
}

export function lineAmount(quantity: number, unitPrice: number): number {
  if (!Number.isFinite(quantity) || !Number.isFinite(unitPrice)) return 0;
  return round2(quantity * unitPrice);
}

export interface DraftLine {
  key: string;
  type: LineItemType;
  description: string;
  quantity: number;
  unitPrice: number;
  partId?: string;
  labourRateId?: string;
  packageId?: string;
}

/** Validation message for a draft estimate, or null when it can be submitted. */
export function validateLines(lines: DraftLine[]): string | null {
  if (lines.length === 0) return 'Add at least one line item.';
  for (const [i, l] of lines.entries()) {
    const n = i + 1;
    if (!l.description.trim()) return `Line ${n}: enter a description.`;
    if (!(l.quantity > 0)) return `Line ${n}: quantity must be greater than zero.`;
    if (l.type === 'PART' && !Number.isInteger(l.quantity)) return `Line ${n}: part quantity must be a whole number.`;
    if (!(l.unitPrice >= 0)) return `Line ${n}: unit price cannot be negative.`;
    if (l.type === 'PART' && !l.partId) return `Line ${n}: choose a part.`;
  }
  return null;
}

/** Request body items for POST/PATCH /estimates. */
export function toItemsPayload(lines: DraftLine[]) {
  return lines.map((l) => ({
    type: l.type,
    description: l.description.trim(),
    quantity: l.quantity,
    unitPrice: round2(l.unitPrice),
    ...(l.partId ? { partId: l.partId } : {}),
    ...(l.labourRateId ? { labourRateId: l.labourRateId } : {}),
    ...(l.packageId ? { packageId: l.packageId } : {}),
  }));
}

export const LINE_TYPE_LABEL: Record<LineItemType, string> = {
  LABOUR: 'Labour',
  PART: 'Part',
  PACKAGE: 'Package',
  OTHER: 'Other',
};

export const CHANNEL_OPTIONS: { value: ApprovalChannel; label: string }[] = [
  { value: 'IN_PERSON', label: 'In person' },
  { value: 'PHONE', label: 'Phone call' },
  { value: 'WHATSAPP', label: 'WhatsApp' },
  { value: 'SMS', label: 'SMS' },
  { value: 'EMAIL', label: 'E-mail' },
];

export const ESTIMATE_STATUS_TABS: { id: '' | EstimateStatus; label: string }[] = [
  { id: '', label: 'All' },
  { id: 'DRAFT', label: 'Draft' },
  { id: 'SENT', label: 'Awaiting approval' },
  { id: 'APPROVED', label: 'Approved' },
  { id: 'REJECTED', label: 'Rejected' },
  { id: 'SUPERSEDED', label: 'Superseded' },
];

export function isExpired(validUntil: string | null | undefined, now: Date = new Date()): boolean {
  if (!validUntil) return false;
  const end = new Date(validUntil);
  end.setHours(23, 59, 59, 999);
  return end.getTime() < now.getTime();
}

let seq = 0;
export function lineKey(): string {
  seq += 1;
  return `line-${Date.now().toString(36)}-${seq}`;
}

/* ───────────────────────── building draft lines */

export function blankLine(type: LineItemType): DraftLine {
  return { key: lineKey(), type, description: '', quantity: 1, unitPrice: 0 };
}

/** A part quoted at its selling price (the server snapshots the same price when no override is sent). */
export function lineFromPart(part: Pick<PartRef, 'id' | 'partName' | 'partCode' | 'partPrice'>, quantity = 1): DraftLine {
  return {
    key: lineKey(),
    type: 'PART',
    description: `${part.partName} (${part.partCode})`,
    quantity,
    unitPrice: part.partPrice,
    partId: part.id,
  };
}

/** Flat rates are one unit; hourly rates start at one hour and the quantity is the hours. */
export function lineFromLabourRate(rate: Pick<LabourRateRef, 'id' | 'name' | 'amount'>): DraftLine {
  return { key: lineKey(), type: 'LABOUR', description: rate.name, quantity: 1, unitPrice: rate.amount, labourRateId: rate.id };
}

export function lineFromPackage(pkg: Pick<ServicePackageRef, 'id' | 'name' | 'labourCharge'>): DraftLine {
  return { key: lineKey(), type: 'PACKAGE', description: pkg.name, quantity: 1, unitPrice: pkg.labourCharge, packageId: pkg.id };
}

/** Editable copy of saved estimate lines (used to edit a draft or start a revision). */
export function draftLinesFromItems(items: EstimateItem[] | undefined): DraftLine[] {
  return (items ?? []).map((i) => ({
    key: lineKey(),
    type: i.type,
    description: i.description,
    quantity: i.quantity,
    unitPrice: i.unitPrice,
    ...(i.partId ? { partId: i.partId } : {}),
    ...(i.labourRateId ? { labourRateId: i.labourRateId } : {}),
    ...(i.packageId ? { packageId: i.packageId } : {}),
  }));
}

/* ───────────────────────── estimate state */

/** The estimate the customer is currently looking at: newest that is not superseded. */
export function currentEstimate(estimates: Estimate[] | undefined): Estimate | undefined {
  if (!estimates || estimates.length === 0) return undefined;
  const sorted = [...estimates].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  return sorted.find((e) => e.status !== 'SUPERSEDED');
}

/** Drafts are editable only while the job is under inspection or awaiting approval. */
export function isEstimateEditable(status: EstimateStatus, jobStatus: ServiceStatus | undefined): boolean {
  return status === 'DRAFT' && !!jobStatus && ESTIMATE_EDITABLE_STATUSES.includes(jobStatus);
}

const pad2 = (n: number) => String(n).padStart(2, '0');

/** Local YYYY-MM-DD `days` from today. */
export function dateAfterDays(days: number, now: Date = new Date()): string {
  const d = new Date(now);
  d.setDate(d.getDate() + days);
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
}

/**
 * The validity date is inclusive: send the end of that local day so the server's
 * expiry check (validUntil < now) agrees with what the customer was told.
 */
export function validUntilPayload(day: string): string {
  const [y, m, d] = day.split('-').map(Number);
  return new Date(y, (m ?? 1) - 1, d ?? 1, 23, 59, 59, 0).toISOString();
}

/** Estimates store the tax percentage, not the rate id: find a matching active rate for editing. */
export function findTaxRateId(rates: TaxRateRef[], rate: number): string {
  return rates.find((r) => Math.abs(r.rate - rate) < 0.0001)?.id ?? '';
}

export function defaultTaxRateId(rates: TaxRateRef[]): string {
  return rates.find((r) => r.isDefault)?.id ?? '';
}

export function channelLabel(channel: ApprovalChannel | null | undefined): string {
  if (!channel) return '—';
  return CHANNEL_OPTIONS.find((c) => c.value === channel)?.label ?? channel;
}

/** Totals by line type, e.g. for the estimate summary ("Labour ₹2,400 · Parts ₹1,800"). */
export function totalsByType(lines: { type: LineItemType; quantity: number; unitPrice: number }[]): Record<LineItemType, number> {
  const out: Record<LineItemType, number> = { LABOUR: 0, PART: 0, PACKAGE: 0, OTHER: 0 };
  for (const l of lines) out[l.type] = round2(out[l.type] + lineAmount(l.quantity, l.unitPrice));
  return out;
}
