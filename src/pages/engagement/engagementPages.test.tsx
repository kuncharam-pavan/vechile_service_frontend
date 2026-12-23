import type { ReactElement } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import type { AuthContextValue } from '../../auth/AuthContext';
import { ConfirmProvider, ToastProvider } from '../../components/ui';
import NotificationsPage from './NotificationsPage';
import RemindersPage from './RemindersPage';
import type { NotificationRow, ReminderRow } from './types';

// Signed in as an administrator (every permission).
vi.mock('../../auth/AuthContext', () => ({
  useAuth: (): AuthContextValue => ({
    user: { id: 'admin-1', name: 'Admin', email: 'admin@apex.in', role: 'ADMIN', isActive: true, createdAt: '2026-01-01', permissions: [] },
    loading: false,
    login: async () => undefined,
    logout: async () => undefined,
    refresh: async () => undefined,
    can: () => true,
    signOutReason: null,
    endSession: () => undefined,
  }),
}));

type Reply = { status: number; body: unknown };
const ok = (data: unknown): Reply => ({ status: 200, body: { success: true, data } });
const okPage = (data: unknown[]): Reply => ({
  status: 200,
  body: { success: true, data, meta: { total: data.length, page: 1, limit: 15, totalPages: 1 } },
});

/** Routes fetch calls by "METHOD /path" (without /api and the query) and records them. */
function mockApi(routes: Record<string, Reply>) {
  const calls: { method: string; path: string }[] = [];
  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = new URL(String(input), 'http://localhost');
      const method = init?.method ?? 'GET';
      const path = url.pathname.replace(/^\/api/, '');
      calls.push({ method, path });
      const reply = routes[`${method} ${path}`] ?? { status: 404, body: { success: false, statusCode: 404, message: 'Not mocked' } };
      return new Response(JSON.stringify(reply.body), { status: reply.status, headers: { 'Content-Type': 'application/json' } });
    }),
  );
  return calls;
}

function renderPage(ui: ReactElement) {
  return render(
    <MemoryRouter>
      <ToastProvider>
        <ConfirmProvider>{ui}</ConfirmProvider>
      </ToastProvider>
    </MemoryRouter>,
  );
}

beforeEach(() => vi.unstubAllGlobals());
afterEach(() => vi.unstubAllGlobals());

const NO_GATEWAY = 'Not sent: no SMS or e-mail gateway is configured';

const sent: NotificationRow = {
  id: 'n1',
  channel: 'SMS',
  type: 'READY_FOR_DELIVERY',
  subject: 'Your car is ready',
  message: 'TS09EA1234 is ready for pickup',
  recipient: '+91 98480 22338',
  status: 'SENT',
  error: null,
  sentAt: '2026-12-18T10:00:00.000Z',
  createdAt: '2026-12-18T10:00:00.000Z',
  customerId: 'c1',
  customer: { id: 'c1', name: 'Asha Rao' },
};

const queued: NotificationRow = {
  id: 'n2',
  channel: 'EMAIL',
  type: 'ESTIMATE_READY',
  subject: 'Your estimate is ready',
  message: 'Estimate EST-2026-00007 is ready for your approval',
  recipient: 'ravi@example.in',
  status: 'QUEUED',
  error: NO_GATEWAY,
  sentAt: null,
  createdAt: '2026-12-19T09:00:00.000Z',
  customerId: 'c2',
  customer: { id: 'c2', name: 'Ravi Kumar' },
};

/** The table row that shows `text`. */
const rowOf = (text: string) => {
  const row = screen.getByText(text).closest('tr');
  if (!row) throw new Error(`No table row for ${text}`);
  return row;
};

describe('NotificationsPage', () => {
  it('shows an undelivered message as Queued, in its own colour, with the reason in the detail view', async () => {
    mockApi({ 'GET /notifications': okPage([sent, queued]) });
    renderPage(<NotificationsPage />);
    await screen.findByText('Ravi Kumar');

    expect(screen.getByText(/messages are\s+recorded here as/)).toHaveTextContent('Queued and the customer is not contacted');

    const queuedBadge = within(rowOf('Ravi Kumar')).getByText('Queued');
    const sentBadge = within(rowOf('Asha Rao')).getByText('Sent');
    expect(queuedBadge.className).toContain('bg-amber-50');
    expect(sentBadge.className).toContain('bg-emerald-50');
    expect(queuedBadge.className).not.toBe(sentBadge.className);
    expect(within(rowOf('Ravi Kumar')).getByLabelText(NO_GATEWAY)).toBeInTheDocument();

    fireEvent.click(screen.getByText('Ravi Kumar'));
    const dialog = await screen.findByRole('dialog', { name: 'Your estimate is ready' });
    expect(within(dialog).getByText('Not delivered yet.')).toBeInTheDocument();
    expect(within(dialog).getByRole('status')).toHaveTextContent(`${NO_GATEWAY}. The customer has not received this message.`);
    expect(within(dialog).getByText('Queued').className).toContain('bg-amber-50');
    expect(within(dialog).getByText('Not sent')).toBeInTheDocument();
  });

  it('keeps the status tab labels', async () => {
    mockApi({ 'GET /notifications': okPage([]) });
    renderPage(<NotificationsPage />);
    expect(await screen.findByText('No messages yet')).toBeInTheDocument();
    expect(screen.getAllByRole('tab').map((t) => t.textContent)).toEqual(['All', 'Queued', 'Sent', 'Failed']);
  });

  it('does not report a resent message as sent while no gateway is connected', async () => {
    const calls = mockApi({
      'GET /notifications': okPage([queued]),
      'POST /notifications/n2/resend': ok(queued),
    });
    renderPage(<NotificationsPage />);
    fireEvent.click(await screen.findByRole('button', { name: 'Resend message to Ravi Kumar' }));

    expect(await screen.findByText(/Message saved but not delivered \(E-mail to ravi@example\.in\)/)).toBeInTheDocument();
    expect(screen.queryByText(/^Message sent/)).not.toBeInTheDocument();
    expect(calls.filter((c) => c.method === 'POST' && c.path === '/notifications/n2/resend')).toHaveLength(1);
  });
});

describe('RemindersPage', () => {
  const reminder: ReminderRow = {
    id: 'r1',
    reminderMessage: 'Periodic service due',
    reminderDate: '2027-01-05T00:00:00.000Z',
    reminderMileage: 25000,
    reminderStatus: 'PENDING',
    notificationSentAt: null,
    createdAt: '2026-07-01T00:00:00.000Z',
    vehicleId: 'v1',
    vehicle: { registrationNumber: 'TS09EA1234', brand: 'Hyundai', model: 'Creta', customer: { id: 'c1', name: 'Asha Rao', phone: '9848022338' } },
  };
  const UNAVAILABLE =
    'No SMS or e-mail gateway is configured, so reminders cannot be sent from the app yet. Contact the customer directly.';

  it("shows the server's 503 message as an error and never claims the reminder was sent", async () => {
    const calls = mockApi({
      'GET /service-reminders': okPage([reminder]),
      'POST /service-reminders/r1/send': { status: 503, body: { success: false, statusCode: 503, message: UNAVAILABLE } },
    });
    renderPage(<RemindersPage />);
    fireEvent.click(await screen.findByRole('button', { name: 'Send' }));
    const confirm = await screen.findByRole('dialog', { name: 'Send this reminder now?' });
    fireEvent.click(within(confirm).getByRole('button', { name: 'Send reminder' }));

    const toast = await screen.findByRole('alert');
    expect(toast).toHaveTextContent(UNAVAILABLE);
    expect(screen.queryByText(/Reminder sent/)).not.toBeInTheDocument();
    expect(calls.filter((c) => c.method === 'POST' && c.path === '/service-reminders/r1/send')).toHaveLength(1);
    // Nothing changed on the server, so the list is not reloaded and the reminder stays pending.
    await waitFor(() => expect(screen.getByRole('button', { name: 'Send' })).not.toBeDisabled());
    expect(calls.filter((c) => c.method === 'GET' && c.path === '/service-reminders')).toHaveLength(1);
    expect(within(rowOf('Periodic service due')).getByText('Pending')).toBeInTheDocument();
  });
});
