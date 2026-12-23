// Response shapes for the billing endpoints (docs/API_CONTRACT.md, backend/src/invoices,
// payments, pricing). Money is serialised as numbers, dates as ISO strings.

import type {
  Discount,
  DiscountType,
  InvoiceStatus,
  LineItemType,
  PaymentMethod,
  PaymentStatus,
  ServiceStatus,
  Settings,
  TaxRate,
} from '../../lib/types';

export type { Discount, DiscountType, InvoiceStatus, PaymentMethod, PaymentStatus, Settings, TaxRate };

/** GET /discounts rows carry the number of invoices that used the code. */
export interface DiscountRow extends Discount {
  _count?: { invoices?: number };
}

export interface InvoiceListRow {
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
  balance: number;
  issuedAt?: string | null;
  dueAt?: string | null;
  notes?: string | null;
  createdAt: string;
  updatedAt?: string;
  serviceOrderId: string;
  discountId?: string | null;
  serviceOrder?: {
    id: string;
    orderNumber: string;
    status: ServiceStatus;
    vehicle?: {
      registrationNumber: string;
      brand: string;
      model: string;
      customer?: { id: string; name: string; phone: string };
    };
  };
}

export interface InvoiceLine {
  id: string;
  type: LineItemType;
  description: string;
  quantity: number;
  unitPrice: number;
  amount: number;
}

export interface RefundRecord {
  id: string;
  amount: number;
  reason: string;
  processedBy?: string | null;
  createdAt: string;
  paymentId: string;
}

export interface InvoicePayment {
  id: string;
  paymentNumber?: string | null;
  amount: number;
  refundedAmount: number;
  method: PaymentMethod;
  status: PaymentStatus;
  transactionId?: string | null;
  paidAt?: string | null;
  notes?: string | null;
  receivedBy?: string | null;
  createdAt: string;
  invoiceId: string;
  refunds?: RefundRecord[];
}

export interface InvoiceCustomer {
  id: string;
  name: string;
  phone: string;
  email?: string | null;
  address?: string | null;
  city?: string | null;
}

/** GET /invoices/:id */
export interface InvoiceDetail extends Omit<InvoiceListRow, 'serviceOrder'> {
  items: InvoiceLine[];
  payments: InvoicePayment[];
  discountRef?: Discount | null;
  serviceOrder: {
    id: string;
    orderNumber: string;
    status: ServiceStatus;
    complaint: string;
    odometerReading?: number | null;
    actualCompletionAt?: string | null;
    deliveredAt?: string | null;
    createdAt: string;
    vehicle: {
      id: string;
      registrationNumber: string;
      type?: string;
      brand: string;
      model: string;
      variant?: string | null;
      manufacturingYear?: number | null;
      color?: string | null;
      fuelType?: string | null;
      vin?: string | null;
      currentMileage?: number | null;
      customer: InvoiceCustomer;
    };
    mechanic?: { id: string; name: string } | null;
  };
}

/** GET /payments rows (and GET /payments/:id) include what is still refundable. */
export interface PaymentRow extends InvoicePayment {
  refundable: number;
  invoice?: {
    id: string;
    invoiceNumber: string;
    status: InvoiceStatus;
    serviceOrder?: {
      id?: string;
      orderNumber: string;
      vehicle?: { registrationNumber: string; customer?: { id: string; name: string } };
    };
  };
}

/** GET /payments/refunds rows. */
export interface RefundRow extends RefundRecord {
  payment?: {
    id: string;
    paymentNumber?: string | null;
    method: PaymentMethod;
    amount: number;
    refundedAmount: number;
    status: PaymentStatus;
    invoice?: {
      id: string;
      invoiceNumber: string;
      status: InvoiceStatus;
      serviceOrder?: {
        orderNumber: string;
        vehicle?: { registrationNumber: string; customer?: { id: string; name: string } };
      };
    };
  };
}

/**
 * GET /payments/summary — totals for every payment matching the list filters.
 * `count` covers all matches; collected/refunded/byMethod only COMPLETED and
 * REFUNDED payments (byMethod sorted by amount, largest first).
 */
export interface PaymentSummary {
  count: number;
  collected: number;
  refunded: number;
  net: number;
  byMethod: { method: PaymentMethod; amount: number; count: number }[];
}

/** GET /payments/refunds/summary — totals for every refund matching the list filters. */
export interface RefundSummary {
  count: number;
  amount: number;
}

/** GET /service-orders?status=COMPLETED rows, used to pick a job to bill. */
export interface BillableJobRow {
  id: string;
  orderNumber: string;
  status: ServiceStatus;
  complaint: string;
  createdAt: string;
  actualCompletionAt?: string | null;
  qcAt?: string | null;
  vehicle?: {
    id: string;
    registrationNumber: string;
    brand: string;
    model: string;
    customer?: { id: string; name: string; phone: string };
  };
  mechanic?: { id: string; name: string } | null;
  invoice?: { id: string; status: InvoiceStatus; totalAmount: number; amountPaid: number } | null;
}

/** The parts of GET /service-orders/:id needed to preview an invoice. */
export interface JobForInvoice {
  id: string;
  orderNumber: string;
  status: ServiceStatus;
  complaint: string;
  vehicle?: {
    registrationNumber: string;
    brand: string;
    model: string;
    customer?: { id: string; name: string; phone: string };
  };
  mechanic?: { id: string; name: string } | null;
  labourLines?: { id: string; description: string; hours: number; rate: number; amount: number }[];
  partUsages?: { id: string; quantity: number; unitPrice: number; part?: { partName: string; partCode: string } }[];
  totals?: { labour: number; parts: number; total: number };
}

/** GET /discounts/validate */
export interface DiscountValidation {
  discount: Discount;
  amount: number;
}
