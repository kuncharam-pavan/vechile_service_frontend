import { afterEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { ConfirmProvider, ToastProvider } from '../../components/ui';
import { money } from '../../lib/format';
import PaymentsPage from './PaymentsPage';
import type { PaymentRow, PaymentSummary, RefundSummary } from './types';

// Render tests against a mocked API (global fetch), signed in through a fake useAuth.

vi.mock('../../auth/AuthContext', () => ({
  useAuth: () => ({
    user: { id: 'u1', name: 'Accounts', email: 'accounts@apex.in', role: 'ACCOUNTANT', isActive: true, createdAt: '2026-01-01', permissions: [] },
    loading: false,
    can: () => true,
    login: async () => undefined,
    logout: async () => undefined,
    refresh: async () => undefined,
  }),
}));

type Reply = { status: number; body: unknown };
type Call = { method: string; path: string; query: URLSearchParams };
type Route = Reply | ((call: Call) => Reply | Promise<Reply>);

const ok = (data: unknown, meta?: { total: number; page: number; limit: number; totalPages: number }): Reply => ({
  status: 200,
  body: meta ? { success: true, data, meta } : { success: true, data },
});

/** Routes fetch calls by "METHOD /path" (query ignored) to canned replies and records every request. */
function mockApi(routes: Record<string, Route>) {
  const calls: Call[] = [];
  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = new URL(String(input), 'http://localhost');
      const call: Call = { method: init?.method ?? 'GET', path: url.pathname.replace(/^\/api/, ''), query: url.searchParams };
      calls.push(call);
      const route = routes[`${call.method} ${call.path}`];
      const reply = typeof route === 'function' ? await route(call) : (route ?? { status: 404, body: { success: false, message: 'Not mocked' } });
      return new Response(JSON.stringify(reply.body), { status: reply.status, headers: { 'Content-Type': 'application/json' } });
    }),
  );
  return calls;
}

const renderAt = (url: string) =>
  render(
    <MemoryRouter initialEntries={[url]}>
      <ToastProvider>
        <ConfirmProvider>
          <PaymentsPage />
        </ConfirmProvider>
      </ToastProvider>
    </MemoryRouter>,
  );

const payment: PaymentRow = {
  id: 'p1',
  paymentNumber: 'PAY-2026-00042',
  amount: 1180,
  refundedAmount: 0,
  refundable: 1180,
  method: 'UPI',
  status: 'COMPLETED',
  transactionId: 'UPI-778899',
  paidAt: '2026-12-10T10:00:00.000Z',
  receivedBy: 'Asha',
  createdAt: '2026-12-10T10:00:00.000Z',
  invoiceId: 'i1',
  invoice: { id: 'i1', invoiceNumber: 'INV-2026-00017', status: 'PAID' },
};

const summary: PaymentSummary = {
  count: 37,
  collected: 125000.5,
  refunded: 2500,
  net: 122500.5,
  byMethod: [
    { method: 'UPI', amount: 100000.5, count: 30 },
    { method: 'CASH', amount: 25000, count: 7 },
  ],
};

const paymentsList = ok([payment], { total: 1, page: 1, limit: 15, totalPages: 1 });
const byMethodCard = () => within(screen.getByText('By method').closest('section') as HTMLElement);

afterEach(() => vi.unstubAllGlobals());

describe('PaymentsPage totals', () => {
  it('asks GET /payments/summary for the filters of the visible list and shows the server totals', async () => {
    const calls = mockApi({ 'GET /payments': paymentsList, 'GET /payments/summary': ok(summary) });
    renderAt('/payments?method=UPI&status=COMPLETED&search=Asha&from=2026-12-01&to=2026-12-18');

    expect(await screen.findByText(money(125000.5))).toBeInTheDocument();
    expect(screen.getByText(money(2500))).toBeInTheDocument();
    expect(screen.getByText(money(122500.5))).toBeInTheDocument();
    expect(screen.getByText('37 payments')).toBeInTheDocument();
    expect(byMethodCard().getByText(money(100000.5))).toBeInTheDocument();
    expect(byMethodCard().getByText('×30')).toBeInTheDocument();
    expect(byMethodCard().getByText(money(25000))).toBeInTheDocument();

    const filters = { method: 'UPI', status: 'COMPLETED', search: 'Asha', from: '2026-12-01', to: '2026-12-18' };
    const summaryCalls = calls.filter((c) => c.path === '/payments/summary');
    expect(summaryCalls).toHaveLength(1);
    expect(Object.fromEntries(summaryCalls[0].query)).toEqual(filters);
    const list = calls.find((c) => c.path === '/payments');
    expect(Object.fromEntries(list?.query ?? [])).toEqual({ ...filters, page: '1', limit: '15' });

    // Totals come from the server only: no paging through the payment list, no refund calls.
    expect(calls.filter((c) => c.path === '/payments')).toHaveLength(1);
    expect(calls.some((c) => c.path.startsWith('/payments/refunds'))).toBe(false);
    expect(screen.queryByText(/latest .* records/)).not.toBeInTheDocument();
  });

  it('refetches the summary when a filter changes', async () => {
    const calls = mockApi({ 'GET /payments': paymentsList, 'GET /payments/summary': ok(summary) });
    renderAt('/payments');
    await screen.findByText(money(125000.5));
    expect(Object.fromEntries(calls.filter((c) => c.path === '/payments/summary')[0].query)).toEqual({});

    fireEvent.change(screen.getByLabelText('Filter by method'), { target: { value: 'CASH' } });
    await waitFor(() => expect(calls.filter((c) => c.path === '/payments/summary')).toHaveLength(2));
    expect(calls.filter((c) => c.path === '/payments/summary')[1].query.get('method')).toBe('CASH');
  });

  it('shows skeletons while the summary loads', async () => {
    mockApi({ 'GET /payments': paymentsList, 'GET /payments/summary': () => new Promise<Reply>(() => undefined) });
    renderAt('/payments');
    expect(await screen.findByText('PAY-2026-00042')).toBeInTheDocument();
    expect(screen.getByText('Updating totals…')).toBeInTheDocument();
    expect(screen.queryByText(money(125000.5))).not.toBeInTheDocument();
    expect(screen.queryByText('No payments in this period')).not.toBeInTheDocument();
  });

  it('shows an error with a retry when the summary fails, and keeps the list', async () => {
    let failing = true;
    const calls = mockApi({
      'GET /payments': paymentsList,
      'GET /payments/summary': () => (failing ? { status: 500, body: { success: false, message: 'Summary unavailable' } } : ok(summary)),
    });
    renderAt('/payments');

    expect(await screen.findByText('Totals could not be calculated: Summary unavailable')).toBeInTheDocument();
    expect(screen.getByText('PAY-2026-00042')).toBeInTheDocument();
    expect(screen.getAllByText('—').length).toBeGreaterThanOrEqual(3);
    expect(screen.queryByText('No payments in this period')).not.toBeInTheDocument();

    failing = false;
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByText(money(125000.5))).toBeInTheDocument();
    expect(calls.filter((c) => c.path === '/payments/summary')).toHaveLength(2);
    expect(screen.queryByText(/Totals could not be calculated/)).not.toBeInTheDocument();
  });

  it('uses GET /payments/refunds/summary with the refund filters on the refunds tab', async () => {
    const refundSummary: RefundSummary = { count: 4, amount: 3200 };
    const calls = mockApi({
      'GET /payments/refunds': ok([], { total: 0, page: 1, limit: 15, totalPages: 0 }),
      'GET /payments/refunds/summary': ok(refundSummary),
    });
    renderAt('/payments?tab=refunds&search=duplicate&from=2026-12-01&method=UPI');

    expect(await screen.findByText(money(3200))).toBeInTheDocument();
    expect(screen.getByText('4 refunds')).toBeInTheDocument();
    const call = calls.find((c) => c.path === '/payments/refunds/summary');
    expect(Object.fromEntries(call?.query ?? [])).toEqual({ search: 'duplicate', from: '2026-12-01' });
    expect(calls.some((c) => c.path === '/payments/summary' || c.path === '/payments')).toBe(false);
  });
});
