import type { ReactElement } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { ConfirmProvider, ToastProvider } from '../../components/ui';
import PurchasesPage from './PurchasesPage';
import PurchaseDetailPage from './PurchaseDetailPage';
import type { PurchaseOrder } from './types';

// Render tests against a mocked API (global fetch), signed in through a fake useAuth.

const auth = vi.hoisted(() => ({ permissions: ['purchases.read', 'purchases.write', 'inventory.read'] }));
vi.mock('../../auth/AuthContext', () => ({
  useAuth: () => ({
    user: { id: 'u1', name: 'Stores', email: 'stores@apex.in', role: 'SERVICE_ADVISOR', isActive: true, createdAt: '2026-01-01', permissions: auth.permissions },
    loading: false,
    can: (...perms: string[]) => perms.every((p) => auth.permissions.includes(p)),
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
const list = (data: unknown[]) => ok(data, { total: data.length, page: 1, limit: 15, totalPages: data.length ? 1 : 0 });

/** Routes fetch calls by "METHOD /path" (query ignored) to canned replies and records every request. */
function mockApi(routes: Record<string, Reply>) {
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
      const reply = routes[`${call.method} ${call.path}`] ?? { status: 404, body: { success: false, message: 'Not mocked' } };
      return new Response(JSON.stringify(reply.body), { status: reply.status, headers: { 'Content-Type': 'application/json' } });
    }),
  );
  return calls;
}

function LocationProbe() {
  const location = useLocation();
  return <output data-testid="location">{location.pathname + location.search}</output>;
}

function renderAt(url: string, ui: ReactElement, path = '*') {
  return render(
    <MemoryRouter initialEntries={[url]}>
      <ToastProvider>
        <ConfirmProvider>
          <Routes>
            <Route path={path} element={ui} />
          </Routes>
          <LocationProbe />
        </ConfirmProvider>
      </ToastProvider>
    </MemoryRouter>,
  );
}

const supplier = { id: 's1', name: 'Bosch Parts Depot', isActive: true };
const draft: PurchaseOrder = {
  id: 'po1',
  poNumber: 'PO-2026-00007',
  status: 'DRAFT',
  orderDate: '2026-12-01T10:00:00.000Z',
  // Local midnight, so the form shows 2026-12-24 in any time zone.
  expectedAt: new Date(2026, 11, 24).toISOString(),
  totalAmount: 301,
  notes: 'Deliver to bay 2',
  createdAt: '2026-12-01T10:00:00.000Z',
  supplierId: 's1',
  supplier,
  items: [
    { id: 'i1', partId: 'p1', quantity: 2, unitCost: 150.5, amount: 301, part: { partName: 'Oil filter', partCode: 'OF-01', availableStock: 4 } },
  ],
};

const listRoutes = {
  'GET /purchases': list([draft]),
  'GET /suppliers': list([supplier]),
  'GET /parts': list([]),
};

const newOrderDialog = () => screen.queryByRole('dialog', { name: 'New purchase order' });

beforeEach(() => {
  auth.permissions = ['purchases.read', 'purchases.write', 'inventory.read'];
});
afterEach(() => vi.unstubAllGlobals());

describe('PurchasesPage ?new=1', () => {
  it('opens the new purchase order form once and removes only the new param', async () => {
    mockApi(listRoutes);
    renderAt('/purchases?new=1&ref=dashboard', <PurchasesPage />);
    expect(await screen.findByRole('dialog', { name: 'New purchase order' })).toBeInTheDocument();
    await waitFor(() => expect(screen.getByTestId('location')).toHaveTextContent(/^\/purchases\?ref=dashboard$/));

    fireEvent.click(screen.getByRole('button', { name: 'Close dialog' }));
    await waitFor(() => expect(newOrderDialog()).not.toBeInTheDocument());
    expect(await screen.findByText('PO-2026-00007')).toBeInTheDocument();
    expect(newOrderDialog()).not.toBeInTheDocument();
  });

  it('does not open the form without permission to create, but still removes the param', async () => {
    auth.permissions = ['purchases.read'];
    mockApi(listRoutes);
    renderAt('/purchases?new=1', <PurchasesPage />);
    expect(await screen.findByText('PO-2026-00007')).toBeInTheDocument();
    await waitFor(() => expect(screen.getByTestId('location')).toHaveTextContent(/^\/purchases$/));
    expect(newOrderDialog()).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'New purchase order' })).not.toBeInTheDocument();
  });

  it('does not open the form without the param', async () => {
    mockApi(listRoutes);
    renderAt('/purchases?ref=nav', <PurchasesPage />);
    expect(await screen.findByText('PO-2026-00007')).toBeInTheDocument();
    expect(newOrderDialog()).not.toBeInTheDocument();
    expect(screen.getByTestId('location')).toHaveTextContent(/^\/purchases\?ref=nav$/);
    expect(screen.getByRole('button', { name: 'New purchase order' })).toBeInTheDocument();
  });
});

describe('PurchaseDetailPage draft edit', () => {
  it('sends only the cleared expected date, as null', async () => {
    const calls = mockApi({
      'GET /purchases/po1': ok(draft),
      'GET /settings': ok({ workshopName: 'Apex Auto Care' }),
      'GET /suppliers': list([supplier]),
      'GET /parts': list([]),
      'PATCH /purchases/po1': ok({ ...draft, expectedAt: null }),
    });
    renderAt('/purchases/po1', <PurchaseDetailPage />, '/purchases/:id');

    fireEvent.click(await screen.findByRole('button', { name: 'Edit draft' }));
    const expected = await screen.findByLabelText('Expected delivery');
    expect(expected).toHaveValue('2026-12-24');
    fireEvent.change(expected, { target: { value: '' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save draft' }));

    await waitFor(() => expect(calls.some((c) => c.method === 'PATCH')).toBe(true));
    expect(calls.find((c) => c.method === 'PATCH')?.body).toEqual({ expectedAt: null });
  });
});
