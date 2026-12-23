import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import type { AuthContextValue } from './AuthContext';
import { RedirectIfAuthed, safeReturnPath } from './guards';

// A signed-in user, so RedirectIfAuthed sends them on from the sign-in screen.
vi.mock('./AuthContext', () => ({
  useAuth: (): AuthContextValue => ({
    user: { id: 'u1', name: 'Asha Rao', email: 'asha@apex.in', role: 'ADMIN', isActive: true, createdAt: '2026-01-01', permissions: [] },
    loading: false,
    login: async () => undefined,
    logout: async () => undefined,
    refresh: async () => undefined,
    can: () => true,
    signOutReason: null,
    endSession: () => undefined,
  }),
}));

describe('safeReturnPath', () => {
  it('accepts same-app paths, keeping the query and hash', () => {
    expect(safeReturnPath('/jobs')).toBe('/jobs');
    expect(safeReturnPath('/jobs?tab=open#x')).toBe('/jobs?tab=open#x');
    expect(safeReturnPath('/customers/c1')).toBe('/customers/c1');
  });

  it('rejects anything a browser could resolve to another origin', () => {
    expect(safeReturnPath('//evil.com')).toBeNull();
    expect(safeReturnPath('/\\evil.com')).toBeNull();
    expect(safeReturnPath('https://evil.com')).toBeNull();
    expect(safeReturnPath('javascript:alert(1)')).toBeNull();
    expect(safeReturnPath('evil.com/jobs')).toBeNull();
    // Browsers drop tabs and newlines from URLs, which would turn these into "//evil.com".
    expect(safeReturnPath('/\t/evil.com')).toBeNull();
    expect(safeReturnPath('/\n/evil.com')).toBeNull();
    expect(safeReturnPath('/\r\n\\evil.com')).toBeNull();
  });

  it('rejects empty and non-string values', () => {
    expect(safeReturnPath('')).toBeNull();
    expect(safeReturnPath(null)).toBeNull();
    expect(safeReturnPath(undefined)).toBeNull();
    expect(safeReturnPath(42)).toBeNull();
    expect(safeReturnPath({ pathname: '/jobs' })).toBeNull();
  });

  it('rejects the sign-in screens, with or without a query', () => {
    expect(safeReturnPath('/login')).toBeNull();
    expect(safeReturnPath('/signup?x=1')).toBeNull();
    expect(safeReturnPath('/forgot-password')).toBeNull();
    expect(safeReturnPath('/reset-password?token=abcdefghijklmnopqrstuvwxyzABCDEFGHIJ0123-_Q')).toBeNull();
    expect(safeReturnPath('/login#top')).toBeNull();
  });
});

describe('RedirectIfAuthed', () => {
  function renderLoginWith(from: unknown) {
    return render(
      <MemoryRouter initialEntries={[{ pathname: '/login', state: { from } }]}>
        <Routes>
          <Route
            path="/login"
            element={
              <RedirectIfAuthed>
                <p>Sign-in form</p>
              </RedirectIfAuthed>
            }
          />
          <Route path="/" element={<p>Start page</p>} />
          <Route path="/jobs" element={<p>Job cards</p>} />
          <Route path="*" element={<p>Somewhere else</p>} />
        </Routes>
      </MemoryRouter>,
    );
  }

  it('returns a signed-in user to the page they were going to', async () => {
    renderLoginWith('/jobs?tab=open');
    expect(await screen.findByText('Job cards')).toBeInTheDocument();
    expect(screen.queryByText('Sign-in form')).not.toBeInTheDocument();
  });

  it('sends them to the start page instead of an unsafe return path', async () => {
    renderLoginWith('/\\evil.com');
    expect(await screen.findByText('Start page')).toBeInTheDocument();
  });
});
