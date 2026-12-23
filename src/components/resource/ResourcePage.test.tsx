import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter, useLocation } from 'react-router-dom';
import { ConfirmProvider, ToastProvider } from '../ui';
import type { Permission } from '../../lib/types';
import { ResourcePage, type ResourceConfig } from './ResourcePage';

// Which permissions the signed-in user has in each test.
const granted = vi.hoisted(() => ({ permissions: new Set<string>() }));

vi.mock('../../auth/AuthContext', () => ({
  useAuth: () => ({
    user: { id: 'u-1', name: 'Advisor', email: 'advisor@apex.in', role: 'SERVICE_ADVISOR', isActive: true, createdAt: '2026-01-01', permissions: [] },
    loading: false,
    can: (p: Permission) => granted.permissions.has(p),
    login: async () => undefined,
    logout: async () => undefined,
    refresh: async () => undefined,
  }),
}));

interface Row {
  id: string;
  name: string;
}

const config: ResourceConfig<Row> = {
  title: 'Customers',
  endpoint: '/customers',
  readPerm: 'customers.read',
  writePerm: 'customers.write',
  columns: [{ key: 'name', header: 'Name' }],
  fields: [{ name: 'name', label: 'Full name', type: 'text', required: true }],
  createLabel: 'Add customer',
};

function LocationProbe() {
  const location = useLocation();
  return <output data-testid="location">{`${location.pathname}${location.search}`}</output>;
}

function renderAt(url: string) {
  return render(
    <MemoryRouter initialEntries={[url]}>
      <ToastProvider>
        <ConfirmProvider>
          <ResourcePage config={config} />
          <LocationProbe />
        </ConfirmProvider>
      </ToastProvider>
    </MemoryRouter>,
  );
}

beforeEach(() => {
  vi.stubGlobal(
    'fetch',
    vi.fn(async () =>
      new Response(JSON.stringify({ success: true, data: [], meta: { total: 0, page: 1, limit: 10, totalPages: 0 } }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      }),
    ),
  );
});
afterEach(() => {
  vi.unstubAllGlobals();
  granted.permissions.clear();
});

describe('ResourcePage ?new=1 links', () => {
  it('opens the create form once and removes the parameter from the address', async () => {
    granted.permissions = new Set(['customers.read', 'customers.write']);
    renderAt('/customers?new=1&search=ravi');

    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText('Add customer')).toBeInTheDocument();
    expect(within(dialog).getByLabelText(/Full name/)).toBeInTheDocument();
    await waitFor(() => expect(screen.getByTestId('location').textContent).toBe('/customers?search=ravi'));
  });

  it('does not open the form for users who cannot create records, but still cleans the address', async () => {
    granted.permissions = new Set(['customers.read']);
    renderAt('/customers?new=1');

    await waitFor(() => expect(screen.getByTestId('location').textContent).toBe('/customers'));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Add customer/ })).not.toBeInTheDocument();
  });

  it('leaves the form closed without the parameter', async () => {
    granted.permissions = new Set(['customers.read', 'customers.write']);
    renderAt('/customers');

    expect(await screen.findByRole('button', { name: /Add customer/ })).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(screen.getByTestId('location').textContent).toBe('/customers');
  });
});
