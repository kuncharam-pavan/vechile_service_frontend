import { useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { KeyRound, LogOut, Mail, MonitorSmartphone, Phone, ShieldCheck, UserRound } from 'lucide-react';
import { useAuth } from '../auth/AuthContext';
import { passwordProblem } from '../auth/password';
import { api, ApiError, tokenStore } from '../lib/api';
import { useQuery } from '../lib/hooks';
import { dateTime, date, relative, titleCase } from '../lib/format';
import type { AuthProfile } from '../lib/types';
import { Avatar, Badge, Button, Card, DescriptionList, ErrorState, LoadingBlock, PageHeader, PasswordInput, useConfirm } from '../components/ui';
import { PasswordMeter } from './auth/AuthLayout';

type PwField = 'currentPassword' | 'newPassword' | 'confirm';

/** Groups "customers.read" style permissions by area: { customers: ['read'] }. */
export function groupPermissions(perms: string[]): { area: string; actions: string[] }[] {
  const map = new Map<string, string[]>();
  for (const p of perms) {
    const [area, action = ''] = p.split('.');
    map.set(area, [...(map.get(area) ?? []), action]);
  }
  return [...map.entries()].map(([area, actions]) => ({ area, actions })).sort((a, b) => a.area.localeCompare(b.area));
}

export default function ProfilePage() {
  const { user, can, logout, endSession } = useAuth();
  const navigate = useNavigate();
  const confirm = useConfirm();
  const { data, loading, error, reload } = useQuery<AuthProfile>('/auth/me');
  const profile = data ?? user;
  const remembered = tokenStore.remembered();

  const [form, setForm] = useState({ currentPassword: '', newPassword: '', confirm: '' });
  const [errors, setErrors] = useState<Partial<Record<PwField, string>>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [signingOut, setSigningOut] = useState(false);

  const set = (key: PwField, value: string) => {
    setForm((f) => ({ ...f, [key]: value }));
    setErrors((e) => ({ ...e, [key]: undefined }));
  };

  const changePassword = async (e: FormEvent) => {
    e.preventDefault();
    setFormError(null);
    const next: Partial<Record<PwField, string>> = {};
    if (!form.currentPassword) next.currentPassword = 'Enter your current password';
    const problem = passwordProblem(form.newPassword);
    if (problem) next.newPassword = problem;
    else if (form.newPassword === form.currentPassword) next.newPassword = 'Choose a password different from the current one';
    if (!form.confirm) next.confirm = 'Re-enter the new password';
    else if (form.confirm !== form.newPassword) next.confirm = 'The passwords do not match';
    setErrors(next);
    if (Object.keys(next).length > 0) return;
    setSaving(true);
    try {
      await api.post('/auth/change-password', { currentPassword: form.currentPassword, newPassword: form.newPassword });
      // The API revoked every session, including this one.
      endSession('password-changed');
      navigate('/login', { replace: true, state: { notice: 'Password changed. Sign in with your new password.' } });
    } catch (err) {
      if (err instanceof ApiError && /current password/i.test(err.message)) setErrors({ currentPassword: err.message });
      else if (err instanceof ApiError && /different/i.test(err.message)) setErrors({ newPassword: err.message });
      else if (err instanceof ApiError && err.status === 400 && err.errors?.length) setErrors({ newPassword: err.errors[0] });
      else setFormError(err instanceof Error ? err.message : 'Could not change the password');
      setSaving(false);
    }
  };

  const signOutEverywhere = async () => {
    const ok = await confirm({
      title: 'Sign out of all devices?',
      message: 'Every session for your account, including this one, will end. You will need to sign in again.',
      confirmLabel: 'Sign out everywhere',
      tone: 'danger',
    });
    if (!ok) return;
    setSigningOut(true);
    await logout();
    navigate('/login', { replace: true });
  };

  if (!profile && loading)
    return (
      <div className="p-4 sm:p-6 lg:p-8">
        <LoadingBlock label="Loading your profile…" />
      </div>
    );
  if (!profile)
    return (
      <div className="p-4 sm:p-6 lg:p-8">
        <ErrorState error={error} onRetry={reload} />
      </div>
    );

  return (
    <div className="space-y-6 p-4 animate-fade-in sm:p-6 lg:p-8">
      <PageHeader title="My profile" subtitle="Your account details, access and password" icon={UserRound} />

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
        <div className="space-y-6 xl:col-span-2">
          <Card>
            <div className="flex flex-col gap-5 sm:flex-row sm:items-center">
              <Avatar name={profile.name} size="lg" className="h-16 w-16 text-xl" />
              <div className="min-w-0 flex-1">
                <h2 className="truncate text-xl font-semibold text-slate-900">{profile.name}</h2>
                <div className="mt-1.5 flex flex-wrap items-center gap-2">
                  <Badge tone="violet">{titleCase(profile.role)}</Badge>
                  <Badge tone={profile.isActive ? 'green' : 'gray'} dot>
                    {profile.isActive ? 'Active' : 'Inactive'}
                  </Badge>
                </div>
              </div>
            </div>
            <DescriptionList
              className="mt-6 border-t border-slate-100 pt-5"
              items={[
                { label: 'E-mail', value: <span className="inline-flex items-center gap-1.5"><Mail size={14} className="text-slate-400" />{profile.email}</span> },
                { label: 'Phone', value: profile.phone ? <span className="inline-flex items-center gap-1.5"><Phone size={14} className="text-slate-400" />{profile.phone}</span> : '—' },
                { label: 'Member since', value: date(profile.createdAt) },
                { label: 'Last sign-in', value: profile.lastLoginAt ? `${dateTime(profile.lastLoginAt)} (${relative(profile.lastLoginAt)})` : '—' },
                {
                  label: 'Technician profile',
                  value: profile.mechanic ? (
                    can('staff.read') ? (
                      <Link to={`/mechanics/${profile.mechanic.id}`} className="font-medium text-brand-600 hover:text-brand-700">
                        {profile.mechanic.name}
                      </Link>
                    ) : (
                      profile.mechanic.name
                    )
                  ) : (
                    'Not linked'
                  ),
                },
                { label: 'This device', value: remembered ? 'Kept signed in' : 'Signed in for this tab only' },
              ]}
            />
            <p className="mt-5 text-xs text-slate-500">Name, e-mail, phone and role are managed by an administrator.</p>
          </Card>

          <Card title="Change password" subtitle="You will be signed out everywhere and asked to sign in again.">
            <form onSubmit={changePassword} noValidate className="grid max-w-xl grid-cols-1 gap-4">
              {formError && (
                <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
                  {formError}
                </p>
              )}
              <PasswordInput
                label="Current password"
                autoComplete="current-password"
                value={form.currentPassword}
                onChange={(e) => set('currentPassword', e.target.value)}
                error={errors.currentPassword}
                maxLength={72}
                required
              />
              <div className="space-y-2.5">
                <PasswordInput
                  label="New password"
                  autoComplete="new-password"
                  value={form.newPassword}
                  onChange={(e) => set('newPassword', e.target.value)}
                  error={errors.newPassword}
                  maxLength={72}
                  required
                />
                <PasswordMeter password={form.newPassword} />
              </div>
              <PasswordInput
                label="Confirm new password"
                autoComplete="new-password"
                value={form.confirm}
                onChange={(e) => set('confirm', e.target.value)}
                error={errors.confirm}
                maxLength={72}
                required
              />
              <div>
                <Button type="submit" icon={KeyRound} loading={saving}>
                  Change password
                </Button>
              </div>
            </form>
          </Card>
        </div>

        <div className="space-y-6">
          <Card title="Access" subtitle={`${profile.permissions.length} permissions from the ${titleCase(profile.role)} role`}>
            <ul className="space-y-3">
              {groupPermissions(profile.permissions).map((g) => (
                <li key={g.area} className="flex items-start justify-between gap-3">
                  <span className="text-sm font-medium text-slate-700">{titleCase(g.area)}</span>
                  <span className="flex flex-wrap justify-end gap-1">
                    {g.actions.map((a) => (
                      <span key={a} className="rounded-md bg-slate-100 px-1.5 py-0.5 text-xs text-slate-600">
                        {titleCase(a)}
                      </span>
                    ))}
                  </span>
                </li>
              ))}
            </ul>
          </Card>
          <Card title="Sessions">
            <div className="flex items-start gap-3 text-sm text-slate-600">
              <MonitorSmartphone size={18} className="mt-0.5 shrink-0 text-slate-400" aria-hidden />
              <p>Lost a device or signed in on a shared computer? End every session for your account.</p>
            </div>
            <Button variant="outline" icon={LogOut} loading={signingOut} className="mt-4 w-full" onClick={() => void signOutEverywhere()}>
              Sign out of all devices
            </Button>
            <p className="mt-3 flex items-center gap-1.5 text-xs text-slate-500">
              <ShieldCheck size={13} aria-hidden /> Password changes also end all sessions.
            </p>
          </Card>
        </div>
      </div>
    </div>
  );
}
