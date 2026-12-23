// Response shapes for the customer endpoints (docs/API_CONTRACT.md).

export interface CustomerVehicleChip {
  id: string;
  registrationNumber: string;
  brand: string;
  model: string;
}

export interface CustomerRow {
  id: string;
  name: string;
  email: string;
  phone: string;
  address?: string | null;
  city?: string | null;
  notes?: string | null;
  createdAt: string;
  updatedAt?: string;
  vehicles?: CustomerVehicleChip[];
  _count?: { vehicles?: number; bookings?: number; notifications?: number };
}

export interface CustomerVehicle extends CustomerVehicleChip {
  type: string;
  variant?: string | null;
  manufacturingYear?: number | null;
  color?: string | null;
  fuelType?: string | null;
  transmission?: string | null;
  currentMileage?: number | null;
  insuranceExpiry?: string | null;
  createdAt: string;
}

export interface CustomerBooking {
  id: string;
  bookingNumber: string;
  scheduledAt: string;
  complaint: string;
  status: string;
  vehicle?: { id: string; registrationNumber: string; brand: string; model: string };
}

export interface CustomerFeedback {
  id: string;
  rating: number;
  comment?: string | null;
  response?: string | null;
  createdAt: string;
}

export interface CustomerOrder {
  id: string;
  orderNumber: string;
  status: string;
  complaint: string;
  createdAt: string;
  vehicle?: { registrationNumber: string; brand: string; model: string };
  invoice?: { id: string; invoiceNumber: string; status: string; totalAmount: number; amountPaid: number } | null;
}

export interface CustomerDetail extends Omit<CustomerRow, 'vehicles'> {
  vehicles: CustomerVehicle[];
  bookings: CustomerBooking[];
  feedback: CustomerFeedback[];
  recentOrders: CustomerOrder[];
  totals: { invoiced: number; paid: number };
}
