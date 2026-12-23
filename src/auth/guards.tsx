import type { ReactNode } from 'react';
import { Link, Navigate, useLocation } from 'react-router-dom';
import { ShieldAlert } from 'lucide-react';
import type { Permission } from '../lib/types';
import { useAuth } from './AuthContext';

function FullScreenLoader() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-50">
      <div className="flex flex-col items-center gap-3 text-sm text-slate-500">
        <span className="h-10 w-10 animate-spin rounded-full border-4 border-brand-200 border-t-brand-500" aria-hidden />
        Loading your workspace…
      </div>
    </div>
  );
}

/** Location state handed to /login by the guards. */
export interface LoginRedirectState {
  from?: string;
  /** Set when the previous session ended because the server rejected the token. */
  expired?: boolean;
}

const AUTH_PATHS = ['/login', '/signup', '/forgot-password', '/reset-password'];
// eslint-disable-next-line no-control-regex
const CONTROL_CHARS = /[\u0000-\u001f\u007f]/;

/**
 * A same-app path that is safe to return to after signing in. Rejects anything a
 * browser could resolve to another origin: '//host' and '/\host' (backslash counts
 * as a slash), and control characters (tabs and newlines are stripped, so
 * '/\t/host' becomes '//host'). Auth pages are rejected to avoid redirect loops.
 */
export function safeReturnPath(from: unknown): string | null {
  if (typeof from !== 'string' || !from.startsWith('/') || from.startsWith('//') || from.startsWith('/\\')) return null;
  if (CONTROL_CHARS.test(from)) return null;
  const path = from.split(/[?#]/)[0];
  return AUTH_PATHS.includes(path) ? null : from;
}

/** Redirects to /login (remembering where the user was going) when signed out. */
export function RequireAuth({ children }: { children: ReactNode }) {
  const { user, loading, signOutReason } = useAuth();
  const location = useLocation();
  if (loading) return <FullScreenLoader />;
  if (!user) {
    // An explicit sign-out starts fresh; an expired session returns to the same page.
    const state: LoginRedirectState =
      signOutReason === 'signed-out' || signOutReason === 'password-changed'
        ? {}
        : { from: location.pathname + location.search, expired: signOutReason === 'expired' };
    return <Navigate to="/login" replace state={state} />;
  }
  return <>{children}</>;
}

/** Sends signed-in users away from the sign-in screens (back to where they were going). */
export function RedirectIfAuthed({ children }: { children: ReactNode }) {
  const { user, loading } = useAuth();
  const location = useLocation();
  if (loading) return <FullScreenLoader />;
  if (user) {
    const from = safeReturnPath((location.state as LoginRedirectState | null)?.from);
    return <Navigate to={from ?? '/'} replace />;
  }
  return <>{children}</>;
}

export function Forbidden() {
  return (
    <div className="flex min-h-[60vh] flex-col items-center justify-center px-6 text-center animate-fade-in">
      <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-rose-100 text-rose-600">
        <ShieldAlert size={26} />
      </div>
      <h1 className="mt-5 text-xl font-semibold text-slate-900">You don't have access to this page</h1>
      <p className="mt-2 max-w-md text-sm text-slate-500">
        Your role doesn't include the permission needed here. Ask an administrator if you need access.
      </p>
      <Link
        to="/"
        className="mt-6 inline-flex h-10 items-center rounded-xl bg-slate-900 px-4 text-sm font-medium text-white hover:bg-slate-800"
      >
        Back to start page
      </Link>
    </div>
  );
}

/** Renders children only when the user holds `perm` (or every perm in the list). */
export function RequirePermission({ perm, children }: { perm: Permission | Permission[]; children: ReactNode }) {
  const { can } = useAuth();
  const perms = Array.isArray(perm) ? perm : [perm];
  if (!can(...perms)) return <Forbidden />;
  return <>{children}</>;
}
