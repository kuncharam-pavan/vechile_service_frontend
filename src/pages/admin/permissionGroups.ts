export const ROLES = ['ADMIN', 'SERVICE_ADVISOR', 'MECHANIC', 'ACCOUNTANT'] as const;
export type RoleName = (typeof ROLES)[number];

export const ROLE_INFO: Record<RoleName, { label: string; description: string }> = {
  ADMIN: {
    label: 'Administrator',
    description: 'Full control of the workshop: staff accounts, settings, pricing, inventory and every workflow step.',
  },
  SERVICE_ADVISOR: {
    label: 'Service Advisor',
    description: 'Front desk: customers, vehicles, bookings, job cards, inspections, estimates, approvals and delivery.',
  },
  MECHANIC: {
    label: 'Mechanic',
    description: 'Workshop floor: views assigned jobs, records inspections, labour and parts used, updates progress.',
  },
  ACCOUNTANT: {
    label: 'Accountant',
    description: 'Finance: invoices, payments, refunds, taxes and discounts, purchasing, suppliers and reports.',
  },
};

export const roleLabel = (role: string) => ROLE_INFO[role as RoleName]?.label ?? role;

const GROUP_LABELS: Record<string, string> = {
  dashboard: 'Dashboard',
  customers: 'Customers',
  vehicles: 'Vehicles',
  bookings: 'Bookings',
  jobs: 'Job cards',
  inspections: 'Inspections',
  estimates: 'Estimates & approvals',
  catalog: 'Service catalogue',
  inventory: 'Inventory',
  purchases: 'Purchasing & suppliers',
  staff: 'Technicians',
  billing: 'Invoices & billing',
  payments: 'Payments',
  pricing: 'Taxes & discounts',
  notifications: 'Notifications & reminders',
  feedback: 'Feedback',
  reports: 'Reports',
  users: 'Users & roles',
  settings: 'Settings',
};

const ACTION_LABELS: Record<string, string> = {
  view: 'View',
  read: 'View',
  write: 'Create & edit',
  delete: 'Delete',
  assign: 'Assign technicians',
  progress: 'Update work progress',
  qc: 'Quality check',
  deliver: 'Deliver vehicles',
  approve: 'Record customer approval',
  refund: 'Issue refunds',
  manage: 'Manage',
};

export function permissionLabel(permission: string): string {
  const [, action = permission] = permission.split('.');
  return ACTION_LABELS[action] ?? action.charAt(0).toUpperCase() + action.slice(1);
}

export interface PermissionGroup {
  group: string;
  label: string;
  items: { key: string; label: string }[];
}

/**
 * What a user gains and loses when moving from one role to another, grouped by
 * area in the server's permission order. `roles` is GET /auth/permissions' map.
 */
export function accessChange(
  permissions: readonly string[],
  roles: Record<string, readonly string[]>,
  from: string,
  to: string,
): { gained: PermissionGroup[]; lost: PermissionGroup[] } {
  const before = new Set(roles[from] ?? []);
  const after = new Set(roles[to] ?? []);
  return {
    gained: groupPermissions(permissions.filter((p) => after.has(p) && !before.has(p))),
    lost: groupPermissions(permissions.filter((p) => before.has(p) && !after.has(p))),
  };
}

/** Groups "area.action" permissions by area, preserving the server's order. */
export function groupPermissions(permissions: readonly string[]): PermissionGroup[] {
  const groups: PermissionGroup[] = [];
  const index = new Map<string, PermissionGroup>();
  for (const key of permissions) {
    const [area] = key.split('.');
    let group = index.get(area);
    if (!group) {
      group = { group: area, label: GROUP_LABELS[area] ?? area.charAt(0).toUpperCase() + area.slice(1), items: [] };
      index.set(area, group);
      groups.push(group);
    }
    group.items.push({ key, label: permissionLabel(key) });
  }
  return groups;
}
