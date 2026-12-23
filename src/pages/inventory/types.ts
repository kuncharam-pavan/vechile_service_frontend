export interface SupplierRef {
  id: string;
  name: string;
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
  createdAt?: string;
  _count?: { parts: number; purchases: number };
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
  supplierId?: string | null;
  supplier?: SupplierRef | null;
  createdDate?: string;
  updatedDate?: string;
}

export type MovementType = 'PURCHASE' | 'SERVICE_USAGE' | 'RETURN' | 'ADJUSTMENT';

export interface StockMovement {
  id: string;
  type: MovementType;
  quantity: number;
  balance: number;
  reference?: string | null;
  note?: string | null;
  createdAt: string;
  partId: string;
  part?: { id?: string; partName: string; partCode: string } | null;
  createdBy?: { name: string } | null;
}

export type PurchaseStatus = 'DRAFT' | 'ORDERED' | 'RECEIVED' | 'CANCELLED';

export interface PurchaseItem {
  id: string;
  quantity: number;
  unitCost: number;
  amount: number;
  partId: string;
  part?: Partial<Part> & { partName: string; partCode: string };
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
  updatedAt?: string;
  supplierId: string;
  supplier?: (Supplier | SupplierRef) | null;
  items?: PurchaseItem[];
  _count?: { items: number };
}

/** What the purchase-order form submits (POST /purchases body); empty optional values are left out. */
export interface PurchasePayload {
  supplierId: string;
  /** YYYY-MM-DD */
  expectedAt?: string;
  notes?: string;
  items: { partId: string; quantity: number; unitCost: number }[];
}

/**
 * PATCH /purchases/:id body (drafts only): just the changed fields. null clears
 * the expected date or the notes; `items`, when sent, replaces the whole list.
 */
export interface PurchaseUpdatePayload {
  supplierId?: string;
  expectedAt?: string | null;
  notes?: string | null;
  items?: PurchasePayload['items'];
}

/** Editable line in the purchase-order builder. */
export interface PurchaseLine {
  partId: string;
  partName: string;
  partCode: string;
  availableStock: number;
  quantity: number;
  unitCost: number;
}
