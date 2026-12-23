import type { ReactElement } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { ConfirmProvider, ToastProvider } from '../../components/ui';
import VehiclesPage from './VehiclesPage';
import VehicleDetailPage from './VehicleDetailPage';
import { VehicleFormModal } from './components/VehicleFormModal';
import type { VehicleDetail, VehicleRow } from './types';

// Render tests against a mocked API (global fetch), signed in through a fake useAuth.

const auth = vi.hoisted(() => ({ role: 'ADMIN' }));
vi.mock('../../auth/AuthContext', () => ({
  useAuth: () => ({
    user: { id: 'u1', name: 'Test User', email: 'test@apex.in', role: auth.role, isActive: true, createdAt: '2026-01-01', permissions: [] },
    loading: false,
    can: () => true,
    login: async () => undefined,
    logout: async () => undefined,
    refresh: async () => undefined,
  }),
}));

type Reply = { status: number; body: unknown };
type Call = { method: string; path: string; query: URLSearchParams; body: unknown };

const ok = (data: unknown, meta?: { total: number; page: number; limit: number; totalPages: number }): Reply => ({
  status: 200,
  body: meta ? { success: true, data, meta } : { success: true, data },
});

/** Routes fetch calls by "METHOD /path" (query ignored) to canned replies and records every request. */
function mockApi(routes: Record<string, Reply | ((call: Call) => Reply)>) {
  const calls: Call[] = [];
  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = new URL(String(input), 'http://localhost');
      const call: Call = {
        method: init?.method ?? 'GET',
        path: url.pathname.replace(/^\/api/, ''),
        query: url.searchParams,
        body: init?.body ? JSON.parse(String(init.body)) : undefined,
      };
      calls.push(call);
      const route = routes[`${call.method} ${call.path}`];
      const reply = typeof route === 'function' ? route(call) : (route ?? { status: 404, body: { success: false, message: 'Not mocked' } });
      return new Response(JSON.stringify(reply.body), { status: reply.status, headers: { 'Content-Type': 'application/json' } });
    }),
  );
  return calls;
}

function renderAt(url: string, ui: ReactElement, path = '*') {
  return render(
    <MemoryRouter initialEntries={[url]}>
      <ToastProvider>
        <ConfirmProvider>
          <Routes>
            <Route path={path} element={ui} />
          </Routes>
        </ConfirmProvider>
      </ToastProvider>
    </MemoryRouter>,
  );
}

const row = (over: Partial<VehicleRow>): VehicleRow => ({
  id: 'v1',
  registrationNumber: 'TS09EA1234',
  type: 'SUV',
  brand: 'Hyundai',
  model: 'Creta',
  fuelType: 'Diesel',
  customerId: 'c1',
  createdAt: '2026-01-01T00:00:00.000Z',
  customer: { id: 'c1', name: 'Asha Rao', phone: '9848022338' },
  _count: { serviceOrders: 2 },
  ...over,
});

const emptyPage = ok([], { total: 0, page: 1, limit: 100, totalPages: 0 });

beforeEach(() => {
  auth.role = 'ADMIN';
});
afterEach(() => vi.unstubAllGlobals());

describe('VehiclesPage', () => {
  it('sends the fuel filter to the server and shows its rows and pagination as returned', async () => {
    const calls = mockApi({
      'GET /vehicles': ok(
        [
          row({ id: 'v1', registrationNumber: 'TS09EA1234', fuelType: 'diesel' }),
          // Whatever the server returns is shown: the page no longer filters rows itself.
          row({ id: 'v2', registrationNumber: 'KA01MX4321', brand: 'Tata', model: 'Nexon', fuelType: 'Diesel' }),
        ],
        { total: 45, page: 2, limit: 20, totalPages: 3 },
      ),
      'GET /service-reminders': emptyPage,
    });
    renderAt('/vehicles?fuel=Diesel&type=SUV&search=creta&page=2', <VehiclesPage />);

    expect(await screen.findByText('Tata Nexon')).toBeInTheDocument();
    expect(screen.getByText('Hyundai Creta')).toBeInTheDocument();
    expect(screen.getByText('45')).toBeInTheDocument(); // "Showing 21–40 of 45" from the server meta

    const vehicleCalls = calls.filter((c) => c.path === '/vehicles');
    expect(vehicleCalls).toHaveLength(1);
    expect(Object.fromEntries(vehicleCalls[0].query)).toEqual({ fuelType: 'Diesel', type: 'SUV', search: 'creta', page: '2', limit: '20' });
    expect(screen.queryByText(/Showing matches among/)).not.toBeInTheDocument();
  });

  it('refetches with the new fuel type and goes back to the first page when the filter changes', async () => {
    const calls = mockApi({
      'GET /vehicles': (c) => ok([row({ fuelType: c.query.get('fuelType') ?? 'Petrol' })], { total: 1, page: 1, limit: 20, totalPages: 1 }),
      'GET /service-reminders': emptyPage,
    });
    renderAt('/vehicles?page=3', <VehiclesPage />);
    await screen.findByText('Hyundai Creta');
    expect(calls.filter((c) => c.path === '/vehicles')[0].query.has('fuelType')).toBe(false);

    fireEvent.change(screen.getByLabelText('Filter by fuel'), { target: { value: 'Electric' } });
    await waitFor(() => expect(calls.filter((c) => c.path === '/vehicles')).toHaveLength(2));
    const last = calls.filter((c) => c.path === '/vehicles')[1];
    expect(last.query.get('fuelType')).toBe('Electric');
    expect(last.query.get('page')).toBe('1');
    // One page of 20 rows per request: no fetch-everything scan.
    expect(calls.filter((c) => c.path === '/vehicles').every((c) => c.query.get('limit') === '20')).toBe(true);
  });
});

const detail: VehicleDetail = {
  id: 'v1',
  registrationNumber: 'TS09EA1234',
  type: 'SUV',
  brand: 'Hyundai',
  model: 'Creta',
  currentMileage: 18000,
  customerId: 'c1',
  createdAt: '2026-01-01T00:00:00.000Z',
  customer: { id: 'c1', name: 'Asha Rao', phone: '9848022338', email: 'asha@apex.in' },
  reminders: [],
  bookings: [],
  _count: { serviceOrders: 3 },
};

describe('VehicleDetailPage service history', () => {
  const routes = {
    'GET /vehicles/v1': ok(detail),
    'GET /vehicles/v1/history': ok({ vehicle: detail, orders: [], summary: { visits: 0, completed: 0, totalSpent: 0, lastVisit: null } }),
  };

  it('tells technicians the history only lists job cards assigned to them', async () => {
    auth.role = 'MECHANIC';
    mockApi(routes);
    renderAt('/vehicles/v1', <VehicleDetailPage />, '/vehicles/:id');
    expect(await screen.findByText('Job cards assigned to you, newest first.')).toBeInTheDocument();
    expect(await screen.findByText('No job cards assigned to you')).toBeInTheDocument();
    expect(screen.queryByText('Every job card for this vehicle, newest first.')).not.toBeInTheDocument();
  });

  it('keeps the full-history subtitle for other roles', async () => {
    mockApi(routes);
    renderAt('/vehicles/v1', <VehicleDetailPage />, '/vehicles/:id');
    expect(await screen.findByText('Every job card for this vehicle, newest first.')).toBeInTheDocument();
    expect(await screen.findByText('No service history yet')).toBeInTheDocument();
  });
});

describe('VehicleFormModal (edit)', () => {
  it('sends only the changed fields and null for a cleared saved date', async () => {
    const vehicle = {
      ...detail,
      color: 'Polar White',
      insuranceProvider: 'ICICI Lombard',
      registrationDate: '2022-03-04T00:00:00.000Z',
      insuranceExpiry: '2027-03-03T00:00:00.000Z',
    };
    const calls = mockApi({ 'PATCH /vehicles/v1': ok({ ...vehicle, color: 'Red', insuranceExpiry: null }) });
    const onSaved = vi.fn();
    renderAt('/vehicles/v1', <VehicleFormModal open vehicle={vehicle} onClose={() => undefined} onSaved={onSaved} />);

    expect(screen.queryByText(/can be changed but not removed/)).not.toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('Colour'), { target: { value: 'Red' } });
    fireEvent.change(screen.getByLabelText('Insurance valid until'), { target: { value: '' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save changes' }));

    await waitFor(() => expect(onSaved).toHaveBeenCalled());
    expect(calls.find((c) => c.method === 'PATCH')?.body).toEqual({ color: 'Red', insuranceExpiry: null });
  });
});
