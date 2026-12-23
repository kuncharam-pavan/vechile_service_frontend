import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, useLocation } from 'react-router-dom';
import { AuthProvider } from '../../auth/AuthContext';
import { ApiError, TOKEN_KEY } from '../../lib/api';
import LoginPage, { loginErrorMessage } from './LoginPage';
import ResetPasswordPage, { RESET_TOKEN_RULE } from './ResetPasswordPage';
import SignupPage, { signupPayload, validateSignup, type SignupValues } from './SignupPage';

type Reply = { status: number; body: unknown };

/** Routes fetch calls by "METHOD path" to canned API replies and records the requests. */
function mockApi(routes: Record<string, Reply>) {
  const calls: { method: string; path: string; body: unknown }[] = [];
  const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
    const path = url.replace(/^\/api/, '').split('?')[0];
    const method = init?.method ?? 'GET';
    calls.push({ method, path, body: init?.body ? JSON.parse(String(init.body)) : undefined });
    const reply = routes[`${method} ${path}`] ?? { status: 404, body: { success: false, statusCode: 404, message: 'Not found' } };
    return new Response(JSON.stringify(reply.body), { status: reply.status, headers: { 'Content-Type': 'application/json' } });
  });
  vi.stubGlobal('fetch', fetchMock);
  return calls;
}

const branding: Reply = { status: 200, body: { success: true, data: { workshopName: 'Apex Auto Care', tagline: 'Precision service' } } };

function renderPage(page: React.ReactElement) {
  return render(
    <MemoryRouter>
      <AuthProvider>{page}</AuthProvider>
    </MemoryRouter>,
  );
}

beforeEach(() => {
  vi.unstubAllGlobals();
});
afterEach(() => {
  vi.unstubAllGlobals();
});

describe('LoginPage', () => {
  it('validates before calling the API', async () => {
    const calls = mockApi({ 'GET /settings/branding': branding });
    renderPage(<LoginPage />);
    fireEvent.click(screen.getByRole('button', { name: 'Sign in' }));
    expect(await screen.findByText('Enter your e-mail address')).toBeInTheDocument();
    expect(screen.getByText('Enter your password')).toBeInTheDocument();
    expect(calls.some((c) => c.path === '/auth/login')).toBe(false);
  });

  it('sends remember: true and keeps the token across restarts when "Keep me signed in" is ticked', async () => {
    const calls = mockApi({
      'GET /settings/branding': branding,
      'POST /auth/login': {
        status: 200,
        body: {
          success: true,
          data: { token: 'tok-123', user: { id: 'u1', name: 'Asha Rao', email: 'asha@apex.in', role: 'ADMIN', permissions: [] } },
        },
      },
    });
    renderPage(<LoginPage />);
    fireEvent.change(screen.getByLabelText(/^E-mail/), { target: { value: ' asha@apex.in ' } });
    fireEvent.change(screen.getByLabelText(/^Password/), { target: { value: 'service24' } });
    fireEvent.click(screen.getByLabelText('Keep me signed in'));
    fireEvent.click(screen.getByRole('button', { name: 'Sign in' }));
    await waitFor(() => expect(localStorage.getItem(TOKEN_KEY)).toBe('tok-123'));
    expect(sessionStorage.getItem(TOKEN_KEY)).toBeNull();
    expect(calls.find((c) => c.path === '/auth/login')?.body).toEqual({ email: 'asha@apex.in', password: 'service24', remember: true });
  });

  it('keeps the token for this tab only by default and explains a 401', async () => {
    const calls = mockApi({
      'GET /settings/branding': branding,
      'POST /auth/login': { status: 401, body: { success: false, statusCode: 401, message: 'Invalid credentials' } },
    });
    renderPage(<LoginPage />);
    fireEvent.change(screen.getByLabelText(/^E-mail/), { target: { value: 'asha@apex.in' } });
    fireEvent.change(screen.getByLabelText(/^Password/), { target: { value: 'wrong-pass1' } });
    fireEvent.click(screen.getByRole('button', { name: 'Sign in' }));
    expect(await screen.findByText('Incorrect e-mail or password')).toBeInTheDocument();
    expect(calls.find((c) => c.path === '/auth/login')?.body).toEqual({ email: 'asha@apex.in', password: 'wrong-pass1' });
    expect(localStorage.getItem(TOKEN_KEY)).toBeNull();
  });
});

describe('loginErrorMessage', () => {
  it('explains each failure', () => {
    expect(loginErrorMessage(new ApiError('Account is inactive.', 403)).detail).toBe(
      'Account is inactive. Ask an administrator to activate or re-enable your account.',
    );
    expect(loginErrorMessage(new ApiError('Too many', 429)).title).toBe('Too many sign-in attempts');
    expect(loginErrorMessage(new Error('x')).title).toBe('Sign-in failed');
  });
});

describe('SignupPage', () => {
  const valid: SignupValues = {
    name: ' Asha Rao ',
    email: ' Asha@Apex.in ',
    phone: '',
    password: 'service24',
    confirm: 'service24',
    terms: true,
  };

  it('offers no role choice', async () => {
    mockApi({ 'GET /settings/branding': branding });
    renderPage(<SignupPage />);
    await screen.findByRole('button', { name: 'Create account' });
    expect(screen.queryByLabelText(/role/i)).toBeNull();
    expect(screen.queryByRole('combobox')).toBeNull();
  });

  it('shows field errors and does not submit invalid input', async () => {
    const calls = mockApi({ 'GET /settings/branding': branding });
    renderPage(<SignupPage />);
    fireEvent.change(screen.getByLabelText(/^Password/), { target: { value: 'short' } });
    fireEvent.click(screen.getByRole('button', { name: 'Create account' }));
    expect(await screen.findByText('Enter your full name')).toBeInTheDocument();
    expect(screen.getByText('Use at least 8 characters')).toBeInTheDocument();
    expect(screen.getByText('Please confirm to continue')).toBeInTheDocument();
    expect(calls.some((c) => c.path === '/auth/signup')).toBe(false);
  });

  it('validates and builds the payload without a role', () => {
    expect(validateSignup(valid)).toEqual({});
    expect(validateSignup({ ...valid, confirm: 'service25' }).confirm).toBe('The passwords do not match');
    expect(validateSignup({ ...valid, phone: '12' }).phone).toBeDefined();
    const payload = signupPayload(valid);
    expect(payload).toEqual({ name: 'Asha Rao', email: 'asha@apex.in', password: 'service24' });
    expect('role' in payload).toBe(false);
    expect(signupPayload({ ...valid, phone: ' 98765 43210 ' }).phone).toBe('98765 43210');
  });
});

describe('ResetPasswordPage', () => {
  // 43 base64url characters, the shape of a real reset token (32 random bytes).
  const TOKEN = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJ0123-_Q';
  const INVALID_TITLE = "This link can't be used";

  function LocationProbe() {
    const location = useLocation();
    return <output data-testid="location">{location.pathname + location.search}</output>;
  }

  function renderAt(url: string) {
    return render(
      <MemoryRouter initialEntries={[url]}>
        <AuthProvider>
          <ResetPasswordPage />
          <LocationProbe />
        </AuthProvider>
      </MemoryRouter>,
    );
  }

  function fillPasswords(password: string) {
    fireEvent.change(screen.getByLabelText(/^New password/), { target: { value: password } });
    fireEvent.change(screen.getByLabelText(/^Confirm new password/), { target: { value: password } });
    fireEvent.click(screen.getByRole('button', { name: 'Update password' }));
  }

  it('uses a well-formed token', () => {
    expect(TOKEN).toHaveLength(43);
    expect(RESET_TOKEN_RULE.test(TOKEN)).toBe(true);
  });

  it('removes the token from the address bar but still resets with it', async () => {
    const calls = mockApi({
      'GET /settings/branding': branding,
      'POST /auth/reset-password': { status: 200, body: { success: true, data: { message: 'Your password has been reset.' } } },
    });
    renderAt(`/reset-password?token=${TOKEN}`);

    await waitFor(() => expect(screen.getByTestId('location').textContent).toBe('/reset-password'));
    expect(screen.getByRole('heading', { name: 'Choose a new password' })).toBeInTheDocument();

    fillPasswords('service24');
    expect(await screen.findByRole('heading', { name: 'Password updated' })).toBeInTheDocument();
    expect(screen.getByText('Your password has been reset.')).toBeInTheDocument();
    const posted = calls.filter((c) => c.method === 'POST' && c.path === '/auth/reset-password');
    expect(posted).toHaveLength(1);
    expect(posted[0].body).toEqual({ token: TOKEN, password: 'service24' });
  });

  it('keeps other query parameters when it removes the token', async () => {
    mockApi({ 'GET /settings/branding': branding });
    renderAt(`/reset-password?token=${TOKEN}&lang=en`);
    await waitFor(() => expect(screen.getByTestId('location').textContent).toBe('/reset-password?lang=en'));
    expect(screen.getByRole('button', { name: 'Update password' })).toBeInTheDocument();
  });

  it('validates the new password before calling the API', async () => {
    const calls = mockApi({ 'GET /settings/branding': branding });
    renderAt(`/reset-password?token=${TOKEN}`);
    fireEvent.click(await screen.findByRole('button', { name: 'Update password' }));
    expect(await screen.findByText('Re-enter the new password')).toBeInTheDocument();
    expect(calls.some((c) => c.path === '/auth/reset-password')).toBe(false);
  });

  it('shows the invalid-link state for a malformed token without calling the API', async () => {
    const calls = mockApi({ 'GET /settings/branding': branding });
    renderAt('/reset-password?token=short');
    expect(await screen.findByRole('heading', { name: INVALID_TITLE })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Request a new link' })).toHaveAttribute('href', '/forgot-password');
    expect(screen.queryByRole('button', { name: 'Update password' })).not.toBeInTheDocument();
    await waitFor(() => expect(screen.getByTestId('location').textContent).toBe('/reset-password'));
    expect(calls.some((c) => c.path === '/auth/reset-password')).toBe(false);
  });

  it('shows the invalid-link state when there is no token at all', async () => {
    mockApi({ 'GET /settings/branding': branding });
    renderAt('/reset-password');
    expect(await screen.findByRole('heading', { name: INVALID_TITLE })).toBeInTheDocument();
    expect(screen.getByTestId('location').textContent).toBe('/reset-password');
  });

  it('switches to the invalid-link state when the server rejects the token', async () => {
    mockApi({
      'GET /settings/branding': branding,
      'POST /auth/reset-password': {
        status: 400,
        body: { success: false, statusCode: 400, message: 'This reset link is invalid or has expired' },
      },
    });
    renderAt(`/reset-password?token=${TOKEN}`);
    fillPasswords('service24');
    expect(await screen.findByRole('heading', { name: INVALID_TITLE })).toBeInTheDocument();
  });
});
