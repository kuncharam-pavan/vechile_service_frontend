import type { PartMovementType, ReportSummary } from '../../lib/types';

// GET /reports/summary — the base ReportSummary plus the additive fields listed in
// docs/API_CONTRACT.md ("Reports additions") and backend/src/reports/reports.service.ts.

export type MechanicPerformanceRow = ReportSummary['mechanicPerformance'][number] & {
  isActive: boolean;
  /** Number of ratings behind avgRating (avgRating is null when 0). */
  ratings: number;
};

export interface ReportJobs {
  created: number;
  completed: number;
  delivered: number;
  cancelled: number;
  avgTurnaroundHours: number | null;
}

export interface ReportData extends ReportSummary {
  revenueByMonth: { month: string; amount: number }[];
  jobs: ReportJobs;
  topCustomers: { customerId: string; name: string; invoices: number; amount: number }[];
  vehicleTypes: { type: string; count: number }[];
  topBrands: { brand: string; count: number }[];
  /** Net signed quantity per movement type in the period (SERVICE_USAGE is negative). */
  stockFlow: { type: PartMovementType; quantity: number }[];
  inventoryValue: ReportSummary['inventoryValue'] & { skus: number; lowStock: number };
  mechanicPerformance: MechanicPerformanceRow[];
}
