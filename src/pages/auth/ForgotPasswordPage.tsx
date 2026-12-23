import { useState, type FormEvent } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { ArrowLeft, Mail, MailCheck, Send } from 'lucide-react';
import { emailProblem } from '../../auth/password';
import { api, ApiError } from '../../lib/api';
import { PHOTOS } from '../../components/media/photos';
import { Button, Input } from '../../components/ui';
import { AuthAlert, AuthLayout } from './AuthLayout';

const GENERIC =
  'If an active account exists for that e-mail, we have sent a reset link. It is valid for 30 minutes.';

export default function ForgotPasswordPage() {
  const location = useLocation();
  const initialEmail = (location.state as { email?: string } | null)?.email ?? '';
  const [email, setEmail] = useState(initialEmail);
  const [error, setError] = useState<string | undefined>();
  const [failure, setFailure] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [sent, setSent] = useState<{ email: string; message: string } | null>(null);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setFailure(null);
    const problem = emailProblem(email);
    setError(problem ?? undefined);
    if (problem) return;
    setSubmitting(true);
    try {
      const res = await api.post<{ message?: string }>('/auth/forgot-password', { email: email.trim() });
      // The answer is the same whether or not the address is registered.
      setSent({ email: email.trim(), message: res?.message || GENERIC });
    } catch (err) {
      if (err instanceof ApiError && err.status === 429) {
        setFailure('Too many reset requests. Please wait a minute before trying again.');
      } else if (err instanceof ApiError && err.status === 400) {
        setError('Enter a valid e-mail address');
      } else {
        setFailure(err instanceof Error ? err.message : 'Could not send the reset link. Please try again.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AuthLayout
      pageTitle="Reset password"
      title={sent ? 'Check your inbox' : 'Forgot your password?'}
      subtitle={sent ? undefined : 'Enter the e-mail you sign in with and we will send you a link to choose a new password.'}
      photo={PHOTOS.login}
      photoAlt="Mechanic working on a car in a service bay"
    >
      {sent ? (
        <div className="space-y-6">
          <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-brand-50 text-brand-600 ring-1 ring-brand-100">
            <MailCheck size={26} aria-hidden />
          </div>
          <AuthAlert kind="success">{sent.message}</AuthAlert>
          <p className="text-sm leading-relaxed text-slate-600">
            Sent to <span className="font-medium text-slate-900">{sent.email}</span>. The link works once. If nothing arrives,
            check your spam folder or ask an administrator, who can also reset the password for you.
          </p>
          <div className="flex flex-col gap-2 sm:flex-row">
            <Link
              to="/login"
              state={{ email: sent.email }}
              className="inline-flex h-11 flex-1 items-center justify-center gap-2 rounded-xl bg-slate-900 text-sm font-medium text-white hover:bg-slate-800"
            >
              <ArrowLeft size={16} aria-hidden /> Back to sign in
            </Link>
            <Button variant="outline" size="lg" className="flex-1" onClick={() => setSent(null)}>
              Use another e-mail
            </Button>
          </div>
        </div>
      ) : (
        <form onSubmit={submit} noValidate className="space-y-5">
          {failure && <AuthAlert kind="error">{failure}</AuthAlert>}
          <Input
            label="E-mail"
            type="email"
            inputMode="email"
            autoComplete="email"
            leading={<Mail size={16} aria-hidden />}
            placeholder="you@workshop.com"
            value={email}
            onChange={(e) => {
              setEmail(e.target.value);
              setError(undefined);
            }}
            error={error}
            maxLength={120}
            required
            autoFocus
          />
          <Button type="submit" size="lg" icon={Send} loading={submitting} className="w-full">
            Send reset link
          </Button>
          <Link to="/login" className="flex items-center justify-center gap-2 text-sm font-medium text-slate-600 hover:text-slate-900">
            <ArrowLeft size={15} aria-hidden /> Back to sign in
          </Link>
        </form>
      )}
    </AuthLayout>
  );
}
