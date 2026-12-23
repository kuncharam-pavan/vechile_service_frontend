import { describe, expect, it } from 'vitest';
import { reportCsv, reportCsvFilename, type ReportSectionId } from './reportCsv';
import { formatHours, movementLabel, paymentMethodLabel, sentence, signed, vehicleTypeLabel } from './reportUtils';
import type { ReportData } from './types';

const report: ReportData = {
  range: { from: '2026-11-18T18:30:00.000Z', to: '2026-12-18T18:29:59.999Z' },
  revenue: { collected: 52000.5, refunded: 2000, net: 50000.5, invoiced: 61000, outstanding: 11000, invoiceCount: 8, avgTicket: 7625 },
  revenueByDay: [
    { date: '2026-12-17', amount: 1500 },
    { date: '2026-12-18', amount: -200 },
  ],
  revenueByMonth: [
    { month: '2026-11', amount: 20000 },
    { month: '2026-12', amount: 30000.5 },
  ],
  paymentsByMethod: [
    { method: 'UPI', amount: 30000, count: 5 },
    { method: 'BANK_TRANSFER', amount: 22000.5, count: 2 },
  ],
  jobsByStatus: [
    { status: 'PENDING', count: 2 },
    { status: 'READY_FOR_DELIVERY', count: 1 },
  ],
  jobs: { created: 12, completed: 9, delivered: 7, cancelled: 1, avgTurnaroundHours: 26.5 },
  topServices: [{ description: 'Periodic service, petrol', count: 4, amount: 12000 }],
  topParts: [{ partId: 'p1', partName: 'Oil filter', partCode: 'OF-01', quantity: 6, amount: 1800 }],
  mechanicPerformance: [
    { mechanicId: 'm1', name: 'Suresh', isActive: true, jobsCompleted: 5, labourAmount: 9000, avgRating: 4.5, ratings: 2 },
    { mechanicId: 'm2', name: 'Imran', isActive: false, jobsCompleted: 1, labourAmount: 800, avgRating: null, ratings: 0 },
  ],
  customerGrowth: [{ month: '2026-12', count: 3 }],
  topCustomers: [{ customerId: 'c1', name: '=cmd|calc', invoices: 2, amount: 15000 }],
  vehicleTypes: [{ type: 'SUV', count: 4 }],
  topBrands: [{ brand: 'Hyundai', count: 3 }],
  feedback: { average: 4.25, count: 4 },
  inventoryValue: { atCost: 100000, atRetail: 140000, skus: 42, lowStock: 3 },
  stockFlow: [
    { type: 'PURCHASE', quantity: 40 },
    { type: 'SERVICE_USAGE', quantity: -12 },
    { type: 'RETURN', quantity: 1 },
    { type: 'ADJUSTMENT', quantity: 0 },
  ],
};

const lines = (section: ReportSectionId) => reportCsv(section, report).split('\r\n');

describe('reportCsv', () => {
  it('exports revenue KPIs as metric rows', () => {
    const l = lines('revenue');
    expect(l[0]).toBe('Metric,Value');
    expect(l).toContain('Net revenue,50000.5');
    expect(l).toContain('Invoices issued,8');
    expect(l).toHaveLength(8);
  });

  it('exports daily and monthly revenue with raw numbers', () => {
    expect(lines('revenue-by-day')).toEqual(['Date,Net revenue', '2026-12-17,1500', '2026-12-18,-200']);
    expect(lines('revenue-by-month')).toEqual(['Month,Net revenue', '2026-11,20000', '2026-12,30000.5']);
  });

  it('labels payment methods', () => {
    expect(lines('payment-methods')).toEqual(['Method,Payments,Amount', 'UPI,5,30000', 'Bank transfer,2,22000.5']);
  });

  it('combines job KPIs and the status breakdown', () => {
    const l = lines('jobs');
    expect(l[0]).toBe('Group,Item,Value');
    expect(l).toContain('Summary,Average turnaround (hours),26.5');
    expect(l).toContain('"Created in period, by current status",Ready for delivery,1');
  });

  it('exports services, parts, technicians and customers', () => {
    expect(lines('top-services')[1]).toBe('"Periodic service, petrol",4,12000');
    expect(lines('top-parts')).toEqual(['Part,Code,Quantity,Amount', 'Oil filter,OF-01,6,1800']);
    expect(lines('technicians')).toEqual([
      'Technician,Active,Jobs completed,Labour billed,Average rating,Ratings',
      'Suresh,Yes,5,9000,4.5,2',
      'Imran,No,1,800,,0',
    ]);
    expect(lines('customer-growth')).toEqual(['Month,New customers', '2026-12,3']);
  });

  it('neutralises spreadsheet formulas in names', () => {
    expect(lines('top-customers')[1]).toBe(`'=cmd|calc,2,15000`);
  });

  it('exports vehicles, feedback and inventory', () => {
    expect(lines('vehicles')).toEqual(['Group,Item,Job cards', 'Vehicle type,SUV,4', 'Brand,Hyundai,3']);
    expect(lines('feedback')).toEqual(['Metric,Value', 'Average rating,4.25', 'Reviews,4']);
    const inv = lines('inventory');
    expect(inv).toContain('Stock on hand,Value at cost,100000');
    expect(inv).toContain('Stock flow in period (units),Fitted on jobs,-12');
  });

  it('leaves the average blank when there is no feedback', () => {
    const csv = reportCsv('feedback', { ...report, feedback: { average: 0, count: 0 } });
    expect(csv.split('\r\n')[1]).toBe('Average rating,');
  });

  it('names files after the section and range', () => {
    expect(reportCsvFilename('top-parts', { from: '2026-11-19', to: '2026-12-18' })).toBe('report-top-parts_2026-11-19_to_2026-12-18.csv');
  });
});

describe('report labels', () => {
  it('formats labels and figures', () => {
    expect(paymentMethodLabel('BANK_TRANSFER')).toBe('Bank transfer');
    expect(paymentMethodLabel('UPI')).toBe('UPI');
    expect(vehicleTypeLabel('SUV')).toBe('SUV');
    expect(vehicleTypeLabel('SCOOTER')).toBe('Scooter');
    expect(movementLabel('SERVICE_USAGE')).toBe('Fitted on jobs');
    expect(sentence('AWAITING_APPROVAL')).toBe('Awaiting approval');
    expect(formatHours(26.54)).toBe('26.5 h');
    expect(formatHours(72)).toBe('3.0 days');
    expect(formatHours(null)).toBe('—');
    expect(signed(12)).toBe('+12');
    expect(signed(-1200)).toBe('−1,200');
    expect(signed(0)).toBe('0');
  });
});
