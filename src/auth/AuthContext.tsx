import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { api, setUnauthorizedHandler, tokenStore, TOKEN_KEY } from '../lib/api';
import type { AuthProfile, Permission } from '../lib/types';

/** Why the last session ended, so the sign-in screen can explain it. */
export type SignOutReason = 'expired' | 'signed-out' | 'password-changed' | null;

export interface AuthContextValue {
  user: AuthProfile | null;
  loading: boolean;
  /** `remember` keeps the session across browser restarts (longer-lived token, localStorage). */
  login(email: string, password: string, remember?: boolean): Promise<void>;
  logout(): Promise<void>;
  refresh(): Promise<void>;
  can(...perms: Permission[]): boolean;
  /** Why the previous session ended (null while signed in or on first visit). */
  signOutReason: SignOutReason;
  /** Ends the session on this device without calling the API (e.g. after the server revoked it). */
  endSession(reason: Exclude<SignOutReason, null>): void;
}

const AuthContext = createContext<AuthContextValue | null>(null);
/** Cross-tab sign-out broadcast (works for tab-only sessions too). */
const SIGNOUT_KEY = 'vsc.signout';

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AuthProfile | null>(null);
  const [loading, setLoading] = useState<boolean>(() => tokenStore.get() !== null);
  const [signOutReason, setSignOutReason] = useState<SignOutReason>(null);
  const userRef = useRef<AuthProfile | null>(null);
  userRef.current = user;
  const signingOut = useRef(false);

  const endSession = useCallback((reason: Exclude<SignOutReason, null>) => {
    const current = userRef.current;
    tokenStore.clear();
    setUser(null);
    setSignOutReason(reason);
    if (current) {
      try {
        localStorage.setItem(SIGNOUT_KEY, JSON.stringify({ userId: current.id, at: Date.now() }));
        localStorage.removeItem(SIGNOUT_KEY);
      } catch {
        /* storage unavailable */
      }
    }
  }, []);

  const refresh = useCallback(async () => {
    if (!tokenStore.get()) {
      setUser(null);
      setLoading(false);
      return;
    }
    try {
      const me = await api.get<AuthProfile>('/auth/me');
      setUser(me);
    } catch {
      // A 401 already ended the session (reason "expired"); other failures leave it signed out too.
      tokenStore.clear();
      setUser(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    // An authenticated request answered 401: the token expired or was revoked.
    setUnauthorizedHandler(() => {
      if (signingOut.current) return;
      endSession('expired');
    });
    void refresh();
    return () => setUnauthorizedHandler(null);
  }, [endSession, refresh]);

  // Keep tabs in sync.
  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (e.key === TOKEN_KEY) {
        if (e.newValue === null && userRef.current && !tokenStore.get()) {
          setUser(null);
          setSignOutReason('signed-out');
        } else if (e.newValue && !userRef.current) {
          // Signed in (with "keep me signed in") in another tab.
          void refresh();
        }
      } else if (e.key === SIGNOUT_KEY && e.newValue) {
        try {
          const { userId } = JSON.parse(e.newValue) as { userId?: string };
          if (userRef.current && userRef.current.id === userId) {
            tokenStore.clear();
            setUser(null);
            setSignOutReason('signed-out');
          }
        } catch {
          /* malformed broadcast */
        }
      }
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, [refresh]);

  const login = useCallback(async (email: string, password: string, remember = false) => {
    const res = await api.post<{ token: string; user: AuthProfile }>(
      '/auth/login',
      remember ? { email, password, remember: true } : { email, password },
    );
    tokenStore.set(res.token, remember);
    setSignOutReason(null);
    setUser(res.user);
  }, []);

  const logout = useCallback(async () => {
    signingOut.current = true;
    try {
      if (tokenStore.get()) await api.post('/auth/logout');
    } catch {
      /* token may already be invalid — clear locally regardless */
    } finally {
      signingOut.current = false;
      endSession('signed-out');
    }
  }, [endSession]);

  const can = useCallback(
    (...perms: Permission[]) => {
      if (!user) return false;
      return perms.every((p) => user.permissions.includes(p));
    },
    [user],
  );

  const value = useMemo<AuthContextValue>(
    () => ({ user, loading, login, logout, refresh, can, signOutReason, endSession }),
    [user, loading, login, logout, refresh, can, signOutReason, endSession],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside <AuthProvider>');
  return ctx;
}
