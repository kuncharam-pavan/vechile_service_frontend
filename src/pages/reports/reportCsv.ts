import {
  movementLabel,
  paymentMethodLabel,
  sentence,
  toCsv,
  vehicleTypeLabel,
  type CsvColumn,
  type DateRange,
} from './reportUtils';
import type { ReportData } from './types';

/** Report sections that can be exported on their own. */
export type ReportSectionId =
  | 'revenue'
  | 'revenue-by-day'
  | 'revenue-by-month'
  | 'payment-methods'
  | 'jobs'
  | 'top-services'
  | 'top-parts'
  | 'technicians'
  | 'customer-growth'
  | 'top-customers'
  | 'vehicles'
  | 'feedback'
  | 'inventory';

interface Row3 {
  group: string;
  item: string;
  value: string | number | null;
}

const groupColumns = (valueHeader = 'Value'): CsvColumn<Row3>[] => [
  { header: 'Group', value: (r) => r.group },
  { header: 'Item', value: (r) => r.item },
  { header: valueHeader, value: (r) => r.value },
];

const metricColumns: CsvColumn<{ metric: string; value: string | number | null }>[] = [
  { header: 'Metric', value: (r) => r.metric },
  { header: 'Value', value: (r) => r.value },
];

/** CSV text (header + rows, numbers unformatted) for one section of the report. */
export function reportCsv(section: ReportSectionId, data: ReportData): string {
  switch (section) {
    case 'revenue': {
      const r = data.revenue;
      return toCsv(
        [
          { metric: 'Collected (payments received)', value: r.collected },
          { metric: 'Refunded', value: r.refunded },
          { metric: 'Net revenue', value: r.net },
          { metric: 'Invoiced', value: r.invoiced },
          { metric: 'Outstanding on invoices issued in the period', value: r.outstanding },
          { metric: 'Invoices issued', value: r.invoiceCount },
          { metric: 'Average ticket', value: r.avgTicket },
        ],
        metricColumns,
      );
    }
    case 'revenue-by-day':
      return toCsv(data.revenueByDay, [
        { header: 'Date', value: (r) => r.date },
        { header: 'Net revenue', value: (r) => r.amount },
      ]);
    case 'revenue-by-month':
      return toCsv(data.revenueByMonth, [
        { header: 'Month', value: (r) => r.month },
        { header: 'Net revenue', value: (r) => r.amount },
      ]);
    case 'payment-methods':
      return toCsv(data.paymentsByMethod, [
        { header: 'Method', value: (r) => paymentMethodLabel(r.method) },
        { header: 'Payments', value: (r) => r.count },
        { header: 'Amount', value: (r) => r.amount },
      ]);
    case 'jobs': {
      const j = data.jobs;
      const rows: Row3[] = [
        { group: 'Summary', item: 'Created', value: j.created },
        { group: 'Summary', item: 'Completed', value: j.completed },
        { group: 'Summary', item: 'Delivered', value: j.delivered },
        { group: 'Summary', item: 'Cancelled', value: j.cancelled },
        { group: 'Summary', item: 'Average turnaround (hours)', value: j.avgTurnaroundHours },
        ...data.jobsByStatus.map((s) => ({ group: 'Created in period, by current status', item: sentence(s.status), value: s.count })),
      ];
      return toCsv(rows, groupColumns());
    }
    case 'top-services':
      return toCsv(data.topServices, [
        { header: 'Service', value: (r) => r.description },
        { header: 'Times billed', value: (r) => r.count },
        { header: 'Amount', value: (r) => r.amount },
      ]);
    case 'top-parts':
      return toCsv(data.topParts, [
        { header: 'Part', value: (r) => r.partName },
        { header: 'Code', value: (r) => r.partCode },
        { header: 'Quantity', value: (r) => r.quantity },
        { header: 'Amount', value: (r) => r.amount },
      ]);
    case 'technicians':
      return toCsv(data.mechanicPerformance, [
        { header: 'Technician', value: (r) => r.name },
        { header: 'Active', value: (r) => (r.isActive ? 'Yes' : 'No') },
        { header: 'Jobs completed', value: (r) => r.jobsCompleted },
        { header: 'Labour billed', value: (r) => r.labourAmount },
        { header: 'Average rating', value: (r) => r.avgRating },
        { header: 'Ratings', value: (r) => r.ratings },
      ]);
    case 'customer-growth':
      return toCsv(data.customerGrowth, [
        { header: 'Month', value: (r) => r.month },
        { header: 'New customers', value: (r) => r.count },
      ]);
    case 'top-customers':
      return toCsv(data.topCustomers, [
        { header: 'Customer', value: (r) => r.name },
        { header: 'Invoices', value: (r) => r.invoices },
        { header: 'Amount invoiced', value: (r) => r.amount },
      ]);
    case 'vehicles':
      return toCsv(
        [
          ...data.vehicleTypes.map((t) => ({ group: 'Vehicle type', item: vehicleTypeLabel(t.type), value: t.count })),
          ...data.topBrands.map((b) => ({ group: 'Brand', item: b.brand, value: b.count })),
        ],
        groupColumns('Job cards'),
      );
    case 'feedback':
      return toCsv(
        [
          { metric: 'Average rating', value: data.feedback.count ? data.feedback.average : null },
          { metric: 'Reviews', value: data.feedback.count },
        ],
        metricColumns,
      );
    case 'inventory': {
      const v = data.inventoryValue;
      const rows: Row3[] = [
        { group: 'Stock on hand', item: 'Value at cost', value: v.atCost },
        { group: 'Stock on hand', item: 'Value at retail', value: v.atRetail },
        { group: 'Stock on hand', item: 'Parts (SKUs)', value: v.skus },
        { group: 'Stock on hand', item: 'At or below minimum stock', value: v.lowStock },
        ...data.stockFlow.map((f) => ({ group: 'Stock flow in period (units)', item: movementLabel(f.type), value: f.quantity })),
      ];
      return toCsv(rows, groupColumns());
    }
  }
}

/** report-top-parts_2026-11-19_to_2026-12-18.csv */
export function reportCsvFilename(section: ReportSectionId, range: DateRange): string {
  return `report-${section}_${range.from}_to_${range.to}.csv`;
}
