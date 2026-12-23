import type { ReactElement } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { ConfirmProvider, ToastProvider } from '../../components/ui';
import NotificationsPage from '../engagement/NotificationsPage';
import RemindersPage from '../engagement/RemindersPage';
import FeedbackPage from '../engagement/FeedbackPage';
import ReportsPage from '../reports/ReportsPage';
import UsersPage from './UsersPage';
import RolesPage from './RolesPage';
import SettingsPage from './SettingsPage';
import ActivityPage from './ActivityPage';

// Render smoke tests: every FE4 page against a mocked API (fetch), signed in as an admin.

vi.mock('../../auth/AuthContext', () => ({
  useAuth: () => ({
    user: { id: 'admin-1', name: 'Admin', email: 'admin@apex.in', role: 'ADMIN', isActive: true, createdAt: '2026-01-01', permissions: [] },
    loading: false,
    can: () => true,
    login: async () => undefined,
    logout: async () => undefined,
    refresh: async () => undefined,
  }),
}));

const iso = (d: string) => new Date(d).toISOString();
const page = (data: unknown[]) => ({ data, meta: { total: data.length, page: 1, limit: 15, totalPages: 1 } });

const settings = {
  workshopName: 'Apex Auto Care',
  tagline: 'Precision service',
  address: '42 Ring Road',
  phone: '+91 40 4000 1234',
  email: 'service@apex.in',
  gstNumber: '36ABCDE1234F1Z5',
  currency: 'INR',
  invoiceDueDays: 7,
  bookingSlotCapacity: 6,
  openingTime: '09:00',
  closingTime: '19:00',
  reminderIntervalMonths: 6,
  reminderIntervalKm: 10000,
};

const report = {
  range: { from: iso('2026-11-20T00:00:00'), to: iso('2026-12-19T23:59:59') },
  revenue: { collected: 52000, refunded: 2000, net: 50000, invoiced: 61000, outstanding: 11000, invoiceCount: 8, avgTicket: 7625 },
  revenueByDay: [
    { date: '2026-12-18', amount: 1500 },
    { date: '2026-12-19', amount: 2500 },
  ],
  revenueByMonth: [
    { month: '2026-11', amount: 20000 },
    { month: '2026-12', amount: 30000 },
  ],
  paymentsByMethod: [{ method: 'UPI', amount: 30000, count: 5 }],
  jobsByStatus: [{ status: 'DELIVERED', count: 7 }],
  jobs: { created: 12, completed: 9, delivered: 7, cancelled: 1, avgTurnaroundHours: 26.5 },
  topServices: [{ description: 'Periodic service', count: 4, amount: 12000 }],
  topParts: [{ partId: 'p1', partName: 'Oil filter', partCode: 'OF-01', quantity: 6, amount: 1800 }],
  mechanicPerformance: [{ mechanicId: 'm1', name: 'Suresh Reddy', isActive: true, jobsCompleted: 5, labourAmount: 9000, avgRating: 4.5, ratings: 2 }],
  customerGrowth: [
    { month: '2026-11', count: 2 },
    { month: '2026-12', count: 3 },
  ],
  topCustomers: [{ customerId: 'c1', name: 'Asha Rao', invoices: 2, amount: 15000 }],
  vehicleTypes: [{ type: 'SUV', count: 4 }],
  topBrands: [{ brand: 'Hyundai', count: 3 }],
  feedback: { average: 4.25, count: 4 },
  inventoryValue: { atCost: 100000, atRetail: 140000, skus: 42, lowStock: 3 },
  stockFlow: [
    { type: 'PURCHASE', quantity: 40 },
    { type: 'SERVICE_USAGE', quantity: -12 },
    { type: 'RETURN', quantity: 0 },
    { type: 'ADJUSTMENT', quantity: 0 },
  ],
};

const routes: Record<string, unknown> = {
  '/api/notifications': page([
    {
      id: 'n1',
      channel: 'SMS',
      type: 'SERVICE_REMINDER',
      subject: 'Service reminder for TS09EA1234',
      message: 'Your car is due for service',
      recipient: '+91 98480 22338',
      status: 'SENT',
      sentAt: iso('2026-12-18T10:00:00'),
      createdAt: iso('2026-12-18T10:00:00'),
      customerId: 'c1',
      customer: { id: 'c1', name: 'Asha Rao' },
      vehicle: { registrationNumber: 'TS09EA1234' },
    },
  ]),
  '/api/service-reminders': page([
    {
      id: 'r1',
      reminderMessage: 'Periodic service due',
      reminderDate: iso('2026-01-05T00:00:00'),
      reminderMileage: 25000,
      reminderStatus: 'PENDING',
      createdAt: iso('2025-07-01T00:00:00'),
      vehicleId: 'v1',
      vehicle: { registrationNumber: 'TS09EA1234', brand: 'Hyundai', model: 'Creta', customer: { id: 'c1', name: 'Asha Rao', phone: '9848022338' } },
    },
  ]),
  '/api/feedback/summary': { average: 4.5, count: 2, distribution: { 1: 0, 2: 0, 3: 0, 4: 1, 5: 1 } },
  '/api/feedback': page([
    {
      id: 'f1',
      rating: 5,
      comment: 'Quick and friendly service',
      createdAt: iso('2026-12-10T10:00:00'),
      serviceOrderId: 'o1',
      customer: { id: 'c1', name: 'Asha Rao' },
      serviceOrder: { id: 'o1', orderNumber: 'JC-2026-00042', vehicle: { registrationNumber: 'TS09EA1234', brand: 'Hyundai', model: 'Creta' } },
    },
  ]),
  '/api/reports/summary': report,
  '/api/users': page([
    { id: 'admin-1', name: 'Admin', email: 'admin@apex.in', role: 'ADMIN', isActive: true, lastLoginAt: iso('2026-12-19T08:00:00'), createdAt: iso('2026-01-01T00:00:00') },
    { id: 'u2', name: 'Kiran New', email: 'kiran@apex.in', role: 'SERVICE_ADVISOR', isActive: false, lastLoginAt: null, createdAt: iso('2026-12-18T00:00:00') },
    { id: 'u3', name: 'Meena Staff', email: 'meena@apex.in', role: 'SERVICE_ADVISOR', isActive: true, lastLoginAt: iso('2026-12-18T09:00:00'), createdAt: iso('2026-02-01T00:00:00') },
  ]),
  '/api/users/u3/role': { id: 'u3', name: 'Meena Staff', email: 'meena@apex.in', role: 'ACCOUNTANT', isActive: true, createdAt: iso('2026-02-01T00:00:00') },
  '/api/auth/permissions': {
    permissions: ['customers.read', 'customers.write', 'users.manage'],
    roles: { ADMIN: ['customers.read', 'customers.write', 'users.manage'], SERVICE_ADVISOR: ['customers.read', 'customers.write'], MECHANIC: ['customers.read'], ACCOUNTANT: ['customers.read'] },
  },
  '/api/settings': settings,
  '/api/activity/entities': ['ServiceOrder', 'User'],
  '/api/activity': page([
    { id: 'a1', action: 'status', entity: 'ServiceOrder', entityId: 'o1', summary: 'JC-2026-00042 moved to IN_PROGRESS', createdAt: iso('2026-12-19T09:00:00'), user: { id: 'admin-1', name: 'Admin', role: 'ADMIN' } },
  ]),
};

const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
  const url = new URL(String(input), 'http://localhost');
  const method = init?.method ?? 'GET';
  const body = method === 'PUT' && url.pathname === '/api/settings' ? { ...settings, ...JSON.parse(String(init?.body)) } : routes[url.pathname];
  if (body === undefined) return new Response(JSON.stringify({ success: false, message: 'Not mocked' }), { status: 404 });
  const payload = typeof body === 'object' && body !== null && 'meta' in body ? { success: true, ...body } : { success: true, data: body };
  return new Response(JSON.stringify(payload), { status: 200, headers: { 'Content-Type': 'application/json' } });
});

function renderPage(ui: ReactElement) {
  return render(
    <MemoryRouter>
      <ToastProvider>
        <ConfirmProvider>{ui}</ConfirmProvider>
      </ToastProvider>
    </MemoryRouter>,
  );
}

beforeEach(() => {
  fetchMock.mockClear();
  vi.stubGlobal('fetch', fetchMock);
});
afterEach(() => vi.unstubAllGlobals());

describe('FE4 pages render against the API', () => {
  it('NotificationsPage lists messages and opens the detail', async () => {
    renderPage(<NotificationsPage />);
    const cell = await screen.findByText('Asha Rao');
    expect(screen.getByText(/How delivery works/)).toBeInTheDocument();
    fireEvent.click(cell);
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText('Your car is due for service')).toBeInTheDocument();
  });

  it('RemindersPage flags overdue reminders', async () => {
    renderPage(<RemindersPage />);
    expect(await screen.findByText('Periodic service due')).toBeInTheDocument();
    expect(screen.getByText('Overdue')).toBeInTheDocument();
    expect(screen.getByText(/at 25,000 km/)).toBeInTheDocument();
  });

  it('FeedbackPage shows the summary and reviews', async () => {
    renderPage(<FeedbackPage />);
    expect(await screen.findByText(/Quick and friendly service/)).toBeInTheDocument();
    expect(await screen.findByText('4.5')).toBeInTheDocument();
    expect(screen.getByText('Average of 2 reviews')).toBeInTheDocument();
  });

  it('ReportsPage renders every section from /reports/summary', async () => {
    renderPage(<ReportsPage />);
    expect(await screen.findByText('Net revenue')).toBeInTheDocument();
    for (const title of ['Revenue trend', 'Payments by method', 'Job cards', 'Top services', 'Top parts', 'Technician performance', 'Customer growth', 'Top customers', 'Vehicles serviced', 'Customer feedback', 'Inventory']) {
      expect(screen.getByRole('heading', { name: title })).toBeInTheDocument();
    }
    const url = new URL(String(fetchMock.mock.calls.find(([u]) => String(u).includes('/reports/summary'))?.[0]), 'http://localhost');
    expect(url.searchParams.get('from')).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(url.searchParams.get('to')).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });

  it('UsersPage highlights signup requests and protects the own account', async () => {
    renderPage(<UsersPage />);
    expect(await screen.findByText('Access requests (1)')).toBeInTheDocument();
    expect(screen.getByText('You')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Delete Admin' })).not.toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: 'Approve' }).length).toBeGreaterThan(0);
    // Role changes are offered for approved accounts only, never for yourself or a pending request.
    expect(await screen.findByRole('button', { name: 'Change Meena Staff’s role' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Change Admin’s role' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Change Kiran New’s role' })).not.toBeInTheDocument();
  });

  it('UsersPage changes a role only with a reason and shows the access difference', async () => {
    renderPage(<UsersPage />);
    fireEvent.click(await screen.findByRole('button', { name: 'Change Meena Staff’s role' }));
    const dialog = await screen.findByRole('dialog');
    fireEvent.change(within(dialog).getByRole('combobox', { name: /New role/ }), { target: { value: 'ACCOUNTANT' } });
    expect(await within(dialog).findByText('Loses access to')).toBeInTheDocument();

    fireEvent.click(within(dialog).getByRole('button', { name: 'Change role' }));
    expect(await within(dialog).findByText(/Explain why the role is changing/)).toBeInTheDocument();
    expect(fetchMock.mock.calls.some(([u]) => String(u).includes('/users/u3/role'))).toBe(false);

    fireEvent.change(within(dialog).getByRole('textbox', { name: /Reason for the change/ }), {
      target: { value: 'Moved to the accounts team' },
    });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Change role' }));
    await waitFor(() => expect(fetchMock.mock.calls.some(([u]) => String(u).includes('/users/u3/role'))).toBe(true));
    const [, init] = fetchMock.mock.calls.find(([u]) => String(u).includes('/users/u3/role'))!;
    expect(init?.method).toBe('PATCH');
    expect(JSON.parse(String(init?.body))).toEqual({ role: 'ACCOUNTANT', reason: 'Moved to the accounts team' });
  });

  it('RolesPage builds the matrix from /auth/permissions', async () => {
    renderPage(<RolesPage />);
    expect(await screen.findByText('Permission matrix')).toBeInTheDocument();
    expect(screen.getAllByText('Granted').length).toBe(7);
    expect(screen.getAllByText('Not granted').length).toBe(5);
  });

  it('SettingsPage sends only the changed fields', async () => {
    renderPage(<SettingsPage />);
    const name = await screen.findByLabelText(/Workshop name/);
    fireEvent.change(name, { target: { value: 'Apex Motors' } });
    expect(screen.getByText('1 unsaved change')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Save changes/ }));
    await waitFor(() => expect(fetchMock.mock.calls.some(([, init]) => init?.method === 'PUT')).toBe(true));
    const put = fetchMock.mock.calls.find(([, init]) => init?.method === 'PUT');
    expect(JSON.parse(String(put?.[1]?.body))).toEqual({ workshopName: 'Apex Motors' });
    expect(await screen.findByText('All changes saved')).toBeInTheDocument();
  });

  it('ActivityPage links entries to their record', async () => {
    renderPage(<ActivityPage />);
    expect(await screen.findByText('JC-2026-00042 moved to IN_PROGRESS')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Open job card/ })).toHaveAttribute('href', '/jobs/o1');
  });
});
