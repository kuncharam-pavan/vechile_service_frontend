import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import type { AuthContextValue } from '../../auth/AuthContext';
import { ConfirmProvider, ToastProvider } from '../../components/ui';
import type { Permission, Role } from '../../lib/types';
import CustomerDetailPage from './CustomerDetailPage';
import type { CustomerDetail } from './types';

// The signed-in user; each test sets the role and permissions it needs.
const auth = vi.hoisted(() => ({ role: 'ADMIN' as Role, permissions: new Set<Permission>() }));

vi.mock('../../auth/AuthContext', () => ({
  useAuth: (): AuthContextValue => ({
    user: { id: 'u1', name: 'Kiran', email: 'kiran@apex.in', role: auth.role, isActive: true, createdAt: '2026-01-01', permissions: [...auth.permissions] },
    loading: false,
    login: async () => undefined,
    logout: async () => undefined,
    refresh: async () => undefined,
    can: (...perms: Permission[]) => perms.every((p) => auth.permissions.has(p)),
    signOutReason: null,
    endSession: () => undefined,
  }),
}));

// Role permissions as in backend/src/common/permissions.ts.
const MECHANIC: Permission[] = ['dashboard.view', 'customers.read', 'vehicles.read', 'jobs.read', 'jobs.progress', 'inspections.read', 'inspections.write', 'estimates.read', 'catalog.read', 'inventory.read', 'staff.read'];
const ADVISOR: Permission[] = ['customers.read', 'customers.write', 'vehicles.read', 'vehicles.write', 'bookings.read', 'bookings.write', 'jobs.read', 'jobs.write', 'billing.read', 'billing.write', 'notifications.read', 'notifications.write', 'feedback.read', 'feedback.write'];

function signInAs(role: Role, permissions: Permission[]) {
  auth.role = role;
  auth.permissions = new Set(permissions);
}

const vehicle = {
  id: 'v1',
  registrationNumber: 'TS09EA1234',
  brand: 'Hyundai',
  model: 'Creta',
  type: 'SUV',
  currentMileage: 24000,
  createdAt: '2026-01-10T00:00:00.000Z',
};

const order = {
  id: 'o1',
  orderNumber: 'JC-2026-00042',
  status: 'DELIVERED',
  complaint: 'Periodic service',
  createdAt: '2026-11-02T09:00:00.000Z',
  vehicle: { registrationNumber: 'TS09EA1234', brand: 'Hyundai', model: 'Creta' },
};

const base: Omit<CustomerDetail, 'bookings' | 'feedback' | 'recentOrders' | 'totals'> = {
  id: 'c1',
  name: 'Asha Rao',
  email: 'asha@example.in',
  phone: '9848022338',
  city: 'Hyderabad',
  createdAt: '2026-01-10T00:00:00.000Z',
  vehicles: [vehicle],
  _count: { vehicles: 1, bookings: 3, notifications: 2 },
};

/** What GET /customers/:id returns to staff with billing, bookings and feedback access. */
const fullView: CustomerDetail = {
  ...base,
  totals: { invoiced: 15000, paid: 10000 },
  bookings: [{ id: 'b1', bookingNumber: 'BK-2026-00009', scheduledAt: '2026-12-28T10:00:00.000Z', complaint: 'AC not cooling', status: 'CONFIRMED', vehicle: { id: 'v1', registrationNumber: 'TS09EA1234', brand: 'Hyundai', model: 'Creta' } }],
  feedback: [{ id: 'f1', rating: 5, comment: 'Quick and friendly service', createdAt: '2026-11-03T10:00:00.000Z' }],
  recentOrders: [{ ...order, invoice: { id: 'i1', invoiceNumber: 'INV-2026-00031', status: 'PAID', totalAmount: 15000, amountPaid: 15000 } }],
};

/** What it returns to a technician: no totals, bookings or feedback, only their own job cards. */
const technicianView: CustomerDetail = {
  ...base,
  totals: { invoiced: 0, paid: 0 },
  bookings: [],
  feedback: [],
  recentOrders: [{ ...order, invoice: null }],
};

type Reply = { status: number; body: unknown };
const ok = (data: unknown): Reply => ({ status: 200, body: { success: true, data } });

function mockApi(routes: Record<string, Reply>) {
  const calls: { method: string; path: string; body: unknown }[] = [];
  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = new URL(String(input), 'http://localhost');
      const method = init?.method ?? 'GET';
      const path = url.pathname.replace(/^\/api/, '');
      calls.push({ method, path, body: init?.body ? JSON.parse(String(init.body)) : undefined });
      const reply = routes[`${method} ${path}`] ?? { status: 404, body: { success: false, statusCode: 404, message: 'Not mocked' } };
      return new Response(JSON.stringify(reply.body), { status: reply.status, headers: { 'Content-Type': 'application/json' } });
    }),
  );
  return calls;
}

async function renderCustomer(detail: CustomerDetail, extra: Record<string, Reply> = {}) {
  const calls = mockApi({ 'GET /customers/c1': ok(detail), ...extra });
  render(
    <MemoryRouter initialEntries={['/customers/c1']}>
      <ToastProvider>
        <ConfirmProvider>
          <Routes>
            <Route path="/customers/:id" element={<CustomerDetailPage />} />
          </Routes>
        </ConfirmProvider>
      </ToastProvider>
    </MemoryRouter>,
  );
  await screen.findByRole('heading', { name: 'Recent job cards' });
  return calls;
}

const cardOf = (title: string) => screen.getByRole('heading', { name: title }).closest('section');

beforeEach(() => vi.unstubAllGlobals());
afterEach(() => vi.unstubAllGlobals());

describe('CustomerDetailPage', () => {
  it('shows spend, invoices, bookings and feedback to staff who may see them', async () => {
    signInAs('SERVICE_ADVISOR', ADVISOR);
    await renderCustomer(fullView);

    expect(screen.getByText('Total invoiced')).toBeInTheDocument();
    expect(screen.getByText('Total paid')).toBeInTheDocument();
    expect(screen.getByText('Outstanding')).toBeInTheDocument();
    expect(screen.getByText('₹5,000.00')).toBeInTheDocument();
    expect(screen.getByRole('columnheader', { name: 'Invoice' })).toBeInTheDocument();
    expect(screen.getByText('Paid')).toBeInTheDocument();
    expect(screen.getByText('1 vehicle · 3 bookings')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Bookings' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Feedback' })).toBeInTheDocument();
    expect(screen.getByText(/Quick and friendly service/)).toBeInTheDocument();
    expect(cardOf('Recent job cards')?.className).toContain('xl:col-span-2');
  });

  it('hides money, bookings and feedback from a technician and lets the remaining cards fill the row', async () => {
    signInAs('MECHANIC', MECHANIC);
    await renderCustomer(technicianView);

    for (const label of ['Total invoiced', 'Total paid', 'Outstanding']) {
      expect(screen.queryByText(label)).not.toBeInTheDocument();
    }
    expect(screen.queryByText(/₹/)).not.toBeInTheDocument();
    expect(screen.queryByRole('columnheader', { name: 'Invoice' })).not.toBeInTheDocument();
    expect(screen.queryByText('Not billed')).not.toBeInTheDocument();
    expect(screen.getByRole('columnheader', { name: 'Job card' })).toBeInTheDocument();
    expect(screen.getByText('JC-2026-00042')).toBeInTheDocument();

    expect(screen.getByText('1 vehicle')).toBeInTheDocument();
    expect(screen.queryByText(/bookings/)).not.toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Bookings' })).not.toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Feedback' })).not.toBeInTheDocument();

    // No empty columns: the profile card and the job cards table span the full width.
    const profile = screen.getByRole('heading', { name: 'Asha Rao', level: 2 }).closest('section');
    expect(profile?.className).not.toContain('xl:col-span-1');
    expect(profile?.parentElement?.className).not.toContain('xl:grid-cols-3');
    const jobs = cardOf('Recent job cards');
    expect(jobs?.className).not.toContain('xl:col-span-2');
    expect(jobs?.parentElement?.className).not.toContain('xl:grid-cols-3');
    // Read-only role: no write actions either.
    for (const action of ['Message', 'New booking', 'Edit', 'Delete']) {
      expect(screen.queryByRole('button', { name: action })).not.toBeInTheDocument();
    }
  });

  it('keeps the side column when only one of bookings or feedback is visible', async () => {
    signInAs('SERVICE_ADVISOR', ['customers.read', 'bookings.read', 'jobs.read']);
    await renderCustomer({ ...fullView, feedback: [], totals: { invoiced: 0, paid: 0 } });

    expect(screen.getByRole('heading', { name: 'Bookings' })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Feedback' })).not.toBeInTheDocument();
    expect(screen.getByText('1 vehicle · 3 bookings')).toBeInTheDocument();
    expect(cardOf('Recent job cards')?.className).toContain('xl:col-span-2');
    expect(screen.queryByText('Total invoiced')).not.toBeInTheDocument();
  });

  it('does not claim a message was sent while no gateway is connected', async () => {
    signInAs('SERVICE_ADVISOR', ADVISOR);
    const calls = await renderCustomer(fullView, {
      'POST /notifications': ok({
        id: 'n9',
        channel: 'SMS',
        type: 'CUSTOM',
        message: 'Your car is ready',
        recipient: '9848022338',
        status: 'QUEUED',
        error: 'Not sent: no SMS or e-mail gateway is configured',
        createdAt: '2026-12-21T10:00:00.000Z',
        customerId: 'c1',
      }),
    });

    fireEvent.click(screen.getByRole('button', { name: 'Message' }));
    const dialog = await screen.findByRole('dialog', { name: 'Send a message' });
    fireEvent.change(within(dialog).getByLabelText(/^Message/), { target: { value: 'Your car is ready' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Send' }));

    expect(await screen.findByText(/Message saved but not delivered \(SMS to 9848022338\)/)).toBeInTheDocument();
    expect(screen.queryByText('Message sent')).not.toBeInTheDocument();
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(calls.find((c) => c.method === 'POST' && c.path === '/notifications')?.body).toEqual({
      customerId: 'c1',
      channel: 'SMS',
      message: 'Your car is ready',
    });
  });
});
