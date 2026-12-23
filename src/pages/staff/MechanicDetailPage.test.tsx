import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import type { AuthContextValue } from '../../auth/AuthContext';
import { ConfirmProvider, ToastProvider } from '../../components/ui';
import type { Permission, Role } from '../../lib/types';
import MechanicDetailPage from './MechanicDetailPage';
import type { MechanicDetail } from './types';

// The signed-in user; each test sets the role, permissions and linked technician profile.
const auth = vi.hoisted(() => ({
  role: 'ADMIN' as Role,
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

const TECHNICIAN: Permission[] = ['jobs.read', 'jobs.progress', 'staff.read'];

function signInAs(role: Role, permissions: Permission[], mechanic: { id: string; name: string } | null = null) {
  auth.role = role;
  auth.permissions = new Set(permissions);
  auth.mechanic = mechanic;
}

const detail = (labourBilled: number): MechanicDetail => ({
  id: 'm1',
  name: 'Suresh Reddy',
  phone: '9000000001',
  specialization: 'Brakes',
  hourlyRate: 600,
  isAvailable: true,
  isActive: true,
  createdAt: '2026-01-10T00:00:00.000Z',
  serviceOrders: [],
  stats: { completedJobs: 12, labourBilled, hoursLogged: 30 },
});

function renderMechanic(body: MechanicDetail) {
  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: RequestInfo | URL) => {
      const path = new URL(String(input), 'http://localhost').pathname;
      const found = path === '/api/mechanics/m1';
      return new Response(JSON.stringify(found ? { success: true, data: body } : { success: false, message: 'Not mocked' }), {
        status: found ? 200 : 404,
        headers: { 'Content-Type': 'application/json' },
      });
    }),
  );
  return render(
    <MemoryRouter initialEntries={['/mechanics/m1']}>
      <ToastProvider>
        <ConfirmProvider>
          <Routes>
            <Route path="/mechanics/:id" element={<MechanicDetailPage />} />
          </Routes>
        </ConfirmProvider>
      </ToastProvider>
    </MemoryRouter>,
  );
}

beforeEach(() => vi.unstubAllGlobals());
afterEach(() => vi.unstubAllGlobals());

describe('MechanicDetailPage labour billed', () => {
  it('is shown to staff with billing access', async () => {
    signInAs('ACCOUNTANT', ['staff.read', 'jobs.read', 'billing.read']);
    renderMechanic(detail(18000));
    expect(await screen.findByText('Labour billed')).toBeInTheDocument();
    expect(screen.getByText('₹18,000.00')).toBeInTheDocument();
  });

  it('is shown to a technician on their own profile', async () => {
    signInAs('MECHANIC', TECHNICIAN, { id: 'm1', name: 'Suresh Reddy' });
    renderMechanic(detail(18000));
    expect(await screen.findByText('Labour billed')).toBeInTheDocument();
    expect(screen.getByText('₹18,000.00')).toBeInTheDocument();
  });

  it("is hidden from another technician (the API reports it as 0) and the other stats fill the row", async () => {
    signInAs('MECHANIC', TECHNICIAN, { id: 'm2', name: 'Imran Khan' });
    renderMechanic(detail(0));
    expect(await screen.findByText('Hours logged')).toBeInTheDocument();
    expect(screen.getByText('Jobs completed')).toBeInTheDocument();
    expect(screen.queryByText('Labour billed')).not.toBeInTheDocument();
    expect(screen.queryByText('₹0.00')).not.toBeInTheDocument();
    const statsGrid = screen.getByText('Hours logged').closest('.grid');
    expect(statsGrid?.className).toContain('lg:grid-cols-3');
  });

  it('is hidden from a non-technician without billing access', async () => {
    signInAs('SERVICE_ADVISOR', ['staff.read', 'jobs.read']);
    renderMechanic(detail(0));
    expect(await screen.findByText('Hours logged')).toBeInTheDocument();
    expect(screen.queryByText('Labour billed')).not.toBeInTheDocument();
  });
});
