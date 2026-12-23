import type { Permission } from '../../lib/types';
import type {
  BoardCounts,
  ChecklistItem,
  ChecklistTemplateItem,
  Estimate,
  InspectionCondition,
  InvoiceStatus,
  JobCard,
  PartUsage,
  Priority,
  ServiceStatus,
} from './types';

/** The happy-path lifecycle, in order (ON_HOLD and CANCELLED sit outside it). */
export const LIFECYCLE: { status: ServiceStatus; label: string }[] = [
  { status: 'PENDING', label: 'Checked in' },
  { status: 'INSPECTION', label: 'Inspection' },
  { status: 'AWAITING_APPROVAL', label: 'Approval' },
  { status: 'APPROVED', label: 'Approved' },
  { status: 'IN_PROGRESS', label: 'In progress' },
  { status: 'QUALITY_CHECK', label: 'Quality check' },
  { status: 'COMPLETED', label: 'Completed' },
  { status: 'READY_FOR_DELIVERY', label: 'Ready' },
  { status: 'DELIVERED', label: 'Delivered' },
];

export const STATUS_LABEL: Record<ServiceStatus, string> = {
  PENDING: 'Checked in',
  INSPECTION: 'Inspection',
  AWAITING_APPROVAL: 'Awaiting approval',
  APPROVED: 'Approved',
  IN_PROGRESS: 'In progress',
  ON_HOLD: 'On hold',
  QUALITY_CHECK: 'Quality check',
  COMPLETED: 'Completed',
  READY_FOR_DELIVERY: 'Ready for delivery',
  DELIVERED: 'Delivered',
  CANCELLED: 'Cancelled',
};

export const ALL_STATUSES = Object.keys(STATUS_LABEL) as ServiceStatus[];

/** Columns on the progress board: every status a vehicle can sit in at the workshop. */
export const BOARD_STATUSES: ServiceStatus[] = [
  'PENDING',
  'INSPECTION',
  'AWAITING_APPROVAL',
  'APPROVED',
  'IN_PROGRESS',
  'ON_HOLD',
  'QUALITY_CHECK',
  'COMPLETED',
  'READY_FOR_DELIVERY',
];

export const OPEN_STATUSES: ServiceStatus[] = ALL_STATUSES.filter(
  (s) => s !== 'DELIVERED' && s !== 'CANCELLED',
);

/** Statuses during which labour and parts may change (mirrors the backend rule). */
export const WORK_EDITABLE_STATUSES: ServiceStatus[] = ['APPROVED', 'IN_PROGRESS', 'ON_HOLD'];

/** Statuses during which the inspection may be recorded or edited. */
export const INSPECTION_EDITABLE_STATUSES: ServiceStatus[] = ['PENDING', 'INSPECTION', 'AWAITING_APPROVAL'];

/** Statuses from which a job may be cancelled. */
export const CANCELLABLE_STATUSES: ServiceStatus[] = [
  'PENDING',
  'INSPECTION',
  'AWAITING_APPROVAL',
  'APPROVED',
  'IN_PROGRESS',
  'ON_HOLD',
];

/**
 * Targets the PATCH /status endpoint accepts. The others are reached only through
 * their dedicated actions (send/approve estimate, QC, invoice issue, deliver, cancel).
 */
export const MANUAL_TARGETS: ServiceStatus[] = ['INSPECTION', 'IN_PROGRESS', 'ON_HOLD', 'QUALITY_CHECK'];

/** Client mirror of the manual transitions, used where the API gives no allowedTransitions (lists). */
const MANUAL_FROM: Partial<Record<ServiceStatus, ServiceStatus[]>> = {
  PENDING: ['INSPECTION'],
  APPROVED: ['IN_PROGRESS', 'ON_HOLD'],
  IN_PROGRESS: ['ON_HOLD', 'QUALITY_CHECK'],
  ON_HOLD: ['IN_PROGRESS'],
};

export function lifecycleIndex(status: ServiceStatus): number {
  if (status === 'CANCELLED') return -1;
  if (status === 'ON_HOLD') return LIFECYCLE.findIndex((s) => s.status === 'IN_PROGRESS');
  return LIFECYCLE.findIndex((s) => s.status === status);
}

/** Manual moves available for a job: from the API when present, else the client mirror. */
export function manualTransitions(job: Pick<JobCard, 'status' | 'allowedTransitions' | 'mechanicId'>): ServiceStatus[] {
  const source = job.allowedTransitions ?? MANUAL_FROM[job.status] ?? [];
  return source.filter((s) => {
    if (!MANUAL_TARGETS.includes(s)) return false;
    // Starting work needs an assigned technician.
    if (s === 'IN_PROGRESS' && !job.mechanicId) return false;
    return true;
  });
}

export function transitionLabel(from: ServiceStatus, to: ServiceStatus): string {
  switch (to) {
    case 'INSPECTION':
      return from === 'AWAITING_APPROVAL' ? 'Back to inspection' : 'Start inspection';
    case 'IN_PROGRESS':
      return from === 'ON_HOLD' ? 'Resume work' : from === 'QUALITY_CHECK' ? 'Send back for rework' : 'Start work';
    case 'ON_HOLD':
      return 'Put on hold';
    case 'QUALITY_CHECK':
      return 'Send to quality check';
    default:
      return STATUS_LABEL[to];
  }
}

export const PRIORITIES: Priority[] = ['LOW', 'NORMAL', 'HIGH', 'URGENT'];

export function priorityTone(priority: string): 'gray' | 'blue' | 'orange' | 'red' {
  switch (priority) {
    case 'LOW':
      return 'gray';
    case 'HIGH':
      return 'orange';
    case 'URGENT':
      return 'red';
    default:
      return 'blue';
  }
}

export const FUEL_LEVELS = ['Empty', '1/4', '1/2', '3/4', 'Full'];

/** Compact age such as "45m", "5h", "2d 4h". */
export function ageLabel(fromIso: string, now: Date = new Date()): string {
  const ms = Math.max(0, now.getTime() - new Date(fromIso).getTime());
  const minutes = Math.floor(ms / 60_000);
  if (minutes < 60) return `${minutes}m`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h`;
  const days = Math.floor(hours / 24);
  const rem = hours % 24;
  return rem ? `${days}d ${rem}h` : `${days}d`;
}

export function isOverdue(promisedAt: string | null | undefined, status: ServiceStatus, now: Date = new Date()) {
  if (!promisedAt) return false;
  if (status === 'DELIVERED' || status === 'CANCELLED') return false;
  return new Date(promisedAt).getTime() < now.getTime();
}

export function invoiceBalance(inv: { totalAmount: number; amountPaid: number; balance?: number } | null | undefined) {
  if (!inv) return 0;
  if (typeof inv.balance === 'number') return inv.balance;
  return Math.round((inv.totalAmount - inv.amountPaid) * 100) / 100;
}

/** Reasons the vehicle cannot be handed over yet (empty → ready to deliver). */
export function deliveryBlockers(job: {
  status: ServiceStatus;
  invoice?: { status: InvoiceStatus; invoiceNumber?: string } | null;
}): string[] {
  const reasons: string[] = [];
  if (job.status === 'DELIVERED') return ['This vehicle has already been delivered.'];
  if (job.status === 'CANCELLED') return ['This job card was cancelled.'];
  const inv = job.invoice && job.invoice.status !== 'CANCELLED' ? job.invoice : null;
  if (!inv) reasons.push('An invoice has not been generated yet.');
  else if (inv.status === 'DRAFT') reasons.push('The invoice is still a draft. Issue it to the customer.');
  else if (inv.status !== 'PAID') reasons.push(`Payment pending: balance due on ${inv.invoiceNumber ?? 'the invoice'}.`);
  if (job.status !== 'READY_FOR_DELIVERY' && !['COMPLETED'].includes(job.status)) {
    reasons.push('Work, quality check and billing must be completed first.');
  }
  return reasons;
}

/** One-line guidance on what should happen next for this job. */
export function nextStepHint(job: Pick<JobCard, 'status' | 'mechanicId' | 'inspection' | 'invoice' | 'estimates'>): string {
  const latest = job.estimates?.find((e) => e.status !== 'SUPERSEDED');
  switch (job.status) {
    case 'PENDING':
      return 'Vehicle is checked in. Start the inspection and record the checklist.';
    case 'INSPECTION':
      if (!job.inspection) return 'Record the inspection checklist, then prepare an estimate.';
      if (latest?.status === 'DRAFT') return 'Review the draft estimate and send it to the customer.';
      if (latest?.status === 'REJECTED') return 'The customer rejected the estimate. Revise it and send again.';
      return 'Inspection recorded. Build an estimate and send it to the customer for approval.';
    case 'AWAITING_APPROVAL':
      return 'Waiting for the customer to approve the estimate. Record their decision once they reply.';
    case 'APPROVED':
      return job.mechanicId
        ? 'Estimate approved and technician assigned. Start the work.'
        : 'Estimate approved. Assign a technician to start the work.';
    case 'IN_PROGRESS':
      return 'Work in progress. Log labour and parts used, then send the vehicle to quality check.';
    case 'ON_HOLD':
      return 'Job is on hold. Resume work when the blocker is cleared.';
    case 'QUALITY_CHECK':
      return 'Run the quality check: pass to complete the job, or send it back for rework.';
    case 'COMPLETED':
      return job.invoice && job.invoice.status !== 'CANCELLED'
        ? 'Issue the invoice to move the vehicle to ready for delivery.'
        : 'Work completed. Generate the invoice for the customer.';
    case 'READY_FOR_DELIVERY':
      return job.invoice?.status === 'PAID'
        ? 'Invoice paid. Hand the vehicle over to the customer.'
        : 'Collect the payment to release the vehicle.';
    case 'DELIVERED':
      return 'Vehicle delivered. Record the customer’s feedback.';
    case 'CANCELLED':
      return 'This job card was cancelled. Parts used were returned to stock.';
    default:
      return '';
  }
}

/* ───────────────────────── statuses shared with the backend workflow rules */

export const CLOSED_STATUSES: ServiceStatus[] = ['DELIVERED', 'CANCELLED'];

/** Estimates may be prepared, revised and sent only while the job is under inspection or awaiting approval. */
export const ESTIMATE_EDITABLE_STATUSES: ServiceStatus[] = ['INSPECTION', 'AWAITING_APPROVAL'];

/** A technician can be (re)assigned until the job leaves quality check. */
export const ASSIGNABLE_STATUSES: ServiceStatus[] = [
  'PENDING',
  'INSPECTION',
  'AWAITING_APPROVAL',
  'APPROVED',
  'IN_PROGRESS',
  'ON_HOLD',
  'QUALITY_CHECK',
];

export function statusLabel(status: ServiceStatus): string {
  return STATUS_LABEL[status] ?? status;
}

/** "Overdue 3h" when the promised time has passed on an open job, else null. */
export function overdueLabel(promisedAt: string | null | undefined, status: ServiceStatus, now: Date = new Date()) {
  if (!promisedAt || !isOverdue(promisedAt, status, now)) return null;
  return `Overdue ${ageLabel(promisedAt, now)}`;
}

/* ───────────────────────── job list tabs */

export interface JobListTab {
  id: string;
  label: string;
  /** Empty → every status. */
  statuses: ServiceStatus[];
}

export const JOB_LIST_TABS: JobListTab[] = [
  { id: 'open', label: 'Open', statuses: OPEN_STATUSES },
  { id: 'intake', label: 'Intake', statuses: ['PENDING', 'INSPECTION'] },
  { id: 'approval', label: 'Awaiting approval', statuses: ['AWAITING_APPROVAL'] },
  { id: 'workshop', label: 'In workshop', statuses: ['APPROVED', 'IN_PROGRESS', 'ON_HOLD', 'QUALITY_CHECK'] },
  { id: 'ready', label: 'Ready', statuses: ['COMPLETED', 'READY_FOR_DELIVERY'] },
  { id: 'delivered', label: 'Delivered', statuses: ['DELIVERED'] },
  { id: 'cancelled', label: 'Cancelled', statuses: ['CANCELLED'] },
  { id: 'all', label: 'All', statuses: [] },
];

/** Sum of the board counts for a set of statuses (empty set → every status). */
export function countForStatuses(statuses: ServiceStatus[], counts: BoardCounts | undefined): number | undefined {
  if (!counts) return undefined;
  const list = statuses.length > 0 ? statuses : ALL_STATUSES;
  return list.reduce((sum, s) => sum + (counts[s] ?? 0), 0);
}

/** Parses a ?status= value (one status or a comma-separated list), dropping unknown values. */
export function parseStatusList(value: string | null | undefined): ServiceStatus[] {
  if (!value) return [];
  const known = new Set<string>(ALL_STATUSES);
  return value
    .split(',')
    .map((s) => s.trim().toUpperCase())
    .filter((s): s is ServiceStatus => known.has(s));
}

/* ───────────────────────── who may do what on a job card */

export interface JobActor {
  can: (...perms: Permission[]) => boolean;
  ownsJob: (job: { mechanicId?: string | null }) => boolean;
}

export interface JobAbilities {
  /** Complaint, odometer, fuel, priority, promised time (jobs.progress + jobs.write). */
  editDetails: boolean;
  /** Diagnosis and work notes (technicians on their own jobs). */
  editNotes: boolean;
  inspect: boolean;
  estimate: boolean;
  decideEstimate: boolean;
  work: boolean;
  qualityCheck: boolean;
  assign: boolean;
  generateInvoice: boolean;
  deliver: boolean;
  cancel: boolean;
  recordFeedback: boolean;
}

/** Mirrors the permission, ownership and status rules the API enforces for each action. */
export function jobAbilities(
  job: Pick<JobCard, 'status' | 'mechanicId' | 'canCancel'> & {
    invoice?: { status: InvoiceStatus } | null;
    feedback?: { id: string } | null;
  },
  actor: JobActor,
): JobAbilities {
  const open = !CLOSED_STATUSES.includes(job.status);
  const owns = actor.ownsJob(job);
  const activeInvoice = Boolean(job.invoice && job.invoice.status !== 'CANCELLED');
  return {
    editDetails: open && owns && actor.can('jobs.progress', 'jobs.write'),
    editNotes: open && owns && actor.can('jobs.progress'),
    inspect: owns && actor.can('inspections.write') && INSPECTION_EDITABLE_STATUSES.includes(job.status),
    estimate: owns && actor.can('estimates.write') && ESTIMATE_EDITABLE_STATUSES.includes(job.status),
    decideEstimate: actor.can('estimates.approve') && job.status === 'AWAITING_APPROVAL',
    work: owns && actor.can('jobs.progress') && WORK_EDITABLE_STATUSES.includes(job.status),
    qualityCheck: actor.can('jobs.qc') && job.status === 'QUALITY_CHECK',
    assign: actor.can('jobs.assign', 'staff.read') && ASSIGNABLE_STATUSES.includes(job.status),
    generateInvoice: actor.can('billing.write') && job.status === 'COMPLETED' && !activeInvoice,
    deliver: actor.can('jobs.deliver') && job.status === 'READY_FOR_DELIVERY',
    cancel:
      job.canCancel ?? (actor.can('jobs.write') && CANCELLABLE_STATUSES.includes(job.status) && !activeInvoice),
    recordFeedback: actor.can('feedback.write') && job.status === 'DELIVERED' && !job.feedback,
  };
}

export type JobTab = 'details' | 'inspection' | 'estimates' | 'work' | 'quality';

/** The tab that holds the next piece of work for a job in this status. */
export function defaultJobTab(status: ServiceStatus): JobTab {
  switch (status) {
    case 'PENDING':
    case 'INSPECTION':
      return 'inspection';
    case 'AWAITING_APPROVAL':
      return 'estimates';
    case 'APPROVED':
    case 'IN_PROGRESS':
    case 'ON_HOLD':
      return 'work';
    case 'QUALITY_CHECK':
      return 'quality';
    default:
      return 'details';
  }
}

/* ───────────────────────── inspection checklist */

export const CONDITION_OPTIONS: InspectionCondition[] = ['GOOD', 'ATTENTION', 'CRITICAL', 'NOT_APPLICABLE'];

export const CONDITION_LABEL: Record<InspectionCondition, string> = {
  GOOD: 'Good',
  ATTENTION: 'Attention',
  CRITICAL: 'Critical',
  NOT_APPLICABLE: 'N/A',
};

const CONDITION_SEVERITY: Record<InspectionCondition, number> = {
  NOT_APPLICABLE: 0,
  GOOD: 1,
  ATTENTION: 2,
  CRITICAL: 3,
};

export interface ChecklistDraftItem {
  key: string;
  item: string;
  area: string;
  condition: InspectionCondition | null;
  notes: string;
  /** Added by the inspector (not part of the standard template) — may be removed. */
  custom: boolean;
}

const sameItem = (a: { item: string; area: string }, b: { item: string; area: string }) =>
  a.item.trim().toLowerCase() === b.item.trim().toLowerCase() && a.area.trim().toLowerCase() === b.area.trim().toLowerCase();

/**
 * Editable checklist: the saved sheet when there is one (plus any template items it
 * lacks, still unmarked), otherwise the standard template with nothing marked yet.
 */
export function buildChecklistDraft(
  template: ChecklistTemplateItem[],
  existing?: ChecklistItem[] | null,
): ChecklistDraftItem[] {
  const saved = existing ?? [];
  const draft: ChecklistDraftItem[] = saved.map((c, i) => ({
    key: `saved-${i}`,
    item: c.item,
    area: c.area,
    condition: c.condition,
    notes: c.notes ?? '',
    custom: !template.some((t) => sameItem(t, c)),
  }));
  template.forEach((t, i) => {
    if (!saved.some((c) => sameItem(t, c))) {
      draft.push({ key: `tpl-${i}`, item: t.item, area: t.area, condition: null, notes: '', custom: false });
    }
  });
  return draft;
}

export type ConditionCounts = Record<InspectionCondition, number> & { unset: number; total: number };

export function checklistCounts(items: { condition: InspectionCondition | null }[]): ConditionCounts {
  const counts: ConditionCounts = { GOOD: 0, ATTENTION: 0, CRITICAL: 0, NOT_APPLICABLE: 0, unset: 0, total: items.length };
  for (const it of items) {
    if (it.condition) counts[it.condition] += 1;
    else counts.unset += 1;
  }
  return counts;
}

/** Overall condition implied by the checklist: the most severe item wins (N/A never outranks a real finding). */
export function suggestOverall(items: { condition: InspectionCondition | null }[]): InspectionCondition {
  let worst: InspectionCondition | null = null;
  for (const it of items) {
    if (!it.condition) continue;
    if (worst === null || CONDITION_SEVERITY[it.condition] > CONDITION_SEVERITY[worst]) worst = it.condition;
  }
  return worst ?? 'GOOD';
}

/** Groups rows by area, keeping the order in which areas first appear. */
export function groupByArea<T extends { area: string }>(items: T[]): { area: string; items: T[] }[] {
  const groups: { area: string; items: T[] }[] = [];
  for (const it of items) {
    const area = it.area.trim() || 'General';
    let group = groups.find((g) => g.area === area);
    if (!group) {
      group = { area, items: [] };
      groups.push(group);
    }
    group.items.push(it);
  }
  return groups;
}

/** Validation message for the inspection sheet, or null when it can be saved. */
export function validateChecklist(items: ChecklistDraftItem[]): string | null {
  if (items.length === 0) return 'Record at least one checklist item.';
  if (items.length > 100) return 'A checklist can hold at most 100 items.';
  for (const it of items) {
    if (!it.item.trim() || !it.area.trim()) return 'Every checklist item needs an area and a name.';
    if (it.item.trim().length > 120) return `"${it.item.slice(0, 30)}…" is longer than 120 characters.`;
    if (it.area.trim().length > 60) return `Area "${it.area.slice(0, 30)}…" is longer than 60 characters.`;
    if (it.notes.trim().length > 500) return `Notes for "${it.item}" are longer than 500 characters.`;
  }
  const unset = items.filter((it) => !it.condition).length;
  if (unset > 0) return `Set a condition for ${unset} remaining item${unset === 1 ? '' : 's'}.`;
  return null;
}

/** Request body checklist for PUT /inspections/service-order/:id (call after validateChecklist). */
export function toChecklistPayload(items: ChecklistDraftItem[]): ChecklistItem[] {
  return items
    .filter((it): it is ChecklistDraftItem & { condition: InspectionCondition } => it.condition !== null)
    .map((it) => ({
      item: it.item.trim(),
      area: it.area.trim(),
      condition: it.condition,
      ...(it.notes.trim() ? { notes: it.notes.trim() } : {}),
    }));
}

/* ───────────────────────── parts quoted on the approved estimate */

export interface QuotedPart {
  partId: string;
  description: string;
  unitPrice: number;
  quoted: number;
  fitted: number;
  remaining: number;
}

/** PART lines of the approved estimate compared with the parts fitted so far. */
export function quotedParts(estimates: Estimate[] | undefined, usages: PartUsage[] | undefined): QuotedPart[] {
  const approved = estimates?.find((e) => e.status === 'APPROVED');
  if (!approved?.items) return [];
  const byPart = new Map<string, QuotedPart>();
  for (const item of approved.items) {
    if (item.type !== 'PART' || !item.partId) continue;
    const row = byPart.get(item.partId);
    if (row) row.quoted += item.quantity;
    else
      byPart.set(item.partId, {
        partId: item.partId,
        description: item.description,
        unitPrice: item.unitPrice,
        quoted: item.quantity,
        fitted: 0,
        remaining: 0,
      });
  }
  for (const row of byPart.values()) {
    row.fitted = (usages ?? []).filter((u) => u.partId === row.partId).reduce((s, u) => s + u.quantity, 0);
    row.remaining = Math.max(0, row.quoted - row.fitted);
  }
  return [...byPart.values()];
}

/* ───────────────────────── add-labour form */

/** The add-labour form as typed (number fields are the raw input strings). */
export interface LabourDraft {
  /** Rate-card entry ('' → custom labour). */
  rateId: string;
  description: string;
  hours: string;
  rate: string;
  /** Technician the line is logged for ('' → the job's technician). */
  mechanicId: string;
}

export const LABOUR_HOURS_MIN = 0.01;
export const LABOUR_HOURS_MAX = 999;
export const LABOUR_RATE_CARD_REQUIRED =
  'Pick a labour rate from the rate card. A service advisor can add custom-priced labour.';

const round2 = (n: number) => Math.round(n * 100) / 100;
const parseAmount = (s: string) => (s.trim() === '' ? Number.NaN : Number(s));

/**
 * Validation message for the add-labour form, or null when it can be sent.
 * `rateCardOnly` (callers without jobs.write): the API prices the line from the rate
 * card and rejects anything else, so a rate-card pick is required and the rate is not checked.
 * Hours are checked after rounding to 2 dp, i.e. as they will be sent.
 */
export function labourFormProblem(draft: LabourDraft, rateCardOnly: boolean): string | null {
  if (rateCardOnly && !draft.rateId) return LABOUR_RATE_CARD_REQUIRED;
  if (!draft.description.trim()) return 'Describe the work or pick a labour rate.';
  const hours = round2(parseAmount(draft.hours));
  if (!(hours >= LABOUR_HOURS_MIN && hours <= LABOUR_HOURS_MAX)) {
    return `Hours must be between ${LABOUR_HOURS_MIN} and ${LABOUR_HOURS_MAX}.`;
  }
  if (!rateCardOnly) {
    const rate = parseAmount(draft.rate);
    if (!Number.isFinite(rate) || rate < 0) return 'Enter the rate (zero or more).';
  }
  return null;
}

/** Body for POST /service-orders/:id/labour (only once labourFormProblem() returns null). */
export interface LabourRequestBody {
  description: string;
  hours: number;
  /** Omitted for rate-card-only callers: the server takes the rate card's price. */
  rate?: number;
  labourRateId?: string;
  mechanicId?: string;
}

export function labourRequestBody(draft: LabourDraft, rateCardOnly: boolean): LabourRequestBody {
  return {
    description: draft.description.trim(),
    hours: round2(Number(draft.hours)),
    ...(rateCardOnly ? {} : { rate: round2(Number(draft.rate)) }),
    ...(draft.rateId ? { labourRateId: draft.rateId } : {}),
    ...(draft.mechanicId ? { mechanicId: draft.mechanicId } : {}),
  };
}

/** Amount preview (hours × rate, 2 dp); 0 while either value is missing or invalid. */
export function labourAmountPreview(draft: Pick<LabourDraft, 'hours' | 'rate'>): number {
  const hours = parseAmount(draft.hours);
  const rate = parseAmount(draft.rate);
  return hours > 0 && Number.isFinite(rate) ? round2(hours * rate) : 0;
}

/* ───────────────────────── job list filters */

/** Parses a ?priority= value (case-insensitive); unknown values give '' so the API never sees them. */
export function parsePriority(value: string | null | undefined): Priority | '' {
  const upper = (value ?? '').trim().toUpperCase();
  return PRIORITIES.find((p) => p === upper) ?? '';
}

/* ───────────────────────── ordering */

const PRIORITY_RANK: Record<string, number> = { URGENT: 0, HIGH: 1, NORMAL: 2, LOW: 3 };

/** Most pressing first: priority, then the earliest promised time (none last), then the oldest job. */
export function byUrgency(
  a: { priority: string; promisedAt?: string | null; createdAt: string },
  b: { priority: string; promisedAt?: string | null; createdAt: string },
): number {
  const p = (PRIORITY_RANK[a.priority] ?? 2) - (PRIORITY_RANK[b.priority] ?? 2);
  if (p !== 0) return p;
  const ap = a.promisedAt ? new Date(a.promisedAt).getTime() : Number.POSITIVE_INFINITY;
  const bp = b.promisedAt ? new Date(b.promisedAt).getTime() : Number.POSITIVE_INFINITY;
  if (ap !== bp) return ap < bp ? -1 : 1;
  return a.createdAt.localeCompare(b.createdAt);
}
