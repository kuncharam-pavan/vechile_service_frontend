import type { Permission } from '../../lib/types';
import { NAV, type NavGroup, type NavItem } from './nav';

/** Navigation groups with only the items the user may open (empty groups dropped). */
export function visibleNav(can: (...perms: Permission[]) => boolean, groups: NavGroup[] = NAV): NavGroup[] {
  return groups
    .map((g) => ({ ...g, items: g.items.filter((i) => can(i.perm)) }))
    .filter((g) => g.items.length > 0);
}

/** The nav item a path belongs to: the longest `to` equal to the path or a parent of it. */
export function activeNavItem(pathname: string, groups: NavGroup[] = NAV): { group: NavGroup; item: NavItem } | null {
  let best: { group: NavGroup; item: NavItem } | null = null;
  for (const group of groups) {
    for (const item of group.items) {
      const match = pathname === item.to || pathname.startsWith(`${item.to}/`);
      if (match && (!best || item.to.length > best.item.to.length)) best = { group, item };
    }
  }
  return best;
}

/** Where "/" sends a user: the dashboard, else the first page they can open, else their profile. */
export function homePath(can: (...perms: Permission[]) => boolean, groups: NavGroup[] = NAV): string {
  if (can('dashboard.view')) return '/dashboard';
  const first = visibleNav(can, groups)[0]?.items[0];
  return first ? first.to : '/profile';
}

export interface SearchTarget {
  id: string;
  label: string;
  to: string;
  perm: Permission;
  hint: string;
}

/** Lists that read `?search=` from the URL, so the top-bar search can jump straight to results. */
export const SEARCH_TARGETS: SearchTarget[] = [
  { id: 'customers', label: 'Customers', to: '/customers', perm: 'customers.read', hint: 'Name, phone, e-mail or reg. no.' },
  { id: 'vehicles', label: 'Vehicles', to: '/vehicles', perm: 'vehicles.read', hint: 'Registration, brand or model' },
  { id: 'jobs', label: 'Job cards', to: '/jobs', perm: 'jobs.read', hint: 'Job no., reg. no. or customer' },
];

export function searchHref(target: SearchTarget, query: string): string {
  return `${target.to}?search=${encodeURIComponent(query.trim())}`;
}
