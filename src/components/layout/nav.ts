import type { LucideIcon } from 'lucide-react';
import {
  Activity,
  BadgePercent,
  BarChart3,
  Bell,
  BellRing,
  Boxes,
  CalendarClock,
  Car,
  CarFront,
  ClipboardCheck,
  ClipboardList,
  CreditCard,
  FileSignature,
  FileText,
  Gauge,
  HardHat,
  KanbanSquare,
  Layers,
  LayoutDashboard,
  MessageSquareHeart,
  PackageSearch,
  Receipt,
  Settings,
  ShieldCheck,
  ShoppingCart,
  Truck,
  UserCog,
  UserPlus,
  Users,
  Wrench,
} from 'lucide-react';
import type { Permission } from '../../lib/types';

export interface NavItem {
  label: string;
  to: string;
  icon: LucideIcon;
  perm: Permission;
  end?: boolean;
}

export interface NavGroup {
  label: string;
  items: NavItem[];
}

export const NAV: NavGroup[] = [
  {
    label: 'Overview',
    items: [{ label: 'Dashboard', to: '/dashboard', icon: LayoutDashboard, perm: 'dashboard.view' }],
  },
  {
    label: 'Front Desk',
    items: [
      { label: 'Bookings', to: '/bookings', icon: CalendarClock, perm: 'bookings.read' },
      { label: 'Register Vehicle', to: '/vehicles/register', icon: UserPlus, perm: 'vehicles.write' },
      { label: 'Customers', to: '/customers', icon: Users, perm: 'customers.read' },
      { label: 'Vehicles', to: '/vehicles', icon: Car, perm: 'vehicles.read', end: true },
    ],
  },
  {
    label: 'Workshop',
    items: [
      { label: 'Job Cards', to: '/jobs', icon: ClipboardList, perm: 'jobs.read', end: true },
      { label: 'Progress Board', to: '/jobs/board', icon: KanbanSquare, perm: 'jobs.read' },
      { label: 'Technician Assignment', to: '/jobs/assignments', icon: HardHat, perm: 'jobs.assign' },
      { label: 'Inspections', to: '/inspections', icon: ClipboardCheck, perm: 'inspections.read' },
      { label: 'Estimates', to: '/estimates', icon: FileText, perm: 'estimates.read' },
      { label: 'Customer Approvals', to: '/approvals', icon: FileSignature, perm: 'estimates.approve' },
    ],
  },
  {
    label: 'Inventory',
    items: [
      { label: 'Spare Parts', to: '/inventory/parts', icon: Boxes, perm: 'inventory.read' },
      { label: 'Stock Movements', to: '/inventory/movements', icon: PackageSearch, perm: 'inventory.read' },
      { label: 'Suppliers', to: '/suppliers', icon: Truck, perm: 'purchases.read' },
      { label: 'Purchases', to: '/purchases', icon: ShoppingCart, perm: 'purchases.read' },
    ],
  },
  {
    label: 'Billing',
    items: [
      { label: 'Invoices', to: '/invoices', icon: Receipt, perm: 'billing.read' },
      { label: 'Payments & Refunds', to: '/payments', icon: CreditCard, perm: 'billing.read' },
      { label: 'Taxes & Discounts', to: '/pricing', icon: BadgePercent, perm: 'billing.read' },
    ],
  },
  {
    label: 'Engagement',
    items: [
      { label: 'Notifications', to: '/notifications', icon: Bell, perm: 'notifications.read' },
      { label: 'Service Reminders', to: '/reminders', icon: BellRing, perm: 'notifications.read' },
      { label: 'Feedback & Reviews', to: '/feedback', icon: MessageSquareHeart, perm: 'feedback.read' },
    ],
  },
  {
    label: 'Catalogue',
    items: [
      { label: 'Service Categories', to: '/catalog/categories', icon: Layers, perm: 'catalog.read' },
      { label: 'Service Packages', to: '/catalog/packages', icon: CarFront, perm: 'catalog.read' },
      { label: 'Labour Charges', to: '/catalog/labour', icon: Wrench, perm: 'catalog.read' },
    ],
  },
  {
    label: 'Team',
    items: [{ label: 'Mechanics', to: '/mechanics', icon: HardHat, perm: 'staff.read' }],
  },
  {
    label: 'Insights',
    items: [{ label: 'Reports & Analytics', to: '/reports', icon: BarChart3, perm: 'reports.view' }],
  },
  {
    label: 'Administration',
    items: [
      { label: 'Users', to: '/users', icon: UserCog, perm: 'users.manage' },
      { label: 'Roles & Permissions', to: '/roles', icon: ShieldCheck, perm: 'users.manage' },
      { label: 'Activity Log', to: '/activity', icon: Activity, perm: 'users.manage' },
      { label: 'Settings', to: '/settings', icon: Settings, perm: 'settings.manage' },
    ],
  },
];

export const BRAND_ICON = Gauge;
