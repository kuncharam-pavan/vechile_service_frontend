// Response shapes for users, permissions, settings and activity (docs/API_CONTRACT.md).

export interface UserRow {
  id: string;
  name: string;
  email: string;
  phone?: string | null;
  role: string;
  isActive: boolean;
  lastLoginAt?: string | null;
  createdAt: string;
  mechanic?: { id: string; name: string } | null;
}

export interface PermissionsResponse {
  permissions: string[];
  roles: Record<string, string[]>;
}

export interface WorkshopSettings {
  workshopName: string;
  tagline: string;
  address: string;
  phone: string;
  email: string;
  gstNumber: string;
  currency: string;
  invoiceDueDays: number;
  bookingSlotCapacity: number;
  openingTime: string;
  closingTime: string;
  reminderIntervalMonths: number;
  reminderIntervalKm: number;
}

export interface ActivityRow {
  id: string;
  action: string;
  entity: string;
  entityId?: string | null;
  summary: string;
  createdAt: string;
  user?: { id?: string; name: string; role?: string } | null;
}

/** A user who never signed in and is inactive is awaiting approval of a signup request. */
export function accountState(u: Pick<UserRow, 'isActive' | 'lastLoginAt'>): 'active' | 'pending' | 'disabled' {
  if (u.isActive) return 'active';
  return u.lastLoginAt ? 'disabled' : 'pending';
}
