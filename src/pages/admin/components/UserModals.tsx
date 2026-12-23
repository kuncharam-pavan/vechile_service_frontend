import { useEffect, useState, type FormEvent } from 'react';
import { AlertTriangle, ArrowRight, Copy, Eye, EyeOff, KeyRound, Minus, Plus, ShieldCheck, Sparkles, UserCheck } from 'lucide-react';
import { Badge, Button, Field, Input, Modal, Select, Skeleton, Textarea, useToast } from '../../../components/ui';
import { api } from '../../../lib/api';
import { statusTone } from '../../../lib/format';
import { useMutation, useQuery } from '../../../lib/hooks';
import { accessChange, ROLE_INFO, ROLES, roleLabel, type PermissionGroup, type RoleName } from '../permissionGroups';
import type { PermissionsResponse, UserRow } from '../types';
import {
  createUserPayload,
  generatePassword,
  PASSWORD_HINT,
  ROLE_REASON_MAX,
  userPatch,
  userToDraft,
  validatePassword,
  validateRoleChange,
  validateUser,
  type UserDraft,
  type UserErrors,
} from '../userRules';

const ROLE_OPTIONS = ROLES.map((r) => ({ value: r, label: ROLE_INFO[r].label }));

function RoleHelp({ role }: { role: string }) {
  const info = ROLE_INFO[role as RoleName];
  if (!info) return null;
  return <p className="rounded-xl bg-slate-50 p-3 text-xs leading-relaxed text-slate-600 ring-1 ring-slate-200/70">{info.description}</p>;
}

/** Password + confirmation with show/hide, a generator and copy. */
function PasswordFields({
  password,
  confirm,
  onChange,
  errors,
  label = 'Password',
}: {
  password: string;
  confirm: string;
  onChange: (password: string, confirm: string) => void;
  errors: { password?: string; confirm?: string };
  label?: string;
}) {
  const toast = useToast();
  const [visible, setVisible] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(password);
      toast.success('Password copied to the clipboard');
    } catch {
      toast.error('Could not copy — select the password and copy it manually');
    }
  };
  return (
    <div className="space-y-3">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <Input
          label={label}
          required
          type={visible ? 'text' : 'password'}
          autoComplete="new-password"
          value={password}
          maxLength={72}
          onChange={(e) => onChange(e.target.value, confirm)}
          error={errors.password}
          hint={PASSWORD_HINT}
        />
        <Input
          label="Confirm password"
          required
          type={visible ? 'text' : 'password'}
          autoComplete="new-password"
          value={confirm}
          maxLength={72}
          onChange={(e) => onChange(password, e.target.value)}
          error={errors.confirm}
        />
      </div>
      <div className="flex flex-wrap gap-2">
        <Button size="sm" variant="outline" icon={visible ? EyeOff : Eye} onClick={() => setVisible((v) => !v)}>
          {visible ? 'Hide' : 'Show'}
        </Button>
        <Button
          size="sm"
          variant="outline"
          icon={Sparkles}
          onClick={() => {
            const p = generatePassword();
            onChange(p, p);
            setVisible(true);
          }}
        >
          Generate
        </Button>
        {password && (
          <Button size="sm" variant="ghost" icon={Copy} onClick={() => void copy()}>
            Copy
          </Button>
        )}
      </div>
    </div>
  );
}

/** Create a staff account (role chosen by the admin) or edit name, e-mail, phone and role. */
export function UserFormModal({
  open,
  user,
  isSelf,
  onClose,
  onSaved,
}: {
  open: boolean;
  user: UserRow | null;
  isSelf: boolean;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [draft, setDraft] = useState<UserDraft>(userToDraft(null));
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [errors, setErrors] = useState<UserErrors>({});

  useEffect(() => {
    if (!open) return;
    setDraft(user ? userToDraft(user) : { name: '', email: '', phone: '', role: 'SERVICE_ADVISOR' });
    setPassword('');
    setConfirm('');
    setErrors({});
  }, [open, user]);

  const save = useMutation(
    () => {
      if (user) return api.patch<UserRow>(`/users/${user.id}`, userPatch(user, draft));
      return api.post<UserRow>('/users', createUserPayload(draft, password));
    },
    { success: (u) => (user ? `${u.name} updated` : `Account created for ${u.name}`), onSuccess: onSaved },
  );

  const set = (key: keyof UserDraft, value: string) => {
    setDraft((d) => ({ ...d, [key]: value }));
    setErrors((e) => ({ ...e, [key]: undefined }));
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const found: UserErrors = { ...validateUser(draft), ...(user ? {} : validatePassword(password, confirm)) };
    setErrors(found);
    if (Object.values(found).some(Boolean)) return;
    if (user && Object.keys(userPatch(user, draft)).length === 0) {
      onClose();
      return;
    }
    await save.run();
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={user ? `Edit ${user.name}` : 'Add a staff account'}
      description={user ? 'Changes apply immediately.' : 'The account is active straight away; share the password with the person securely.'}
      size="lg"
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" form="user-form" loading={save.loading}>
            {user ? 'Save changes' : 'Create account'}
          </Button>
        </>
      }
    >
      <form id="user-form" onSubmit={submit} className="space-y-5" noValidate>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Input label="Full name" required autoComplete="off" value={draft.name} maxLength={80} onChange={(e) => set('name', e.target.value)} error={errors.name} />
          <Input
            label="E-mail"
            required
            type="email"
            autoComplete="off"
            value={draft.email}
            onChange={(e) => set('email', e.target.value)}
            error={errors.email}
            hint="Used to sign in."
          />
          <Input
            label="Phone"
            type="tel"
            autoComplete="off"
            value={draft.phone}
            maxLength={15}
            onChange={(e) => set('phone', e.target.value)}
            error={errors.phone}
            hint="Optional."
          />
          {user ? (
            <Field
              label="Role"
              hint={
                isSelf
                  ? 'You can’t change your own role.'
                  : user.isActive || user.lastLoginAt
                    ? 'Use “Change role” in the users list; a reason is required.'
                    : 'Chosen when the access request is approved.'
              }
            >
              <div className="flex h-10 items-center">
                <Badge tone={statusTone(user.role)}>{roleLabel(user.role)}</Badge>
              </div>
            </Field>
          ) : (
            <Select
              label="Role"
              required
              options={ROLE_OPTIONS}
              value={draft.role}
              onChange={(e) => set('role', e.target.value)}
              error={errors.role}
            />
          )}
        </div>
        {!user && <RoleHelp role={draft.role} />}
        {!user && (
          <PasswordFields
            password={password}
            confirm={confirm}
            errors={{ password: errors.password, confirm: errors.confirm }}
            onChange={(p, c) => {
              setPassword(p);
              setConfirm(c);
              setErrors((e) => ({ ...e, password: undefined, confirm: undefined }));
            }}
          />
        )}
      </form>
    </Modal>
  );
}

/** Activate a signup request and choose its role: PATCH /users/:id {isActive:true, role}. */
export function ApproveModal({ user, onClose, onSaved }: { user: UserRow | null; onClose: () => void; onSaved: () => void }) {
  const [role, setRole] = useState('SERVICE_ADVISOR');
  useEffect(() => {
    if (user) setRole(ROLES.includes(user.role as RoleName) ? user.role : 'SERVICE_ADVISOR');
  }, [user]);

  const approve = useMutation(
    (u: UserRow, nextRole: string) => api.patch<UserRow>(`/users/${u.id}`, { isActive: true, role: nextRole }),
    { success: (u) => `${u.name} can now sign in as ${roleLabel(u.role)}`, onSuccess: onSaved },
  );

  return (
    <Modal
      open={user !== null}
      onClose={onClose}
      title="Approve access request"
      description={user ? `${user.name} · ${user.email}` : undefined}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button variant="success" icon={UserCheck} loading={approve.loading} onClick={() => user && void approve.run(user, role)}>
            Approve & activate
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <p className="text-sm text-slate-600">Choose what this person can do. They can sign in with the password they chose when signing up.</p>
        <Select label="Role" required options={ROLE_OPTIONS} value={role} onChange={(e) => setRole(e.target.value)} />
        <RoleHelp role={role} />
      </div>
    </Modal>
  );
}

function AccessList({ title, groups, tone }: { title: string; groups: PermissionGroup[]; tone: 'gain' | 'lose' }) {
  if (groups.length === 0) return null;
  const Icon = tone === 'gain' ? Plus : Minus;
  return (
    <div>
      <p className={`mb-1.5 text-xs font-semibold uppercase tracking-wide ${tone === 'gain' ? 'text-emerald-700' : 'text-rose-700'}`}>{title}</p>
      <ul className="space-y-1 text-sm text-slate-700">
        {groups.map((g) => (
          <li key={g.group} className="flex gap-2">
            <Icon className={`mt-0.5 h-4 w-4 shrink-0 ${tone === 'gain' ? 'text-emerald-600' : 'text-rose-600'}`} aria-hidden />
            <span>
              <span className="font-medium">{g.label}</span>
              <span className="text-slate-500"> · {g.items.map((i) => i.label).join(', ')}</span>
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** What the user gains and loses with the new role, from GET /auth/permissions. */
function AccessPreview({ from, to }: { from: string; to: string }) {
  const { data, loading, error } = useQuery<PermissionsResponse>('/auth/permissions');
  if (loading && !data) return <Skeleton className="h-16 w-full" />;
  if (error || !data) return <RoleHelp role={to} />;
  const { gained, lost } = accessChange(data.permissions, data.roles, from, to);
  return (
    <div className="space-y-3 rounded-xl bg-slate-50 p-3 ring-1 ring-slate-200/70">
      <p className="text-xs leading-relaxed text-slate-600">{ROLE_INFO[to as RoleName]?.description}</p>
      <AccessList title="Gains access to" groups={gained} tone="gain" />
      <AccessList title="Loses access to" groups={lost} tone="lose" />
      {gained.length === 0 && lost.length === 0 && <p className="text-xs text-slate-500">Access stays the same.</p>}
    </div>
  );
}

/**
 * Change an approved account's role with a reason: PATCH /users/:id/role.
 * The role decides what the user can access; the reason goes to the activity log.
 */
export function ChangeRoleModal({ user, onClose, onSaved }: { user: UserRow | null; onClose: () => void; onSaved: () => void }) {
  const [role, setRole] = useState('');
  const [reason, setReason] = useState('');
  const [errors, setErrors] = useState<{ role?: string; reason?: string }>({});

  useEffect(() => {
    setRole('');
    setReason('');
    setErrors({});
  }, [user]);

  const change = useMutation(
    (u: UserRow, nextRole: string, why: string) => api.patch<UserRow>(`/users/${u.id}/role`, { role: nextRole, reason: why.trim() }),
    { success: (u) => `${u.name} is now ${roleLabel(u.role)} and has been signed out to apply the new access`, onSuccess: onSaved },
  );

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!user) return;
    const found = validateRoleChange(user.role, role, reason);
    setErrors(found);
    if (found.role || found.reason) return;
    await change.run(user, role, reason);
  };

  const options = ROLE_OPTIONS.filter((o) => o.value !== user?.role);
  const demotingAdmin = user?.role === 'ADMIN' && role !== '' && role !== 'ADMIN';
  const promotingToAdmin = role === 'ADMIN';

  return (
    <Modal
      open={user !== null}
      onClose={onClose}
      title="Change role"
      description={user ? `${user.name} · ${user.email}` : undefined}
      size="lg"
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" form="change-role-form" icon={ShieldCheck} loading={change.loading}>
            Change role
          </Button>
        </>
      }
    >
      {user && (
        <form id="change-role-form" onSubmit={submit} className="space-y-5" noValidate>
          <div className="grid grid-cols-1 items-start gap-4 sm:grid-cols-[auto_auto_1fr]">
            <Field label="Current role">
              <div className="flex h-10 items-center">
                <Badge tone={statusTone(user.role)}>{roleLabel(user.role)}</Badge>
              </div>
            </Field>
            <ArrowRight className="mt-9 hidden h-4 w-4 text-slate-400 sm:block" aria-hidden />
            <Select
              label="New role"
              required
              placeholder="Choose a role"
              options={options}
              value={role}
              onChange={(e) => {
                setRole(e.target.value);
                setErrors((x) => ({ ...x, role: undefined }));
              }}
              error={errors.role}
            />
          </div>

          {role && <AccessPreview from={user.role} to={role} />}

          <Textarea
            label="Reason for the change"
            required
            rows={3}
            maxLength={ROLE_REASON_MAX}
            placeholder="e.g. Moved from the front desk to the accounts team from 1 January"
            value={reason}
            onChange={(e) => {
              setReason(e.target.value);
              setErrors((x) => ({ ...x, reason: undefined }));
            }}
            error={errors.reason}
            hint={`Recorded in the activity log. ${reason.trim().length}/${ROLE_REASON_MAX}`}
          />

          {(demotingAdmin || promotingToAdmin) && (
            <div className="flex gap-2 rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
              <p>
                {promotingToAdmin
                  ? 'Administrators have full control, including staff accounts, roles and settings.'
                  : 'They lose administrator access. At least one other active administrator must remain.'}
              </p>
            </div>
          )}
          <p className="text-xs text-slate-500">The change applies immediately and signs {user.name} out of every session.</p>
        </form>
      )}
    </Modal>
  );
}

/** Set a new password for another user: POST /users/:id/reset-password. */
export function ResetPasswordModal({ user, onClose, onSaved }: { user: UserRow | null; onClose: () => void; onSaved: () => void }) {
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [errors, setErrors] = useState<{ password?: string; confirm?: string }>({});

  useEffect(() => {
    setPassword('');
    setConfirm('');
    setErrors({});
  }, [user]);

  const reset = useMutation(
    (u: UserRow, next: string) => api.post<{ message: string }>(`/users/${u.id}/reset-password`, { password: next }),
    { success: 'Password reset — the user has been signed out everywhere', onSuccess: onSaved },
  );

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!user) return;
    const found = validatePassword(password, confirm);
    setErrors(found);
    if (found.password || found.confirm) return;
    await reset.run(user, password);
  };

  return (
    <Modal
      open={user !== null}
      onClose={onClose}
      title="Reset password"
      description={user ? `${user.name} · ${user.email}` : undefined}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" form="reset-password-form" icon={KeyRound} loading={reset.loading}>
            Reset password
          </Button>
        </>
      }
    >
      <form id="reset-password-form" onSubmit={submit} className="space-y-4" noValidate>
        <p className="text-sm text-slate-600">The new password replaces the old one and signs the user out of every session.</p>
        <PasswordFields
          label="New password"
          password={password}
          confirm={confirm}
          errors={errors}
          onChange={(p, c) => {
            setPassword(p);
            setConfirm(c);
            setErrors({});
          }}
        />
      </form>
    </Modal>
  );
}
