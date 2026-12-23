import { useState } from 'react';
import { Link } from 'react-router-dom';
import { KeyRound, Pencil, ShieldCheck, Trash2, UserCheck, UserCog, UserPlus, UserRoundCheck, UserX } from 'lucide-react';
import {
  Avatar,
  Badge,
  Button,
  DataTable,
  FilterBar,
  IconButton,
  PageHeader,
  SearchInput,
  Select,
  useConfirm,
  type Column,
} from '../../components/ui';
import { useAuth } from '../../auth/AuthContext';
import { api } from '../../lib/api';
import { useList, useMutation } from '../../lib/hooks';
import { date, relative, statusTone } from '../../lib/format';
import { ApproveModal, ChangeRoleModal, ResetPasswordModal, UserFormModal } from './components/UserModals';
import { ROLE_INFO, ROLES, roleLabel } from './permissionGroups';
import { accountState, type UserRow } from './types';
import { userActions } from './userRules';

const STATE_BADGE = {
  active: { tone: 'green', label: 'Active' },
  pending: { tone: 'amber', label: 'Awaiting approval' },
  disabled: { tone: 'gray', label: 'Deactivated' },
} as const;

export default function UsersPage() {
  const { user: me, can } = useAuth();
  const confirm = useConfirm();
  const [role, setRole] = useState('');
  const [active, setActive] = useState('');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [form, setForm] = useState<{ user: UserRow | null } | null>(null);
  const [approving, setApproving] = useState<UserRow | null>(null);
  const [resetting, setResetting] = useState<UserRow | null>(null);
  const [changingRole, setChangingRole] = useState<UserRow | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const list = useList<UserRow>('/users', {
    page,
    limit: 15,
    role: role || undefined,
    isActive: active || undefined,
    search: search || undefined,
  });
  // Inactive accounts that never signed in are signup requests waiting for an administrator.
  const inactive = useList<UserRow>('/users', { isActive: false, limit: 100 });
  const pending = inactive.rows.filter((u) => accountState(u) === 'pending');

  const reloadAll = () => {
    list.reload();
    inactive.reload();
  };

  const setStatus = useMutation((u: UserRow, isActive: boolean) => api.patch<UserRow>(`/users/${u.id}`, { isActive }), {
    success: (u) => (u.isActive ? `${u.name} reactivated` : `${u.name} deactivated and signed out`),
    onSuccess: reloadAll,
  });
  const remove = useMutation((u: UserRow) => api.del<UserRow>(`/users/${u.id}`), {
    success: (u) => `${u.name}’s account deleted`,
    onSuccess: reloadAll,
  });

  const withBusy = async (id: string, fn: () => Promise<unknown>) => {
    setBusyId(id);
    try {
      await fn();
    } finally {
      setBusyId(null);
    }
  };

  const onDeactivate = async (u: UserRow) => {
    const ok = await confirm({
      title: `Deactivate ${u.name}?`,
      message: 'They are signed out immediately and cannot sign in until an administrator reactivates the account.',
      confirmLabel: 'Deactivate',
      tone: 'danger',
    });
    if (ok) await withBusy(u.id, () => setStatus.run(u, false));
  };

  const onDelete = async (u: UserRow) => {
    const pendingRequest = accountState(u) === 'pending';
    const ok = await confirm({
      title: pendingRequest ? `Decline ${u.name}’s request?` : `Delete ${u.name}’s account?`,
      message: pendingRequest
        ? 'The signup request is removed. They can sign up again later.'
        : 'The account is removed permanently. Records they worked on are kept, without their name. Deactivate instead if they may return.',
      confirmLabel: pendingRequest ? 'Decline request' : 'Delete account',
      tone: 'danger',
    });
    if (ok) await withBusy(u.id, () => remove.run(u));
  };

  const columns: Column<UserRow>[] = [
    {
      key: 'name',
      header: 'User',
      render: (u) => (
        <div className="flex items-center gap-3">
          <Avatar name={u.name} />
          <div className="min-w-0">
            <p className="flex items-center gap-2 font-medium text-slate-900">
              {u.name}
              {u.id === me?.id && <Badge tone="orange">You</Badge>}
            </p>
            <p className="text-xs text-slate-500">{u.email}</p>
          </div>
        </div>
      ),
    },
    { key: 'phone', header: 'Phone', render: (u) => u.phone || <span className="text-slate-400">—</span> },
    { key: 'role', header: 'Role', render: (u) => <Badge tone={statusTone(u.role)}>{roleLabel(u.role)}</Badge> },
    {
      key: 'state',
      header: 'Status',
      render: (u) => {
        const s = STATE_BADGE[accountState(u)];
        return (
          <Badge tone={s.tone} dot>
            {s.label}
          </Badge>
        );
      },
    },
    {
      key: 'mechanic',
      header: 'Technician profile',
      render: (u) =>
        u.mechanic ? (
          can('staff.read') ? (
            <Link to={`/mechanics/${u.mechanic.id}`} className="font-medium text-brand-600 hover:text-brand-700">
              {u.mechanic.name}
            </Link>
          ) : (
            u.mechanic.name
          )
        ) : (
          <span className="text-slate-400">—</span>
        ),
    },
    {
      key: 'lastLoginAt',
      header: 'Last sign-in',
      render: (u) =>
        u.lastLoginAt ? <span title={date(u.lastLoginAt)}>{relative(u.lastLoginAt)}</span> : <span className="text-slate-400">Never</span>,
    },
    { key: 'createdAt', header: 'Created', render: (u) => date(u.createdAt) },
    {
      key: 'actions',
      header: '',
      align: 'right',
      render: (u) => {
        const a = userActions(u, me?.id);
        const disabled = busyId !== null;
        return (
          <div className="flex items-center justify-end gap-1">
            {a.approve && (
              <Button size="sm" variant="success" icon={UserCheck} disabled={disabled} onClick={() => setApproving(u)}>
                Approve
              </Button>
            )}
            {a.reactivate && (
              <Button
                size="sm"
                variant="outline"
                icon={UserRoundCheck}
                loading={busyId === u.id && setStatus.loading}
                disabled={disabled}
                onClick={() => void withBusy(u.id, () => setStatus.run(u, true))}
              >
                Reactivate
              </Button>
            )}
            {a.edit && <IconButton size="sm" icon={Pencil} label={`Edit ${u.name}`} disabled={disabled} onClick={() => setForm({ user: u })} />}
            {a.changeRole && me?.role === 'ADMIN' && (
              <IconButton size="sm" icon={ShieldCheck} label={`Change ${u.name}’s role`} disabled={disabled} onClick={() => setChangingRole(u)} />
            )}
            {a.resetPassword && (
              <IconButton size="sm" icon={KeyRound} label={`Reset ${u.name}’s password`} disabled={disabled} onClick={() => setResetting(u)} />
            )}
            {a.deactivate && (
              <IconButton size="sm" icon={UserX} label={`Deactivate ${u.name}`} disabled={disabled} onClick={() => void onDeactivate(u)} />
            )}
            {a.remove && (
              <IconButton
                size="sm"
                icon={Trash2}
                label={accountState(u) === 'pending' ? `Decline ${u.name}’s request` : `Delete ${u.name}`}
                disabled={disabled}
                className="hover:bg-rose-50 hover:text-rose-600"
                onClick={() => void onDelete(u)}
              />
            )}
          </div>
        );
      },
    },
  ];

  const filtered = Boolean(role || active || search);

  return (
    <div className="animate-fade-in space-y-6 p-4 sm:p-6 lg:p-8">
      <PageHeader
        title="Users"
        subtitle="Staff sign-in accounts: approve access requests, assign roles, reset passwords and deactivate leavers."
        icon={UserCog}
        actions={
          <Button icon={UserPlus} onClick={() => setForm({ user: null })}>
            Add user
          </Button>
        }
      />

      {pending.length > 0 && (
        <section className="overflow-hidden rounded-2xl border border-amber-200 bg-amber-50/50 shadow-sm" aria-labelledby="access-requests">
          <header className="border-b border-amber-100 px-5 py-4">
            <h2 id="access-requests" className="text-base font-semibold text-slate-900">
              Access requests ({pending.length})
            </h2>
            <p className="mt-0.5 text-sm text-slate-600">New sign-ups wait here until an administrator approves them and assigns a role.</p>
          </header>
          <ul className="divide-y divide-amber-100">
            {pending.map((u) => (
              <li key={u.id} className="flex flex-col gap-3 px-5 py-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex min-w-0 items-center gap-3">
                  <Avatar name={u.name} />
                  <div className="min-w-0">
                    <p className="truncate font-medium text-slate-900">{u.name}</p>
                    <p className="truncate text-xs text-slate-500">
                      {u.email}
                      {u.phone ? ` · ${u.phone}` : ''} · requested {relative(u.createdAt)}
                    </p>
                  </div>
                </div>
                <div className="flex shrink-0 gap-2">
                  <Button size="sm" variant="success" icon={UserCheck} disabled={busyId !== null} onClick={() => setApproving(u)}>
                    Approve
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    loading={busyId === u.id && remove.loading}
                    disabled={busyId !== null}
                    onClick={() => void onDelete(u)}
                  >
                    Decline
                  </Button>
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}

      <div className="space-y-4">
        <FilterBar>
          <SearchInput
            value={search}
            onChange={(v) => {
              setSearch(v);
              setPage(1);
            }}
            placeholder="Search name or e-mail…"
          />
          <Select
            aria-label="Filter by role"
            placeholder="All roles"
            options={ROLES.map((r) => ({ value: r, label: ROLE_INFO[r].label }))}
            value={role}
            onChange={(e) => {
              setRole(e.target.value);
              setPage(1);
            }}
            containerClassName="sm:w-48"
          />
          <Select
            aria-label="Filter by status"
            placeholder="Any status"
            options={[
              { value: 'true', label: 'Active' },
              { value: 'false', label: 'Inactive' },
            ]}
            value={active}
            onChange={(e) => {
              setActive(e.target.value);
              setPage(1);
            }}
            containerClassName="sm:w-40"
          />
        </FilterBar>

        <DataTable
          columns={columns}
          rows={list.rows}
          loading={list.loading}
          error={list.error}
          onRetry={list.reload}
          rowKey={(u) => u.id}
          meta={list.meta}
          onPageChange={setPage}
          empty={{
            title: filtered ? 'No users match' : 'No users yet',
            description: filtered ? 'Try another role, status or search term.' : 'Add the first staff account to get started.',
          }}
        />
      </div>

      <UserFormModal
        open={form !== null}
        user={form?.user ?? null}
        isSelf={Boolean(form?.user && form.user.id === me?.id)}
        onClose={() => setForm(null)}
        onSaved={() => {
          setForm(null);
          reloadAll();
        }}
      />
      <ApproveModal
        user={approving}
        onClose={() => setApproving(null)}
        onSaved={() => {
          setApproving(null);
          reloadAll();
        }}
      />
      <ChangeRoleModal
        user={changingRole}
        onClose={() => setChangingRole(null)}
        onSaved={() => {
          setChangingRole(null);
          reloadAll();
        }}
      />
      <ResetPasswordModal user={resetting} onClose={() => setResetting(null)} onSaved={() => setResetting(null)} />
    </div>
  );
}
