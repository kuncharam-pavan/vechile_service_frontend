import { toDateInput } from '../../lib/format';
import type { MovementType, Part, PurchaseLine, PurchaseOrder, PurchasePayload, PurchaseStatus, PurchaseUpdatePayload } from './types';

export function round2(n: number): number {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

export type StockState = 'out' | 'low' | 'ok';

/** Out of stock, at/below the reorder level, or healthy. */
export function stockState(part: Pick<Part, 'availableStock' | 'minimumStock'>): StockState {
  if (part.availableStock <= 0) return 'out';
  if (part.availableStock <= part.minimumStock) return 'low';
  return 'ok';
}

/**
 * Fill level for the stock bar: twice the reorder level counts as "full", so a
 * part sitting exactly on its minimum shows a half bar.
 */
export function stockPercent(part: Pick<Part, 'availableStock' | 'minimumStock'>): number {
  const target = Math.max(part.minimumStock * 2, 1);
  return Math.max(0, Math.min(100, Math.round((part.availableStock / target) * 100)));
}

export function lineAmount(quantity: number, unitCost: number): number {
  return round2((Number.isFinite(quantity) ? quantity : 0) * (Number.isFinite(unitCost) ? unitCost : 0));
}

export function purchaseTotal(lines: Pick<PurchaseLine, 'quantity' | 'unitCost'>[]): number {
  return round2(lines.reduce((sum, l) => sum + lineAmount(l.quantity, l.unitCost), 0));
}

/** Returns the first problem with a purchase-order draft, or undefined when it is valid. */
export function validatePurchase(supplierId: string, lines: PurchaseLine[]): string | undefined {
  if (!supplierId) return 'Choose a supplier.';
  if (lines.length === 0) return 'Add at least one part.';
  const seen = new Set<string>();
  for (const l of lines) {
    if (seen.has(l.partId)) return `${l.partName} is listed twice.`;
    seen.add(l.partId);
    if (!Number.isInteger(l.quantity) || l.quantity < 1) return `Quantity for ${l.partName} must be a whole number of at least 1.`;
    if (!Number.isFinite(l.unitCost) || l.unitCost < 0) return `Unit cost for ${l.partName} cannot be negative.`;
    if (round2(l.unitCost) !== l.unitCost) return `Unit cost for ${l.partName} can have at most 2 decimals.`;
  }
  return undefined;
}

/** Adds a part to the builder, or bumps its quantity if it is already there. */
export function addLine(lines: PurchaseLine[], part: Pick<Part, 'id' | 'partName' | 'partCode' | 'availableStock' | 'costPrice' | 'partPrice'>): PurchaseLine[] {
  const existing = lines.find((l) => l.partId === part.id);
  if (existing) {
    return lines.map((l) => (l.partId === part.id ? { ...l, quantity: l.quantity + 1 } : l));
  }
  return [
    ...lines,
    {
      partId: part.id,
      partName: part.partName,
      partCode: part.partCode,
      availableStock: part.availableStock,
      quantity: 1,
      unitCost: round2(part.costPrice > 0 ? part.costPrice : 0),
    },
  ];
}

/** "+5" / "−3" with a real minus sign. */
export function signed(n: number): string {
  if (n > 0) return `+${n}`;
  if (n < 0) return `−${Math.abs(n)}`;
  return '0';
}

export const MOVEMENT_LABELS: Record<MovementType, string> = {
  PURCHASE: 'Purchase',
  SERVICE_USAGE: 'Used on job',
  RETURN: 'Returned',
  ADJUSTMENT: 'Adjustment',
};

export const MOVEMENT_OPTIONS = (Object.keys(MOVEMENT_LABELS) as MovementType[]).map((value) => ({
  value,
  label: MOVEMENT_LABELS[value],
}));

export const PURCHASE_STATUS_TABS: { id: '' | PurchaseStatus; label: string }[] = [
  { id: '', label: 'All' },
  { id: 'DRAFT', label: 'Draft' },
  { id: 'ORDERED', label: 'Ordered' },
  { id: 'RECEIVED', label: 'Received' },
  { id: 'CANCELLED', label: 'Cancelled' },
];

/** Validates a manual stock adjustment; `direction` decides the sign. */
export function validateAdjustment(
  direction: 'in' | 'out',
  quantity: number,
  note: string,
  available: number,
): string | undefined {
  if (!Number.isInteger(quantity) || quantity < 1) return 'Enter a whole quantity of at least 1.';
  if (direction === 'out' && quantity > available) return `Only ${available} in stock — you cannot remove ${quantity}.`;
  if (note.trim().length < 3) return 'Give a reason for the adjustment (at least 3 characters).';
  return undefined;
}

/** The expected-delivery value the purchase-order form starts from (YYYY-MM-DD, or '' when not set). */
export const expectedDateInput = (po: Pick<PurchaseOrder, 'expectedAt'> | undefined) => toDateInput(po?.expectedAt);

function sameItems(a: PurchasePayload['items'], b: PurchasePayload['items']): boolean {
  return (
    a.length === b.length &&
    a.every((x, i) => x.partId === b[i].partId && x.quantity === b[i].quantity && round2(x.unitCost) === round2(b[i].unitCost))
  );
}

/**
 * PATCH /purchases/:id body for an edited draft: only the fields that changed.
 * A cleared expected date or cleared notes are sent as null so the server
 * clears them; the item list is sent (whole) only when it changed.
 */
export function buildPurchaseUpdatePayload(
  original: Pick<PurchaseOrder, 'supplierId' | 'expectedAt' | 'notes' | 'items'>,
  edited: PurchasePayload,
): PurchaseUpdatePayload {
  const payload: PurchaseUpdatePayload = {};
  if (edited.supplierId !== original.supplierId) payload.supplierId = edited.supplierId;

  const expectedBefore = expectedDateInput(original) || null;
  const expectedAfter = edited.expectedAt || null;
  if (expectedAfter !== expectedBefore) payload.expectedAt = expectedAfter;

  const notesBefore = original.notes?.trim() || null;
  const notesAfter = edited.notes?.trim() || null;
  if (notesAfter !== notesBefore) payload.notes = notesAfter;

  const itemsBefore = (original.items ?? []).map((i) => ({ partId: i.partId, quantity: i.quantity, unitCost: i.unitCost }));
  if (!sameItems(itemsBefore, edited.items)) payload.items = edited.items;
  return payload;
}

/** Total units across purchase-order lines. */
export function purchaseUnits(items: { quantity: number }[] | null | undefined): number {
  return (items ?? []).reduce((sum, i) => sum + (Number.isFinite(i.quantity) ? i.quantity : 0), 0);
}

/** An ordered purchase whose expected delivery date has passed. */
export function isPurchaseOverdue(
  po: Pick<PurchaseOrder, 'status' | 'expectedAt'>,
  now: Date = new Date(),
): boolean {
  if (po.status !== 'ORDERED' || !po.expectedAt) return false;
  const expected = new Date(po.expectedAt);
  if (Number.isNaN(expected.getTime())) return false;
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const expectedDay = new Date(expected.getFullYear(), expected.getMonth(), expected.getDate()).getTime();
  return expectedDay < startOfToday;
}

export type PurchaseStepState = 'done' | 'current' | 'upcoming' | 'cancelled';

export interface PurchaseStep {
  id: 'created' | 'ordered' | 'received' | 'cancelled';
  label: string;
  at: string | null;
  state: PurchaseStepState;
}

/**
 * Status timeline for a purchase order. The API resets `orderDate` when a draft
 * is placed, so a cancelled order whose orderDate is later than its creation was
 * placed with the supplier before it was cancelled.
 */
export function purchaseTimeline(
  po: Pick<PurchaseOrder, 'status' | 'createdAt' | 'orderDate' | 'receivedAt' | 'expectedAt' | 'updatedAt'>,
): PurchaseStep[] {
  const created: PurchaseStep = { id: 'created', label: 'Draft created', at: po.createdAt, state: 'done' };
  const wasPlaced = new Date(po.orderDate).getTime() - new Date(po.createdAt).getTime() > 1000;

  switch (po.status) {
    case 'DRAFT':
      return [
        { ...created, state: 'current' },
        { id: 'ordered', label: 'Order placed', at: null, state: 'upcoming' },
        { id: 'received', label: 'Received into stock', at: null, state: 'upcoming' },
      ];
    case 'ORDERED':
      return [
        created,
        { id: 'ordered', label: 'Order placed', at: po.orderDate, state: 'done' },
        { id: 'received', label: 'Awaiting delivery', at: po.expectedAt ?? null, state: 'current' },
      ];
    case 'RECEIVED':
      return [
        created,
        { id: 'ordered', label: 'Order placed', at: po.orderDate, state: 'done' },
        { id: 'received', label: 'Received into stock', at: po.receivedAt ?? null, state: 'done' },
      ];
    case 'CANCELLED':
      return [
        created,
        ...(wasPlaced ? [{ id: 'ordered' as const, label: 'Order placed', at: po.orderDate, state: 'done' as const }] : []),
        { id: 'cancelled', label: 'Cancelled', at: po.updatedAt ?? null, state: 'cancelled' },
      ];
    default:
      return [created];
  }
}
