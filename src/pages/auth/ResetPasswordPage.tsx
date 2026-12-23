import { useEffect, useState, type FormEvent } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ArrowLeft, KeyRound, LinkIcon, ShieldCheck } from 'lucide-react';
import { useAuth } from '../../auth/AuthContext';
import { passwordProblem } from '../../auth/password';
import { api, ApiError } from '../../lib/api';
import { PHOTOS } from '../../components/media/photos';
import { Button, PasswordInput } from '../../components/ui';
import { AuthAlert, AuthLayout, PasswordMeter } from './AuthLayout';

/** Same shape the API accepts (ResetPasswordDto). */
export const RESET_TOKEN_RULE = /^[A-Za-z0-9_-]{32,128}$/;

export default function ResetPasswordPage() {
  const [params, setParams] = useSearchParams();
  // Read the token once, then take it out of the address bar so it does not linger in history or on screen.
  const [token] = useState(() => params.get('token') ?? '');
  useEffect(() => {
    if (!params.has('token')) return;
    const next = new URLSearchParams(params);
    next.delete('token');
    setParams(next, { replace: true });
  }, [params, setParams]);
  const { user, endSession } = useAuth();
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [errors, setErrors] = useState<{ password?: string; confirm?: string }>({});
  const [failure, setFailure] = useState<string | null>(null);
  const [invalid, setInvalid] = useState(!RESET_TOKEN_RULE.test(token));
  const [submitting, setSubmitting] = useState(false);
  const [done, setDone] = useState<string | null>(null);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setFailure(null);
    const next = {
      password: passwordProblem(password) ?? undefined,
      confirm: !confirm ? 'Re-enter the new password' : confirm !== password ? 'The passwords do not match' : undefined,
    };
    setErrors(next);
    if (next.password || next.confirm) return;
    setSubmitting(true);
    try {
      const res = await api.post<{ message?: string }>('/auth/reset-password', { token, password });
      // Every existing session (including one in this browser) was revoked by the reset.
      if (user) endSession('password-changed');
      setDone(res?.message || 'Your password has been reset. Sign in with your new password.');
    } catch (err) {
      if (err instanceof ApiError && err.status === 400 && /invalid|expired|token/i.test(`${err.message} ${(err.errors ?? []).join(' ')}`)) {
        setInvalid(true);
      } else if (err instanceof ApiError && err.status === 400) {
        setErrors({ password: err.errors?.[0] ?? err.message });
      } else if (err instanceof ApiError && err.status === 429) {
        setFailure('Too many attempts. Please wait a minute and try again.');
      } else {
        setFailure(err instanceof Error ? err.message : 'Could not reset the password. Please try again.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  const layout = { pageTitle: 'Choose a new password', photo: PHOTOS.login, photoAlt: 'Mechanic working on a car in a service bay' };

  if (done) {
    return (
      <AuthLayout {...layout} title="Password updated">
        <div className="space-y-6">
          <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-600 ring-1 ring-emerald-100">
            <ShieldCheck size={26} aria-hidden />
          </div>
          <AuthAlert kind="success">{done}</AuthAlert>
          <p className="text-sm text-slate-600">For your security, every device that was signed in to this account has been signed out.</p>
          <Link
            to="/login"
            replace
            state={{ notice: 'Password updated. Sign in with your new password.' }}
            className="inline-flex h-11 w-full items-center justify-center rounded-xl bg-brand-500 text-sm font-medium text-white shadow-sm hover:bg-brand-600"
          >
            Sign in
          </Link>
        </div>
      </AuthLayout>
    );
  }

  if (invalid) {
    return (
      <AuthLayout {...layout} title="This link can't be used">
        <div className="space-y-6">
          <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-amber-50 text-amber-600 ring-1 ring-amber-100">
            <LinkIcon size={24} aria-hidden />
          </div>
          <AuthAlert kind="error" title="The reset link is invalid or has expired">
            Reset links work once and expire after 30 minutes. Request a new one to continue.
          </AuthAlert>
          <Link
            to="/forgot-password"
            className="inline-flex h-11 w-full items-center justify-center rounded-xl bg-brand-500 text-sm font-medium text-white shadow-sm hover:bg-brand-600"
          >
            Request a new link
          </Link>
          <Link to="/login" className="flex items-center justify-center gap-2 text-sm font-medium text-slate-600 hover:text-slate-900">
            <ArrowLeft size={15} aria-hidden /> Back to sign in
          </Link>
        </div>
      </AuthLayout>
    );
  }

  return (
    <AuthLayout {...layout} title="Choose a new password" subtitle="Use 8–72 characters with at least one letter and one number.">
      <form onSubmit={submit} noValidate className="space-y-5">
        {failure && <AuthAlert kind="error">{failure}</AuthAlert>}
        <div className="space-y-2.5">
          <PasswordInput
            label="New password"
            autoComplete="new-password"
            value={password}
            onChange={(e) => {
              setPassword(e.target.value);
              setErrors((x) => ({ ...x, password: undefined }));
            }}
            error={errors.password}
            maxLength={72}
            required
            autoFocus
            aria-describedby="reset-password-meter"
          />
          <PasswordMeter id="reset-password-meter" password={password} />
        </div>
        <PasswordInput
          label="Confirm new password"
          autoComplete="new-password"
          value={confirm}
          onChange={(e) => {
            setConfirm(e.target.value);
            setErrors((x) => ({ ...x, confirm: undefined }));
          }}
          error={errors.confirm}
          maxLength={72}
          required
        />
        <Button type="submit" size="lg" icon={KeyRound} loading={submitting} className="w-full">
          Update password
        </Button>
      </form>
    </AuthLayout>
  );
}
