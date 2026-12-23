// Workshop-workflow types (bookings, job cards, inspections, estimates), shaped
// after docs/API_CONTRACT.md. Money is serialised as numbers, dates as ISO strings.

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

export type Priority = 'LOW' | 'NORMAL' | 'HIGH' | 'URGENT';
export type BookingStatus = 'PENDING' | 'CONFIRMED' | 'CHECKED_IN' | 'CANCELLED' | 'NO_SHOW';
export type EstimateStatus = 'DRAFT' | 'SENT' | 'APPROVED' | 'REJECTED' | 'SUPERSEDED';
export type LineItemType = 'LABOUR' | 'PART' | 'PACKAGE' | 'OTHER';
export type InspectionCondition = 'GOOD' | 'ATTENTION' | 'CRITICAL' | 'NOT_APPLICABLE';
export type ApprovalChannel = 'IN_PERSON' | 'PHONE' | 'SMS' | 'EMAIL' | 'WHATSAPP';
export type InvoiceStatus = 'DRAFT' | 'ISSUED' | 'PARTIALLY_PAID' | 'PAID' | 'CANCELLED';

export interface CustomerRef {
  id: string;
  name: string;
  phone?: string;
  email?: string;
  address?: string | null;
  city?: string | null;
}

export interface VehicleRef {
  id: string;
  registrationNumber: string;
  brand: string;
  model: string;
  type?: string;
  variant?: string | null;
  color?: string | null;
  fuelType?: string | null;
  transmission?: string | null;
  manufacturingYear?: number | null;
  currentMileage?: number | null;
  customerId?: string;
  customer?: CustomerRef;
}

export interface MechanicRef {
  id: string;
  name: string;
  phone?: string;
  specialization?: string | null;
  skillLevel?: string | null;
  isAvailable?: boolean;
  isActive?: boolean;
  activeJobs?: number;
}

export interface ServicePackageRef {
  id: string;
  code: string;
  name: string;
  labourCharge: number;
  estimatedMinutes?: number;
  description?: string | null;
  inclusions?: string[];
  recommendedEveryKm?: number | null;
  isActive?: boolean;
  category?: { id: string; name: string };
}

export interface LabourRateRef {
  id: string;
  code: string;
  name: string;
  rateType: 'FLAT' | 'HOURLY';
  amount: number;
  description?: string | null;
  isActive?: boolean;
  category?: { id: string; name: string } | null;
}

export interface PartRef {
  id: string;
  partName: string;
  partCode: string;
  partPrice: number;
  availableStock: number;
  minimumStock?: number;
  isAvailable?: boolean;
  category?: string | null;
  brand?: string | null;
  location?: string | null;
}

export interface TaxRateRef {
  id: string;
  name: string;
  rate: number;
  isDefault: boolean;
  isActive: boolean;
}

export interface WorkshopSettings {
  workshopName: string;
  tagline?: string;
  address?: string;
  phone?: string;
  email?: string;
  gstNumber?: string;
  currency?: string;
  bookingSlotCapacity?: number;
  openingTime?: string;
  closingTime?: string;
}

export interface Booking {
  id: string;
  bookingNumber: string;
  scheduledAt: string;
  complaint: string;
  notes?: string | null;
  status: BookingStatus;
  createdAt: string;
  customerId: string;
  vehicleId: string;
  servicePackageId?: string | null;
  serviceOrderId?: string | null;
  customer?: CustomerRef;
  vehicle?: VehicleRef;
  servicePackage?: ServicePackageRef | null;
  serviceOrder?: { id: string; orderNumber: string; status: ServiceStatus } | null;
}

export interface JobLabour {
  id: string;
  description: string;
  hours: number;
  rate: number;
  amount: number;
  createdAt: string;
  mechanicId?: string | null;
  labourRateId?: string | null;
  mechanic?: { id: string; name: string } | null;
  labourRate?: { id: string; code: string; name: string } | null;
}

export interface PartUsage {
  id: string;
  quantity: number;
  unitPrice: number;
  createdAt: string;
  partId: string;
  serviceOrderId: string;
  part?: { id: string; partName: string; partCode: string; availableStock?: number };
}

export interface StatusHistory {
  id: string;
  fromStatus: ServiceStatus | null;
  toStatus: ServiceStatus;
  note?: string | null;
  changedBy?: string | null;
  createdAt: string;
}

export interface ChecklistItem {
  item: string;
  area: string;
  condition: InspectionCondition;
  notes?: string;
}

export interface JobSummary {
  id: string;
  orderNumber: string;
  status: ServiceStatus;
  vehicle?: VehicleRef;
}

/** The job card as embedded in inspection and estimate payloads (vehicle id/customer only on details). */
export interface EmbeddedJob {
  id: string;
  orderNumber: string;
  status: ServiceStatus;
  mechanicId?: string | null;
  complaint?: string;
  promisedAt?: string | null;
  vehicle?: {
    id?: string;
    registrationNumber: string;
    brand: string;
    model: string;
    customer?: CustomerRef;
  };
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
  updatedAt: string;
  serviceOrderId: string;
  inspectedBy?: { id?: string; name: string } | null;
  serviceOrder?: EmbeddedJob;
}

export interface ChecklistTemplateItem {
  item: string;
  area: string;
}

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
  items?: EstimateItem[];
  serviceOrder?: EmbeddedJob;
  _count?: { items?: number };
}

export interface InvoiceSummary {
  id: string;
  invoiceNumber: string;
  status: InvoiceStatus;
  totalAmount: number;
  amountPaid: number;
  labourTotal?: number;
  partsTotal?: number;
  subtotal?: number;
  discount?: number;
  taxRate?: number;
  taxAmount?: number;
  balance?: number;
  issuedAt?: string | null;
  dueAt?: string | null;
  createdAt?: string;
}

export interface FeedbackSummary {
  id: string;
  rating: number;
  comment?: string | null;
  response?: string | null;
  respondedAt?: string | null;
  createdAt?: string;
}

export interface JobTotals {
  labour: number;
  parts: number;
  total: number;
}

export interface JobCard {
  id: string;
  orderNumber: string;
  complaint: string;
  diagnosis?: string | null;
  workDescription?: string | null;
  status: ServiceStatus;
  priority: Priority | string;
  odometerReading?: number | null;
  fuelLevel?: string | null;
  laborCost?: number;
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
  mechanicId?: string | null;
  vehicle?: VehicleRef;
  mechanic?: MechanicRef | null;
  booking?: Booking | null;
  inspection?: Inspection | null;
  estimates?: Estimate[];
  labourLines?: JobLabour[];
  partUsages?: PartUsage[];
  invoice?: InvoiceSummary | null;
  statusHistory?: StatusHistory[];
  feedback?: FeedbackSummary | null;
  /** Manual PATCH /status moves the caller may make right now (detail endpoint only). */
  allowedTransitions?: ServiceStatus[];
  /** Whether the caller may cancel the job (detail endpoint only). */
  canCancel?: boolean;
  /** Labour + parts recorded on the job (detail endpoint only). */
  totals?: JobTotals;
}

/** A row from GET /service-orders: the invoice is a slim summary without its number. */
export type JobRow = Omit<JobCard, 'invoice'> & {
  invoice?: { id: string; status: InvoiceStatus; totalAmount: number; amountPaid: number } | null;
};

export type BoardCounts = Partial<Record<ServiceStatus, number>>;
