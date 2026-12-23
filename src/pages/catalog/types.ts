export interface CategoryRef {
  id: string;
  name: string;
}

export interface ServiceCategory {
  id: string;
  name: string;
  description?: string | null;
  isActive: boolean;
  createdAt?: string;
  _count?: { packages: number };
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
  category?: CategoryRef | null;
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
  category?: CategoryRef | null;
}
