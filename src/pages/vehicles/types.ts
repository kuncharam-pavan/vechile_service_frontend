// Response shapes for the vehicle endpoints (docs/API_CONTRACT.md).

export interface VehicleRecord {
  id: string;
  registrationNumber: string;
  type: string;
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
  customerId: string;
  createdAt: string;
  updatedAt?: string;
}

export interface VehicleRow extends VehicleRecord {
  customer?: { id: string; name: string; phone: string };
  _count?: { serviceOrders?: number };
}

export interface VehicleReminder {
  id: string;
  reminderMessage: string;
  reminderDate?: string | null;
  reminderMileage?: number | null;
  reminderStatus: string;
  notificationSentAt?: string | null;
}

export interface VehicleBooking {
  id: string;
  bookingNumber: string;
  scheduledAt: string;
  status: string;
  complaint: string;
}

export interface VehicleDetail extends VehicleRecord {
  customer: { id: string; name: string; phone: string; email: string; city?: string | null; address?: string | null };
  reminders: VehicleReminder[];
  bookings: VehicleBooking[];
  _count?: { serviceOrders?: number };
}

export interface HistoryOrder {
  id: string;
  orderNumber: string;
  status: string;
  complaint: string;
  diagnosis?: string | null;
  workDescription?: string | null;
  odometerReading?: number | null;
  createdAt: string;
  deliveredAt?: string | null;
  mechanic?: { id: string; name: string } | null;
  labourLines: { id: string; description: string; hours: number; rate: number; amount: number }[];
  partUsages: { id: string; quantity: number; unitPrice: number; part?: { partName: string; partCode: string } }[];
  invoice?: { id: string; invoiceNumber: string; status: string; totalAmount: number; amountPaid: number } | null;
  feedback?: { rating: number; comment?: string | null } | null;
  inspection?: { overallCondition: string; recommendations?: string | null } | null;
}

export interface VehicleHistory {
  vehicle: VehicleRecord & { customer?: { id: string; name: string; phone: string } };
  orders: HistoryOrder[];
  summary: { visits: number; completed: number; totalSpent: number; lastVisit: string | null };
}

/** GET /service-reminders rows (used for next-service badges). */
export interface ReminderRow extends VehicleReminder {
  vehicleId: string;
  createdAt: string;
}

/** POST /vehicles, POST /vehicles/register and PATCH /vehicles/:id responses. */
export interface SavedVehicle extends VehicleRecord {
  customer?: { id: string; name: string; phone: string; email?: string };
}
