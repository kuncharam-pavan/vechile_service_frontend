// Domain types mirroring docs/API_CONTRACT.md. Money fields are numbers, dates
// ISO strings. Relations are optional because list and detail endpoints include
// different subsets.

export type Permission =
  | 'dashboard.view'
  | 'customers.read'
  | 'customers.write'
  | 'customers.delete'
  | 'vehicles.read'
  | 'vehicles.write'
  | 'vehicles.delete'
  | 'bookings.read'
  | 'bookings.write'
  | 'jobs.read'
  | 'jobs.write'
  | 'jobs.assign'
  | 'jobs.progress'
  | 'jobs.qc'
  | 'jobs.deliver'
  | 'inspections.read'
  | 'inspections.write'
  | 'estimates.read'
  | 'estimates.write'
  | 'estimates.approve'
  | 'catalog.read'
  | 'catalog.write'
  | 'inventory.read'
  | 'inventory.write'
  | 'purchases.read'
  | 'purchases.write'
  | 'staff.read'
  | 'staff.write'
  | 'billing.read'
  | 'billing.write'
  | 'payments.write'
  | 'payments.refund'
  | 'pricing.write'
  | 'notifications.read'
  | 'notifications.write'
  | 'feedback.read'
  | 'feedback.write'
  | 'reports.view'
  | 'users.manage'
  | 'settings.manage';

export type Role = 'ADMIN' | 'SERVICE_ADVISOR' | 'MECHANIC' | 'ACCOUNTANT';
export const ROLES: Role[] = ['ADMIN', 'SERVICE_ADVISOR', 'MECHANIC', 'ACCOUNTANT'];

export interface User {
  id: string;
  name: string;
  email: string;
  phone?: string | null;
  role: Role;
  isActive: boolean;
  lastLoginAt?: string | null;
  createdAt: string;
  mechanic?: { id: string; name: string } | null;
}

export interface AuthProfile extends User {
  permissions: Permission[];
}

export interface Customer {
  id: string;
  name: string;
  email: string;
  phone: string;
  address?: string | null;
  city?: string | null;
  notes?: string | null;
  createdAt: string;
  updatedAt?: string;
  vehicles?: Vehicle[];
  bookings?: Booking[];
  feedback?: Feedback[];
  recentOrders?: ServiceOrder[];
  totals?: { invoiced: number; paid: number };
  _count?: { vehicles?: number; bookings?: number; notifications?: number };
}

export type VehicleType = 'CAR' | 'BIKE' | 'SCOOTER' | 'SUV' | 'VAN' | 'TRUCK' | 'OTHER';
export const VEHICLE_TYPES: VehicleType[] = ['CAR', 'SUV', 'BIKE', 'SCOOTER', 'VAN', 'TRUCK', 'OTHER'];
export const FUEL_TYPES = ['Petrol', 'Diesel', 'CNG', 'Electric', 'Hybrid'] as const;
export const TRANSMISSIONS = ['Manual', 'Automatic'] as const;

export interface Vehicle {
  id: string;
  registrationNumber: string;
  type: VehicleType;
  brand: string;
  model: string;
  variant?: string | null;
  manufacturingYear?: number | null;
  color?: string | null;
  fuelType?: string | null;
  transmission?: string | null;
  currentMileage?: number | null;
  vin?: string | null;
  engineNumber?: string | null;
  registrationDate?: string | null;
  insuranceProvider?: string | null;
  insuranceExpiry?: string | null;
  createdAt: string;
  updatedAt?: string;
  customerId: string;
  customer?: Customer;
  reminders?: ServiceReminder[];
  bookings?: Booking[];
  _count?: { serviceOrders?: number };
}

export interface VehicleHistory {
  vehicle: Vehicle;
  orders: ServiceOrder[];
  summary: { visits: number; completed: number; totalSpent: number; lastVisit: string | null };
}

export interface Mechanic {
  id: string;
  name: string;
  phone: string;
  email?: string | null;
  specialization?: string | null;
  skillLevel?: string | null;
  hourlyRate: number;
  joinedAt?: string | null;
  isAvailable: boolean;
  isActive: boolean;
  createdAt: string;
  userId?: string | null;
  user?: { id: string; email: string; name?: string } | null;
  activeJobs?: number;
  serviceOrders?: ServiceOrder[];
  stats?: { completedJobs: number; labourBilled: number; hoursLogged: number };
}

export interface ServiceCategory {
  id: string;
  name: string;
  description?: string | null;
  isActive: boolean;
  createdAt: string;
  _count?: { packages?: number };
}

export interface ServicePackage {
  id: string;
  code: string;
  name: string;
  description?: string | null;
  inclusions: string[];
  labourCharge: number;
  estimatedMinutes: number;
  recommendedEveryKm?: number | null;
  isActive: boolean;
  categoryId: string;
  category?: { id: string; name: string };
  createdAt: string;
}

export type LabourRateType = 'FLAT' | 'HOURLY';

export interface LabourRate {
  id: string;
  code: string;
  name: string;
  description?: string | null;
  rateType: LabourRateType;
  amount: number;
  isActive: boolean;
  categoryId?: string | null;
  category?: { id: string; name: string } | null;
  createdAt: string;
}

export type BookingStatus = 'PENDING' | 'CONFIRMED' | 'CHECKED_IN' | 'CANCELLED' | 'NO_SHOW';
export const BOOKING_STATUSES: BookingStatus[] = ['PENDING', 'CONFIRMED', 'CHECKED_IN', 'CANCELLED', 'NO_SHOW'];

export interface Booking {
  id: string;
  bookingNumber: string;
  scheduledAt: string;
  complaint: string;
  notes?: string | null;
  status: BookingStatus;
  createdAt: string;
  customerId: string;
  customer?: Customer;
  vehicleId: string;
  vehicle?: Vehicle;
  servicePackageId?: string | null;
  servicePackage?: ServicePackage | null;
  serviceOrderId?: string | null;
  serviceOrder?: { id: string; orderNumber: string; status: ServiceStatus } | null;
}

export type ServiceStatus =
  | 'PENDING'
  | 'INSPECTION'
  | 'AWAITING_APPROVAL'
  | 'APPROVED'
  | 'IN_PROGRESS'
  | 'ON_HOLD'
  | 'QUALITY_CHECK'
  | 'COMPLETED'
  | 'READY_FOR_DELIVERY'
  | 'DELIVERED'
  | 'CANCELLED';

export const SERVICE_STATUSES: ServiceStatus[] = [
  'PENDING',
  'INSPECTION',
  'AWAITING_APPROVAL',
  'APPROVED',
  'IN_PROGRESS',
  'ON_HOLD',
  'QUALITY_CHECK',
  'COMPLETED',
  'READY_FOR_DELIVERY',
  'DELIVERED',
  'CANCELLED',
];

export type Priority = 'LOW' | 'NORMAL' | 'HIGH' | 'URGENT';
export const PRIORITIES: Priority[] = ['LOW', 'NORMAL', 'HIGH', 'URGENT'];

export interface JobLabour {
  id: string;
  description: string;
  hours: number;
  rate: number;
  amount: number;
  createdAt: string;
  serviceOrderId: string;
  labourRateId?: string | null;
  mechanicId?: string | null;
  mechanic?: { id: string; name: string } | null;
}

export interface PartUsage {
  id: string;
  quantity: number;
  unitPrice: number;
  createdAt: string;
  serviceOrderId: string;
  partId: string;
  part?: { id: string; partName: string; partCode: string };
  serviceOrder?: { id: string; orderNumber: string; status: ServiceStatus };
}

export interface StatusHistory {
  id: string;
  fromStatus?: ServiceStatus | null;
  toStatus: ServiceStatus;
  note?: string | null;
  changedBy?: string | null;
  createdAt: string;
}

export type InspectionCondition = 'GOOD' | 'ATTENTION' | 'CRITICAL' | 'NOT_APPLICABLE';
export const INSPECTION_CONDITIONS: InspectionCondition[] = ['GOOD', 'ATTENTION', 'CRITICAL', 'NOT_APPLICABLE'];

export interface ChecklistItem {
  item: string;
  area: string;
  condition: InspectionCondition;
  notes?: string;
}

export interface Inspection {
  id: string;
  checklist: ChecklistItem[];
  odometerReading?: number | null;
  fuelLevel?: string | null;
  exteriorNotes?: string | null;
  interiorNotes?: string | null;
  recommendations?: string | null;
  overallCondition: InspectionCondition;
  createdAt: string;
  updatedAt?: string;
  serviceOrderId: string;
  serviceOrder?: ServiceOrder;
  inspectedBy?: { id?: string; name: string } | null;
}

export type EstimateStatus = 'DRAFT' | 'SENT' | 'APPROVED' | 'REJECTED' | 'SUPERSEDED';
export type LineItemType = 'LABOUR' | 'PART' | 'PACKAGE' | 'OTHER';
export type ApprovalChannel = 'IN_PERSON' | 'PHONE' | 'SMS' | 'EMAIL' | 'WHATSAPP';
export const APPROVAL_CHANNELS: ApprovalChannel[] = ['IN_PERSON', 'PHONE', 'SMS', 'EMAIL', 'WHATSAPP'];

export interface EstimateItem {
  id: string;
  type: LineItemType;
  description: string;
  quantity: number;
  unitPrice: number;
  amount: number;
  partId?: string | null;
  labourRateId?: string | null;
  packageId?: string | null;
}

export interface Estimate {
  id: string;
  estimateNumber: string;
  status: EstimateStatus;
  subtotal: number;
  discount: number;
  taxRate: number;
  taxAmount: number;
  totalAmount: number;
  validUntil?: string | null;
  notes?: string | null;
  sentAt?: string | null;
  respondedAt?: string | null;
  approvalChannel?: ApprovalChannel | null;
  approvedByName?: string | null;
  responseNote?: string | null;
  createdAt: string;
  serviceOrderId: string;
  serviceOrder?: ServiceOrder;
  items?: EstimateItem[];
}

export interface Supplier {
  id: string;
  name: string;
  contactPerson?: string | null;
  phone?: string | null;
  email?: string | null;
  address?: string | null;
  gstNumber?: string | null;
  isActive: boolean;
  createdAt: string;
  _count?: { parts?: number; purchases?: number };
}

export interface Part {
  id: string;
  partName: string;
  partCode: string;
  partDescription?: string | null;
  category?: string | null;
  brand?: string | null;
  partPrice: number;
  costPrice: number;
  availableStock: number;
  minimumStock: number;
  location?: string | null;
  isAvailable: boolean;
  createdDate: string;
  supplierId?: string | null;
  supplier?: { id: string; name: string } | null;
}

export type PartMovementType = 'PURCHASE' | 'SERVICE_USAGE' | 'RETURN' | 'ADJUSTMENT';

export interface StockMovement {
  id: string;
  type: PartMovementType;
  quantity: number;
  balance: number;
  reference?: string | null;
  note?: string | null;
  createdAt: string;
  partId: string;
  part?: { id?: string; partName: string; partCode: string };
  createdBy?: { name: string } | null;
}

export type PurchaseStatus = 'DRAFT' | 'ORDERED' | 'RECEIVED' | 'CANCELLED';

export interface PurchaseItem {
  id: string;
  quantity: number;
  unitCost: number;
  amount: number;
  partId: string;
  part?: Part;
}

export interface PurchaseOrder {
  id: string;
  poNumber: string;
  status: PurchaseStatus;
  orderDate: string;
  expectedAt?: string | null;
  receivedAt?: string | null;
  totalAmount: number;
  notes?: string | null;
  createdAt: string;
  supplierId: string;
  supplier?: Supplier;
  items?: PurchaseItem[];
  _count?: { items?: number };
}

export interface TaxRate {
  id: string;
  name: string;
  rate: number;
  isDefault: boolean;
  isActive: boolean;
  createdAt: string;
}

export type DiscountType = 'PERCENT' | 'FLAT';

export interface Discount {
  id: string;
  code: string;
  name: string;
  type: DiscountType;
  value: number;
  maxDiscount?: number | null;
  validFrom?: string | null;
  validTo?: string | null;
  usageLimit?: number | null;
  usedCount: number;
  isActive: boolean;
  createdAt: string;
}

export type InvoiceStatus = 'DRAFT' | 'ISSUED' | 'PARTIALLY_PAID' | 'PAID' | 'CANCELLED';

export interface InvoiceItem {
  id: string;
  type: LineItemType;
  description: string;
  quantity: number;
  unitPrice: number;
  amount: number;
}

export interface Invoice {
  id: string;
  invoiceNumber: string;
  status: InvoiceStatus;
  labourTotal: number;
  partsTotal: number;
  subtotal: number;
  discount: number;
  taxRate: number;
  taxAmount: number;
  totalAmount: number;
  amountPaid: number;
  balance?: number;
  issuedAt?: string | null;
  dueAt?: string | null;
  notes?: string | null;
  createdAt: string;
  serviceOrderId: string;
  serviceOrder?: ServiceOrder;
  discountId?: string | null;
  discountRef?: Discount | null;
  items?: InvoiceItem[];
  payments?: Payment[];
}

export type PaymentMethod = 'CASH' | 'UPI' | 'CARD' | 'BANK_TRANSFER' | 'OTHER';
export const PAYMENT_METHODS: PaymentMethod[] = ['CASH', 'UPI', 'CARD', 'BANK_TRANSFER', 'OTHER'];
export type PaymentStatus = 'PENDING' | 'COMPLETED' | 'FAILED' | 'REFUNDED';

export interface Refund {
  id: string;
  amount: number;
  reason: string;
  processedBy?: string | null;
  createdAt: string;
  paymentId: string;
  payment?: Payment;
}

export interface Payment {
  id: string;
  paymentNumber?: string | null;
  amount: number;
  refundedAmount: number;
  method: PaymentMethod;
  status: PaymentStatus;
  transactionId?: string | null;
  idempotencyKey?: string | null;
  paidAt?: string | null;
  notes?: string | null;
  receivedBy?: string | null;
  createdAt: string;
  invoiceId: string;
  invoice?: Invoice;
  refunds?: Refund[];
}

export type NotificationChannel = 'EMAIL' | 'SMS' | 'WHATSAPP' | 'IN_APP';
export const NOTIFICATION_CHANNELS: NotificationChannel[] = ['SMS', 'EMAIL', 'WHATSAPP', 'IN_APP'];
export type NotificationStatus = 'QUEUED' | 'SENT' | 'FAILED';

export interface Notification {
  id: string;
  channel: NotificationChannel;
  type: string;
  subject?: string | null;
  message: string;
  recipient: string;
  status: NotificationStatus;
  error?: string | null;
  sentAt?: string | null;
  createdAt: string;
  customerId: string;
  customer?: { id: string; name: string };
  vehicleId?: string | null;
  vehicle?: { registrationNumber: string } | null;
  serviceOrderId?: string | null;
}

export type ReminderStatus = 'PENDING' | 'SENT' | 'COMPLETED' | 'CANCELLED';

export interface ServiceReminder {
  id: string;
  reminderMessage: string;
  reminderDate?: string | null;
  reminderMileage?: number | null;
  reminderStatus: ReminderStatus;
  notificationSentAt?: string | null;
  createdAt: string;
  vehicleId: string;
  vehicle?: Vehicle;
  relatedServiceOrderId?: string | null;
}

export interface Feedback {
  id: string;
  rating: number;
  comment?: string | null;
  response?: string | null;
  respondedAt?: string | null;
  createdAt: string;
  serviceOrderId: string;
  serviceOrder?: ServiceOrder;
  customerId: string;
  customer?: { id?: string; name: string };
}

export interface ServiceOrder {
  id: string;
  orderNumber: string;
  complaint: string;
  diagnosis?: string | null;
  workDescription?: string | null;
  status: ServiceStatus;
  priority: Priority | string;
  odometerReading?: number | null;
  fuelLevel?: string | null;
  laborCost: number;
  estimatedCost?: number | null;
  promisedAt?: string | null;
  startedAt?: string | null;
  actualCompletionAt?: string | null;
  qcPassed?: boolean | null;
  qcNotes?: string | null;
  qcAt?: string | null;
  deliveredAt?: string | null;
  createdAt: string;
  updatedAt?: string;
  vehicleId: string;
  vehicle?: Vehicle;
  mechanicId?: string | null;
  mechanic?: { id: string; name: string; phone?: string; specialization?: string | null } | null;
  booking?: Booking | null;
  inspection?: Inspection | null;
  estimates?: Estimate[];
  labourLines?: JobLabour[];
  partUsages?: PartUsage[];
  invoice?: Invoice | null;
  statusHistory?: StatusHistory[];
  feedback?: Feedback | null;
  allowedTransitions?: ServiceStatus[];
}

export interface Settings {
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

export interface ActivityEntry {
  id: string;
  action: string;
  entity: string;
  entityId?: string | null;
  summary: string;
  createdAt: string;
  user?: { name: string; role?: Role } | null;
}

export interface DashboardData {
  stats: {
    customers: number;
    vehicles: number;
    todaysBookings: number;
    activeJobs: number;
    completedThisMonth: number;
    pendingApprovals: number;
    mechanicsAvailable: number;
    mechanicsTotal: number;
    lowStockCount: number;
    revenueToday: number;
    revenueThisMonth: number;
    pendingPayments: number;
  } & Partial<DashboardStatsAdditions>;
  statusBreakdown: { status: ServiceStatus; count: number }[];
  revenueTrend: { date: string; amount: number }[];
  monthlyRevenue: { month: string; amount: number }[];
  lowStock: { id: string; partName: string; partCode: string; availableStock: number; minimumStock: number }[];
  todaysBookings: Booking[];
  recentActivity: ActivityEntry[];
  mechanics: { id: string; name: string; specialization?: string | null; isAvailable: boolean; activeJobs: number }[];
  // "Dashboard additions" (docs/API_CONTRACT.md) — optional so older payloads still type-check.
  bookingTrend?: { date: string; count: number }[];
  upcomingBookings?: Booking[];
  openJobs?: DashboardOpenJob[];
  recentCustomers?: DashboardCustomer[];
  notifications?: DashboardNotification[];
  period?: DashboardPeriod;
}

/** Totals added to `DashboardData.stats` by the dashboard additions. */
export interface DashboardStatsAdditions {
  totalBookings: number;
  pendingServices: number;
  vehiclesUnderService: number;
  completedServices: number;
  totalRevenue: number;
  openInvoices: number;
}

export interface DashboardOpenJob {
  id: string;
  orderNumber: string;
  status: ServiceStatus;
  priority: Priority | string;
  complaint: string;
  promisedAt?: string | null;
  createdAt: string;
  vehicle?: { registrationNumber: string; brand: string; model: string } | null;
  mechanic?: { id: string; name: string } | null;
}

export interface DashboardCustomer {
  id: string;
  name: string;
  phone: string;
  city?: string | null;
  createdAt: string;
  _count?: { vehicles?: number };
}

export interface DashboardNotification {
  id: string;
  type: string;
  channel: NotificationChannel;
  status: NotificationStatus;
  subject?: string | null;
  message: string;
  createdAt: string;
  customer?: { id: string; name: string } | null;
}

export interface DashboardPeriod {
  from: string;
  to: string;
  revenue: number;
  bookings: number;
  jobsCreated: number;
  jobsCompleted: number;
  newCustomers: number;
  avgTurnaroundHours: number | null;
  /** Percent of promised jobs finished on time. */
  onTimeRate: number | null;
  avgRating: number | null;
  feedbackCount: number;
}



export interface ReportSummary {
  range: { from: string; to: string };
  revenue: {
    collected: number;
    refunded: number;
    net: number;
    invoiced: number;
    outstanding: number;
    invoiceCount: number;
    avgTicket: number;
  };
  revenueByDay: { date: string; amount: number }[];
  paymentsByMethod: { method: PaymentMethod; amount: number; count: number }[];
  jobsByStatus: { status: ServiceStatus; count: number }[];
  topServices: { description: string; count: number; amount: number }[];
  topParts: { partId: string; partName: string; partCode: string; quantity: number; amount: number }[];
  mechanicPerformance: {
    mechanicId: string;
    name: string;
    jobsCompleted: number;
    labourAmount: number;
    avgRating: number | null;
  }[];
  customerGrowth: { month: string; count: number }[];
  feedback: { average: number; count: number };
  inventoryValue: { atCost: number; atRetail: number };
}
