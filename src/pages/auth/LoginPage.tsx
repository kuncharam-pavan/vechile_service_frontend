import { useState, type FormEvent } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { LogIn, Mail } from 'lucide-react';
import { useAuth } from '../../auth/AuthContext';
import type { LoginRedirectState } from '../../auth/guards';
import { emailProblem } from '../../auth/password';
import { ApiError } from '../../lib/api';
import { PHOTOS } from '../../components/media/photos';
import { Button, Checkbox, Input, PasswordInput } from '../../components/ui';
import { AuthAlert, AuthLayout } from './AuthLayout';

interface LoginState extends LoginRedirectState {
  /** Message from another auth screen (e.g. after a password reset). */
  notice?: string;
  email?: string;
}

/** Maps a failed sign-in to what the user should do next. */
export function loginErrorMessage(error: unknown): { title: string; detail?: string } {
  if (!(error instanceof ApiError)) return { title: 'Sign-in failed', detail: 'Something unexpected happened. Please try again.' };
  switch (error.status) {
    case 401:
      return { title: 'Incorrect e-mail or password', detail: 'Check both and try again, or reset your password.' };
    case 403:
      return {
        title: 'Your account cannot sign in yet',
        detail: `${error.message.replace(/\.$/, '')}. Ask an administrator to activate or re-enable your account.`,
      };
    case 429:
      return { title: 'Too many sign-in attempts', detail: 'For your security, wait a minute before trying again.' };
    case 0:
      return { title: 'Cannot reach the server', detail: error.message };
    case 400:
      return { title: 'Check your details', detail: (error.errors ?? [error.message]).join(' · ') };
    default:
      return { title: 'Sign-in failed', detail: error.message };
  }
}

export default function LoginPage() {
  const { login, signOutReason } = useAuth();
  const location = useLocation();
  const state = (location.state as LoginState | null) ?? {};
  const [email, setEmail] = useState(state.email ?? '');
  const [password, setPassword] = useState('');
  const [remember, setRemember] = useState(false);
  const [errors, setErrors] = useState<{ email?: string; password?: string }>({});
  const [failure, setFailure] = useState<{ title: string; detail?: string } | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const notice = state.notice
    ? { kind: 'success' as const, text: state.notice }
    : state.expired || signOutReason === 'expired'
      ? { kind: 'info' as const, text: 'Your session expired. Sign in again to continue where you left off.' }
      : signOutReason === 'password-changed'
        ? { kind: 'success' as const, text: 'Password changed. Sign in with your new password.' }
        : null;

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const next = {
      email: emailProblem(email) ?? undefined,
      password: password ? undefined : 'Enter your password',
    };
    setErrors(next);
    setFailure(null);
    if (next.email || next.password) return;
    setSubmitting(true);
    try {
      // On success the guard around this page sends the user to `from` (or their start page).
      await login(email.trim(), password, remember);
    } catch (err) {
      setFailure(loginErrorMessage(err));
      setSubmitting(false);
    }
  };

  return (
    <AuthLayout
      pageTitle="Sign in"
      title="Welcome back"
      subtitle="Sign in to manage bookings, job cards, inventory and billing."
      photo={PHOTOS.login}
      photoAlt="Mechanic working on a car in a service bay"
    >
      <form onSubmit={submit} noValidate className="space-y-5">
        {notice && !failure && <AuthAlert kind={notice.kind}>{notice.text}</AuthAlert>}
        {failure && (
          <AuthAlert kind="error" title={failure.title}>
            {failure.detail}
          </AuthAlert>
        )}
        <Input
          label="E-mail"
          type="email"
          autoComplete="username"
          inputMode="email"
          leading={<Mail size={16} aria-hidden />}
          placeholder="you@workshop.com"
          value={email}
          onChange={(e) => {
            setEmail(e.target.value);
            if (errors.email) setErrors((x) => ({ ...x, email: undefined }));
          }}
          error={errors.email}
          required
          autoFocus
        />
        <div className="space-y-1.5">
          <PasswordInput
            label="Password"
            autoComplete="current-password"
            placeholder="Your password"
            value={password}
            onChange={(e) => {
              setPassword(e.target.value);
              if (errors.password) setErrors((x) => ({ ...x, password: undefined }));
            }}
            error={errors.password}
            maxLength={72}
            required
          />
        </div>
        <div className="flex items-center justify-between gap-3">
          <Checkbox label="Keep me signed in" checked={remember} onChange={setRemember} />
          <Link
            to="/forgot-password"
            state={{ email: email.trim() }}
            className="text-sm font-medium text-brand-600 hover:text-brand-700"
          >
            Forgot password?
          </Link>
        </div>
        <Button type="submit" size="lg" icon={LogIn} loading={submitting} className="w-full">
          Sign in
        </Button>
        <p className="text-xs leading-relaxed text-slate-500">
          {remember
            ? 'You will stay signed in on this device, even after closing the browser. Avoid this on shared computers.'
            : 'You will be signed out when you close this tab.'}
        </p>
      </form>
      <p className="mt-8 border-t border-slate-100 pt-6 text-sm text-slate-600">
        New to the team?{' '}
        <Link to="/signup" className="font-medium text-brand-600 hover:text-brand-700">
          Request staff access
        </Link>
      </p>
    </AuthLayout>
  );
}
