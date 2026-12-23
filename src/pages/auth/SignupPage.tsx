import { useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, Mail, MailCheck, Phone, UserPlus, UserRound } from 'lucide-react';
import { emailProblem, nameProblem, passwordProblem, phoneProblem } from '../../auth/password';
import { api, ApiError } from '../../lib/api';
import { PHOTOS } from '../../components/media/photos';
import { useBranding } from '../../components/layout/workshop';
import { Button, Checkbox, Input, PasswordInput } from '../../components/ui';
import { AuthAlert, AuthLayout, PasswordMeter } from './AuthLayout';

type Field = 'name' | 'email' | 'phone' | 'password' | 'confirm' | 'terms';
type Errors = Partial<Record<Field, string>>;

export interface SignupValues {
  name: string;
  email: string;
  phone: string;
  password: string;
  confirm: string;
  terms: boolean;
}

/** Client checks mirroring SignUpDto (no role field — an administrator assigns it). */
export function validateSignup(v: SignupValues): Errors {
  const errors: Errors = {};
  const name = nameProblem(v.name);
  if (name) errors.name = name;
  const email = emailProblem(v.email);
  if (email) errors.email = email;
  const phone = phoneProblem(v.phone);
  if (phone) errors.phone = phone;
  const password = passwordProblem(v.password);
  if (password) errors.password = password;
  if (!v.confirm) errors.confirm = 'Re-enter the password';
  else if (v.confirm !== v.password) errors.confirm = 'The passwords do not match';
  if (!v.terms) errors.terms = 'Please confirm to continue';
  return errors;
}

/** The request body for POST /auth/signup. */
export function signupPayload(v: SignupValues): { name: string; email: string; phone?: string; password: string } {
  const phone = v.phone.trim();
  return { name: v.name.trim(), email: v.email.trim().toLowerCase(), ...(phone ? { phone } : {}), password: v.password };
}

const SERVER_FIELDS: Field[] = ['name', 'email', 'phone', 'password'];

export default function SignupPage() {
  const { workshopName } = useBranding();
  const [values, setValues] = useState<SignupValues>({ name: '', email: '', phone: '', password: '', confirm: '', terms: false });
  const [errors, setErrors] = useState<Errors>({});
  const [failure, setFailure] = useState<{ title: string; detail?: string; duplicate?: boolean } | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [done, setDone] = useState<{ email: string; message: string } | null>(null);

  const set = <K extends keyof SignupValues>(key: K, value: SignupValues[K]) => {
    setValues((v) => ({ ...v, [key]: value }));
    if (errors[key]) setErrors((e) => ({ ...e, [key]: undefined }));
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setFailure(null);
    const found = validateSignup(values);
    setErrors(found);
    const first = (Object.keys(found) as Field[])[0];
    if (first) {
      document.getElementById(`signup-${first}`)?.focus();
      return;
    }
    setSubmitting(true);
    try {
      const payload = signupPayload(values);
      const res = await api.post<{ message: string }>('/auth/signup', payload);
      setDone({ email: payload.email, message: res.message });
    } catch (err) {
      if (err instanceof ApiError && err.status === 409) {
        setErrors({ email: 'This e-mail is already registered' });
        setFailure({ title: 'An account with this e-mail already exists', detail: 'Sign in instead, or reset your password if you have forgotten it.', duplicate: true });
      } else if (err instanceof ApiError && err.status === 400 && err.errors?.length) {
        const mapped: Errors = {};
        const rest: string[] = [];
        for (const m of err.errors) {
          const field = SERVER_FIELDS.find((f) => m.startsWith(`${f} `));
          if (field) mapped[field] = m.charAt(field.length + 1).toUpperCase() + m.slice(field.length + 2);
          else rest.push(m);
        }
        setErrors(mapped);
        setFailure({ title: 'Please check the highlighted fields', detail: rest.join(' · ') || undefined });
      } else if (err instanceof ApiError && err.status === 429) {
        setFailure({ title: 'Too many sign-up attempts', detail: 'Please wait a minute and try again.' });
      } else {
        setFailure({ title: 'Could not create the account', detail: err instanceof Error ? err.message : undefined });
      }
    } finally {
      setSubmitting(false);
    }
  };

  if (done) {
    return (
      <AuthLayout pageTitle="Request received" title="Request received" photo={PHOTOS.signup} photoAlt="Car on a lift in a workshop">
        <div className="space-y-6">
          <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-600 ring-1 ring-emerald-100">
            <MailCheck size={26} aria-hidden />
          </div>
          <AuthAlert kind="success" title="Your staff account has been created">
            {done.message}
          </AuthAlert>
          <ol className="space-y-3 text-sm text-slate-600">
            <li className="flex gap-3">
              <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-slate-100 text-xs font-semibold text-slate-700">1</span>
              An administrator at {workshopName} reviews the request for <span className="font-medium text-slate-900">{done.email}</span>.
            </li>
            <li className="flex gap-3">
              <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-slate-100 text-xs font-semibold text-slate-700">2</span>
              They activate the account and assign your role.
            </li>
            <li className="flex gap-3">
              <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-slate-100 text-xs font-semibold text-slate-700">3</span>
              You sign in with the e-mail and password you just chose.
            </li>
          </ol>
          <Link
            to="/login"
            state={{ email: done.email }}
            className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-slate-900 text-sm font-medium text-white hover:bg-slate-800"
          >
            <ArrowLeft size={16} aria-hidden /> Back to sign in
          </Link>
        </div>
      </AuthLayout>
    );
  }

  return (
    <AuthLayout
      pageTitle="Request access"
      title="Request staff access"
      subtitle="Create your account. An administrator activates it and assigns your role before you can sign in."
      photo={PHOTOS.signup}
      photoAlt="Car on a lift in a workshop"
    >
      <form onSubmit={submit} noValidate className="space-y-4">
        {failure && (
          <AuthAlert kind="error" title={failure.title}>
            {failure.detail}
            {failure.duplicate && (
              <span className="mt-1 flex gap-3">
                <Link to="/login" state={{ email: values.email.trim() }} className="font-medium underline">
                  Sign in
                </Link>
                <Link to="/forgot-password" state={{ email: values.email.trim() }} className="font-medium underline">
                  Reset password
                </Link>
              </span>
            )}
          </AuthAlert>
        )}
        <Input
          id="signup-name"
          label="Full name"
          autoComplete="name"
          leading={<UserRound size={16} aria-hidden />}
          placeholder="e.g. Priya Sharma"
          value={values.name}
          onChange={(e) => set('name', e.target.value)}
          error={errors.name}
          maxLength={80}
          required
          autoFocus
        />
        <Input
          id="signup-email"
          label="Work e-mail"
          type="email"
          inputMode="email"
          autoComplete="email"
          leading={<Mail size={16} aria-hidden />}
          placeholder="you@workshop.com"
          value={values.email}
          onChange={(e) => set('email', e.target.value)}
          error={errors.email}
          maxLength={120}
          required
        />
        <Input
          id="signup-phone"
          label="Phone (optional)"
          type="tel"
          autoComplete="tel"
          leading={<Phone size={16} aria-hidden />}
          placeholder="+91 98480 22338"
          value={values.phone}
          onChange={(e) => set('phone', e.target.value)}
          error={errors.phone}
          maxLength={15}
        />
        <div className="space-y-2.5">
          <PasswordInput
            id="signup-password"
            label="Password"
            autoComplete="new-password"
            placeholder="At least 8 characters"
            value={values.password}
            onChange={(e) => set('password', e.target.value)}
            error={errors.password}
            maxLength={72}
            required
            aria-describedby="signup-password-meter"
          />
          <PasswordMeter id="signup-password-meter" password={values.password} />
        </div>
        <PasswordInput
          id="signup-confirm"
          label="Confirm password"
          autoComplete="new-password"
          placeholder="Re-enter the password"
          value={values.confirm}
          onChange={(e) => set('confirm', e.target.value)}
          error={errors.confirm}
          maxLength={72}
          required
        />
        <div className="space-y-1 pt-1">
          <Checkbox
            id="signup-terms"
            label={`I work at ${workshopName} and will use this system only for workshop business.`}
            description="Customer and payment data is confidential; actions are recorded in the activity log."
            checked={values.terms}
            onChange={(c) => set('terms', c)}
          />
          {errors.terms && (
            <p role="alert" className="pl-7 text-xs font-medium text-rose-600">
              {errors.terms}
            </p>
          )}
        </div>
        <Button type="submit" size="lg" icon={UserPlus} loading={submitting} className="w-full">
          Create account
        </Button>
      </form>
      <p className="mt-8 border-t border-slate-100 pt-6 text-sm text-slate-600">
        Already have an account?{' '}
        <Link to="/login" className="font-medium text-brand-600 hover:text-brand-700">
          Sign in
        </Link>
      </p>
    </AuthLayout>
  );
}
