import type { ReactElement } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter, useLocation } from 'react-router-dom';
import type { AuthContextValue } from '../../auth/AuthContext';
import { ConfirmProvider, ToastProvider } from '../../components/ui';
import type { Permission, Role } from '../../lib/types';
import JobsPage from './JobsPage';
import { WorkPanel } from './components/WorkPanel';
import type { JobCard, JobRow, LabourRateRef } from './types';
import { LABOUR_RATE_CARD_REQUIRED, OPEN_STATUSES } from './utils';

// The signed-in user; each test sets the role and permissions it needs.
const auth = vi.hoisted(() => ({
  role: 'SERVICE_ADVISOR' as Role,
  mechanic: null as { id: string; name: string } | null,
  permissions: new Set<Permission>(),
}));

vi.mock('../../auth/AuthContext', () => ({
  useAuth: (): AuthContextValue => ({
    user: {
      id: 'u1',
      name: 'Kiran',
      email: 'kiran@apex.in',
      role: auth.role,
      isActive: true,
      createdAt: '2026-01-01',
      mechanic: auth.mechanic,
      permissions: [...auth.permissions],
    },
    loading: false,
    login: async () => undefined,
    logout: async () => undefined,
    refresh: async () => undefined,
    can: (...perms: Permission[]) => perms.every((p) => auth.permissions.has(p)),
    signOutReason: null,
    endSession: () => undefined,
  }),
}));

function signInAs(role: Role, permissions: Permission[], mechanic: { id: string; name: string } | null = null) {
  auth.role = role;
  auth.mechanic = mechanic;
  auth.permissions = new Set(permissions);
}

type Reply = { status: number; body: unknown };
const ok = (data: unknown): Reply => ({ status: 200, body: { success: true, data } });
const okPage = (data: unknown[], meta = { total: data.length, page: 1, limit: 15, totalPages: 1 }): Reply => ({
  status: 200,
  body: { success: true, data, meta },
});

interface Call {
  method: string;
  path: string;
  query: URLSearchParams;
  body: unknown;
}

/** Routes fetch calls by "METHOD /path" (without /api and the query) and records them. */
function mockApi(routes: Record<string, Reply>) {
  const calls: Call[] = [];
  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = new URL(String(input), 'http://localhost');
      const method = init?.method ?? 'GET';
      const path = url.pathname.replace(/^\/api/, '');
      calls.push({ method, path, query: url.searchParams, body: init?.body ? JSON.parse(String(init.body)) : undefined });
      const reply = routes[`${method} ${path}`] ?? { status: 404, body: { success: false, statusCode: 404, message: 'Not mocked' } };
      return new Response(JSON.stringify(reply.body), { status: reply.status, headers: { 'Content-Type': 'application/json' } });
    }),
  );
  return calls;
}

function LocationProbe() {
  const location = useLocation();
  return <output data-testid="location">{location.pathname + location.search}</output>;
}

function renderAt(url: string, ui: ReactElement) {
  return render(
    <MemoryRouter initialEntries={[url]}>
      <ToastProvider>
        <ConfirmProvider>
          {ui}
          <LocationProbe />
        </ConfirmProvider>
      </ToastProvider>
    </MemoryRouter>,
  );
}

beforeEach(() => vi.unstubAllGlobals());
afterEach(() => vi.unstubAllGlobals());

/* ───────────────────────── job card list */

const jobRow = (over: Partial<JobRow>): JobRow => ({
  id: 'j1',
  orderNumber: 'JC-2026-00001',
  complaint: 'Brake noise',
  status: 'IN_PROGRESS',
  priority: 'URGENT',
  createdAt: '2026-12-20T08:00:00.000Z',
  vehicleId: 'v1',
  vehicle: { id: 'v1', registrationNumber: 'TS09EA1234', brand: 'Hyundai', model: 'Creta', customer: { id: 'c1', name: 'Asha Rao' } },
  mechanic: { id: 'm1', name: 'Suresh Reddy' },
  ...over,
});

const listCalls = (calls: Call[]) => calls.filter((c) => c.method === 'GET' && c.path === '/service-orders');

describe('JobsPage', () => {
  // A server answer that would not survive client-side filtering: page 1 of 2, and one row that is not URGENT.
  const listReply = okPage(
    [jobRow({}), jobRow({ id: 'j2', orderNumber: 'JC-2026-00002', priority: 'NORMAL', vehicle: undefined })],
    { total: 23, page: 1, limit: 15, totalPages: 2 },
  );
  const routes = (): Record<string, Reply> => ({
    'GET /service-orders': listReply,
    'GET /service-orders/board': ok({ IN_PROGRESS: 2 }),
    'GET /vehicles': okPage([]),
    'GET /mechanics': okPage([]),
  });

  it('asks the API for the priority with the tab statuses and shows its rows and paging as they are', async () => {
    signInAs('SERVICE_ADVISOR', ['jobs.read']);
    const calls = mockApi(routes());
    renderAt('/jobs?priority=URGENT', <JobsPage />);

    expect(await screen.findByText('JC-2026-00002')).toBeInTheDocument();
    expect(screen.getByText('JC-2026-00001')).toBeInTheDocument();

    const requests = listCalls(calls);
    expect(requests).toHaveLength(1);
    const query = requests[0].query;
    expect(query.get('priority')).toBe('URGENT');
    expect(query.get('status')).toBe(OPEN_STATUSES.join(','));
    expect(query.get('page')).toBe('1');
    expect(query.get('limit')).toBe('15');

    // Paging comes from the server's meta, not from the two rows on screen.
    expect(screen.getByText((_, el) => el?.tagName === 'P' && el.textContent === 'Showing 1–15 of 23')).toBeInTheDocument();
    expect(within(screen.getByRole('navigation', { name: 'Pagination' })).getByRole('button', { name: '2' })).toBeInTheDocument();
    expect(screen.getByLabelText('Filter by priority')).toHaveValue('URGENT');
  });

  it('sends the tab statuses of another tab and refetches when the priority changes', async () => {
    signInAs('SERVICE_ADVISOR', ['jobs.read']);
    const calls = mockApi(routes());
    renderAt('/jobs?tab=workshop&priority=urgent', <JobsPage />);
    await screen.findByText('JC-2026-00001');
    expect(listCalls(calls)[0].query.get('status')).toBe('APPROVED,IN_PROGRESS,ON_HOLD,QUALITY_CHECK');
    expect(listCalls(calls)[0].query.get('priority')).toBe('URGENT');

    fireEvent.change(screen.getByLabelText('Filter by priority'), { target: { value: 'HIGH' } });
    await waitFor(() => expect(listCalls(calls).at(-1)?.query.get('priority')).toBe('HIGH'));
    expect(screen.getByTestId('location').textContent).toBe('/jobs?tab=workshop&priority=HIGH');
  });

  it('never sends an unknown priority to the API', async () => {
    signInAs('SERVICE_ADVISOR', ['jobs.read']);
    const calls = mockApi(routes());
    renderAt('/jobs?priority=bogus', <JobsPage />);
    await screen.findByText('JC-2026-00001');
    expect(listCalls(calls)[0].query.has('priority')).toBe(false);
  });

  describe('?new=1 walk-in links', () => {
    it('opens the walk-in check-in once and removes the parameter, keeping the others', async () => {
      signInAs('SERVICE_ADVISOR', ['jobs.read', 'jobs.write']);
      mockApi(routes());
      renderAt('/jobs?new=1&tab=workshop', <JobsPage />);

      expect(await screen.findByRole('dialog', { name: 'Walk-in check-in' })).toBeInTheDocument();
      await waitFor(() => expect(screen.getByTestId('location').textContent).toBe('/jobs?tab=workshop'));

      fireEvent.click(screen.getByRole('button', { name: 'Close dialog' }));
      await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
      // Once closed it stays closed: the link does not reopen it.
      await screen.findByText('JC-2026-00001');
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });

    it('does not open it for users who cannot check vehicles in, but still cleans the address', async () => {
      signInAs('MECHANIC', ['jobs.read', 'jobs.progress'], { id: 'm1', name: 'Suresh Reddy' });
      mockApi(routes());
      renderAt('/jobs?new=1', <JobsPage />);

      await waitFor(() => expect(screen.getByTestId('location').textContent).toBe('/jobs'));
      await screen.findByText('JC-2026-00001');
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
      expect(screen.queryByRole('button', { name: /Walk-in check-in/ })).not.toBeInTheDocument();
    });

    it('leaves the walk-in check-in closed without the parameter', async () => {
      signInAs('SERVICE_ADVISOR', ['jobs.read', 'jobs.write']);
      mockApi(routes());
      renderAt('/jobs?tab=workshop', <JobsPage />);

      await screen.findByText('JC-2026-00001');
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
      expect(screen.getByTestId('location').textContent).toBe('/jobs?tab=workshop');
      expect(screen.getByRole('button', { name: /Walk-in check-in/ })).toBeInTheDocument();
    });
  });
});

/* ───────────────────────── labour on the job card */

const job: JobCard = {
  id: 'j1',
  orderNumber: 'JC-2026-00001',
  complaint: 'Brake noise',
  status: 'IN_PROGRESS',
  priority: 'NORMAL',
  createdAt: '2026-12-20T08:00:00.000Z',
  vehicleId: 'v1',
  mechanicId: 'm1',
  mechanic: { id: 'm1', name: 'Suresh Reddy' },
  labourLines: [],
  partUsages: [],
};

const brakeRate: LabourRateRef = { id: 'lr1', code: 'BRK-01', name: 'Brake pad replacement', rateType: 'FLAT', amount: 850, isActive: true };

const labourCalls = (calls: Call[]) => calls.filter((c) => c.method === 'POST' && c.path === '/service-orders/j1/labour');

function openLabourForm() {
  fireEvent.click(screen.getByRole('button', { name: 'Add labour' }));
  return screen.getByLabelText('Rate (₹)');
}

describe('WorkPanel labour form', () => {
  it('for a technician: the rate is read-only and a rate-card pick is required before anything is sent', async () => {
    signInAs('MECHANIC', ['jobs.read', 'jobs.progress', 'catalog.read', 'staff.read'], { id: 'm1', name: 'Suresh Reddy' });
    const calls = mockApi({ 'GET /labour-rates': okPage([brakeRate]), 'POST /service-orders/j1/labour': ok(job) });
    renderAt('/jobs/j1', <WorkPanel job={job} editable onChanged={() => undefined} />);

    const rate = openLabourForm();
    expect(rate).toHaveAttribute('readonly');
    expect(screen.getByText('Prices come from the rate card.')).toBeInTheDocument();
    // Technicians always log their own time: no technician picker.
    expect(screen.queryByLabelText('Technician')).not.toBeInTheDocument();

    fireEvent.change(screen.getByLabelText(/^Description/), { target: { value: 'Brake pads' } });
    fireEvent.click(screen.getByRole('button', { name: 'Add labour' }));
    expect(await screen.findByText(LABOUR_RATE_CARD_REQUIRED)).toBeInTheDocument();
    expect(labourCalls(calls)).toHaveLength(0);

    // Picking the rate card fills the price and sends only the card, never a rate.
    fireEvent.focus(screen.getByPlaceholderText('Pick from the rate card'));
    fireEvent.mouseDown(await screen.findByRole('option', { name: /Brake pad replacement/ }));
    expect(rate).toHaveValue(850);
    fireEvent.click(screen.getByRole('button', { name: 'Add labour' }));
    await waitFor(() => expect(labourCalls(calls)).toHaveLength(1));
    expect(labourCalls(calls)[0].body).toEqual({ description: 'Brake pad replacement', hours: 1, labourRateId: 'lr1' });
  });

  it('for a service advisor: the rate can be set and is sent with the line', async () => {
    signInAs('SERVICE_ADVISOR', ['jobs.read', 'jobs.write', 'jobs.progress', 'catalog.read', 'staff.read']);
    const calls = mockApi({
      'GET /mechanics': okPage([{ id: 'm2', name: 'Imran Khan', isActive: true }]),
      'POST /service-orders/j1/labour': ok(job),
    });
    renderAt('/jobs/j1', <WorkPanel job={job} editable onChanged={() => undefined} />);

    const rate = openLabourForm();
    expect(rate).not.toHaveAttribute('readonly');
    fireEvent.change(screen.getByLabelText(/^Description/), { target: { value: '  Diagnose AC leak ' } });
    fireEvent.change(screen.getByLabelText('Hours / qty'), { target: { value: '1.256' } });
    fireEvent.change(rate, { target: { value: '640' } });
    fireEvent.change(await screen.findByLabelText('Technician'), { target: { value: 'm2' } });
    fireEvent.click(screen.getByRole('button', { name: 'Add labour' }));

    await waitFor(() => expect(labourCalls(calls)).toHaveLength(1));
    expect(labourCalls(calls)[0].body).toEqual({ description: 'Diagnose AC leak', hours: 1.26, rate: 640, mechanicId: 'm2' });
  });
});
