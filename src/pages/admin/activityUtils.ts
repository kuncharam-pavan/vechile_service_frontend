import type { Tone } from '../../lib/format';
import type { Permission } from '../../lib/types';
import type { ActivityRow } from './types';

/** Entities whose audit entries carry the id of a record that has its own page. */
const ENTITY_ROUTES: Record<string, { path: string; perm: Permission }> = {
  ServiceOrder: { path: '/jobs', perm: 'jobs.read' },
  // Inspections are logged against the job card id they belong to.
  VehicleInspection: { path: '/jobs', perm: 'jobs.read' },
  Customer: { path: '/customers', perm: 'customers.read' },
  Vehicle: { path: '/vehicles', perm: 'vehicles.read' },
  Invoice: { path: '/invoices', perm: 'billing.read' },
  Estimate: { path: '/estimates', perm: 'estimates.read' },
  PurchaseOrder: { path: '/purchases', perm: 'purchases.read' },
  Mechanic: { path: '/mechanics', perm: 'staff.read' },
};

/**
 * Route of the record an entry refers to, or null when the entity has no page,
 * the entry has no id, the record was deleted, or the viewer cannot open it.
 */
export function activityLink(
  entry: Pick<ActivityRow, 'entity' | 'entityId' | 'action'>,
  can: (perm: Permission) => boolean = () => true,
): string | null {
  const route = ENTITY_ROUTES[entry.entity];
  if (!route || !entry.entityId || entry.action === 'delete') return null;
  if (!can(route.perm)) return null;
  return `${route.path}/${encodeURIComponent(entry.entityId)}`;
}

const ENTITY_LABELS: Record<string, string> = {
  ServiceOrder: 'Job card',
  VehicleInspection: 'Inspection',
  PurchaseOrder: 'Purchase order',
  Mechanic: 'Technician',
  Setting: 'Settings',
};

/** "ServiceReminder" → "Service reminder" (with friendlier names for a few entities). */
export function entityLabel(entity: string): string {
  if (ENTITY_LABELS[entity]) return ENTITY_LABELS[entity];
  const words = entity.replace(/([a-z0-9])([A-Z])/g, '$1 $2').split(' ');
  return words.map((w, i) => (i === 0 ? w : w.toLowerCase())).join(' ');
}

/**
 * Action codes written by the backend services (ActivityService.log calls). The
 * filter lists them; GET /activity matches the code exactly.
 */
export const ACTIVITY_ACTIONS = [
  'create',
  'update',
  'delete',
  'status',
  'register',
  'check_in',
  'assign',
  'labour',
  'parts',
  'quality_check',
  'deliver',
  'cancel',
  'send',
  'approve',
  'reject',
  'generate',
  'issue',
  'payment',
  'refund',
  'order',
  'receive',
  'adjust_stock',
  'notify',
  'resend',
  'respond',
  'signup',
  'change_role',
  'reset_password',
  'password_change',
  'password_reset_request',
  'password_reset',
] as const;

/** "check_in" → "Check in", "reset_password" → "Reset password". */
export function actionLabel(action: string): string {
  const text = action.replace(/_/g, ' ').toLowerCase();
  return text.charAt(0).toUpperCase() + text.slice(1);
}

export function actionTone(action: string): Tone {
  if (action === 'create' || action === 'register' || action === 'signup') return 'green';
  if (action === 'delete' || action === 'cancel' || action === 'reject') return 'red';
  if (action === 'update' || action === 'status') return 'blue';
  if (action === 'payment' || action === 'refund' || action === 'issue' || action === 'generate') return 'violet';
  if (action.startsWith('password') || action === 'reset_password' || action === 'change_role') return 'amber';
  return 'gray';
}

/** from/to (YYYY-MM-DD, both optional) — returns an error message when inverted. */
export function validateActivityRange(from: string, to: string): string | undefined {
  if (from && to && from > to) return 'The start date must be on or before the end date';
  return undefined;
}
