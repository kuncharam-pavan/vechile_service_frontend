import { Link } from 'react-router-dom';
import { Check, Info, Minus, ShieldCheck } from 'lucide-react';
import { Badge, Card, ErrorState, PageHeader, Skeleton, cx } from '../../components/ui';
import { useAuth } from '../../auth/AuthContext';
import { useList, useQuery } from '../../lib/hooks';
import { num, statusTone } from '../../lib/format';
import { groupPermissions, ROLE_INFO, ROLES, type RoleName } from './permissionGroups';
import type { PermissionsResponse, UserRow } from './types';

/** Number of accounts holding `role` (meta.total of a one-row page). */
function RoleUserCount({ role }: { role: RoleName }) {
  const { meta, loading, error } = useList<UserRow>('/users', { role, limit: 1 });
  if (loading && !meta) return <Skeleton className="h-4 w-16" />;
  if (error || !meta) return null;
  return (
    <Link to="/users" className="text-xs font-medium text-brand-600 hover:text-brand-700">
      {num(meta.total)} account{meta.total === 1 ? '' : 's'}
    </Link>
  );
}

export default function RolesPage() {
  const { user } = useAuth();
  const { data, loading, error, reload } = useQuery<PermissionsResponse>('/auth/permissions');

  const roles = data ? ROLES.filter((r) => r in data.roles) : [];
  const extraRoles = data ? Object.keys(data.roles).filter((r) => !ROLES.includes(r as RoleName)) : [];
  const allRoles: string[] = [...roles, ...extraRoles];
  const groups = data ? groupPermissions(data.permissions) : [];
  const granted = (role: string, perm: string) => Boolean(data?.roles[role]?.includes(perm));

  return (
    <div className="animate-fade-in space-y-6 p-4 sm:p-6 lg:p-8">
      <PageHeader
        title="Roles & permissions"
        subtitle="What each role can see and do across the workshop."
        icon={ShieldCheck}
      />

      <div className="flex items-start gap-3 rounded-2xl border border-sky-200/70 bg-sky-50/70 p-4 text-sm text-sky-900">
        <Info size={18} className="mt-0.5 shrink-0 text-sky-600" aria-hidden />
        <p>
          Roles are defined by the system and enforced by the server on every request, so they can’t be edited here. To
          change what someone can do, give them a different role on the{' '}
          <Link to="/users" className="font-semibold underline decoration-sky-300 underline-offset-2 hover:text-sky-700">
            Users
          </Link>{' '}
          page.
        </p>
      </div>

      {error && !data ? (
        <Card>
          <ErrorState error={error} onRetry={reload} />
        </Card>
      ) : !data ? (
        <div className="space-y-6" aria-busy={loading}>
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4">
            {Array.from({ length: 4 }).map((_, i) => (
              <Skeleton key={i} className="h-40 rounded-2xl" />
            ))}
          </div>
          <Skeleton className="h-96 rounded-2xl" />
        </div>
      ) : (
        <>
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4">
            {allRoles.map((role) => {
              const info = ROLE_INFO[role as RoleName];
              const count = data.roles[role]?.length ?? 0;
              const mine = user?.role === role;
              return (
                <div
                  key={role}
                  className={cx(
                    'flex flex-col rounded-2xl border bg-white p-5 shadow-sm',
                    mine ? 'border-brand-300 ring-2 ring-brand-500/15' : 'border-slate-200/70',
                  )}
                >
                  <div className="flex items-start justify-between gap-2">
                    <Badge tone={statusTone(role)}>{info?.label ?? role}</Badge>
                    {mine && <span className="text-xs font-medium text-brand-600">Your role</span>}
                  </div>
                  <p className="mt-3 flex-1 text-sm leading-relaxed text-slate-600">{info?.description ?? 'Defined by the system.'}</p>
                  <div className="mt-4 flex items-center justify-between gap-2 border-t border-slate-100 pt-3">
                    <span className="text-xs text-slate-500">
                      <span className="font-semibold text-slate-900">{count}</span> of {data.permissions.length} permissions
                    </span>
                    {ROLES.includes(role as RoleName) && <RoleUserCount role={role as RoleName} />}
                  </div>
                </div>
              );
            })}
          </div>

          <Card title="Permission matrix" subtitle="A tick means the role has the permission." padded={false}>
            <div className="scrollbar-thin overflow-x-auto">
              <table className="min-w-full text-sm">
                <caption className="sr-only">Permissions granted to each role</caption>
                <thead className="bg-slate-50/80">
                  <tr>
                    <th scope="col" className="sticky left-0 z-10 bg-slate-50 px-5 py-3 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
                      Permission
                    </th>
                    {allRoles.map((role) => (
                      <th
                        key={role}
                        scope="col"
                        className={cx(
                          'whitespace-nowrap px-4 py-3 text-center text-xs font-semibold uppercase tracking-wide',
                          user?.role === role ? 'text-brand-700' : 'text-slate-500',
                        )}
                      >
                        {ROLE_INFO[role as RoleName]?.label ?? role}
                      </th>
                    ))}
                  </tr>
                </thead>
                {groups.map((g) => (
                  <tbody key={g.group} className="divide-y divide-slate-100 border-t border-slate-200">
                    <tr className="bg-slate-50/40">
                      <th
                        scope="colgroup"
                        colSpan={allRoles.length + 1}
                        className="sticky left-0 px-5 pb-1.5 pt-3 text-left text-xs font-semibold text-slate-900"
                      >
                        {g.label}
                      </th>
                    </tr>
                    {g.items.map((item) => (
                      <tr key={item.key} className="hover:bg-slate-50/60">
                        <th scope="row" className="sticky left-0 z-10 bg-white px-5 py-2.5 text-left font-normal">
                          <span className="text-slate-800">{item.label}</span>
                          <span className="ml-2 font-mono text-[11px] text-slate-400">{item.key}</span>
                        </th>
                        {allRoles.map((role) => {
                          const yes = granted(role, item.key);
                          return (
                            <td key={role} className="px-4 py-2.5 text-center">
                              {yes ? (
                                <span className="inline-flex h-6 w-6 items-center justify-center rounded-full bg-emerald-50 text-emerald-600">
                                  <Check size={14} strokeWidth={2.5} aria-hidden />
                                </span>
                              ) : (
                                <Minus size={14} className="inline text-slate-300" aria-hidden />
                              )}
                              <span className="sr-only">{yes ? 'Granted' : 'Not granted'}</span>
                            </td>
                          );
                        })}
                      </tr>
                    ))}
                  </tbody>
                ))}
              </table>
            </div>
          </Card>
        </>
      )}
    </div>
  );
}
