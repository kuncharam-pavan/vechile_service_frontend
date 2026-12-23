// Response shapes for the mechanic endpoints (docs/API_CONTRACT.md).

export interface MechanicRow {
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
  userId?: string | null;
  createdAt: string;
  user?: { id: string; email: string; name?: string } | null;
  activeJobs?: number;
}

export interface MechanicJob {
  id: string;
  orderNumber: string;
  status: string;
  complaint: string;
  priority?: string;
  createdAt: string;
  promisedAt?: string | null;
  vehicle?: { registrationNumber: string; brand: string; model: string };
}

export interface MechanicDetail extends MechanicRow {
  serviceOrders: MechanicJob[];
  stats: { completedJobs: number; labourBilled: number; hoursLogged: number };
}
