import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Activity, ArrowUpRight, X } from 'lucide-react';
import {
  Avatar,
  Badge,
  Button,
  DataTable,
  FilterBar,
  Input,
  PageHeader,
  SearchInput,
  Select,
  type Column,
} from '../../components/ui';
import { useAuth } from '../../auth/AuthContext';
import { useList, useOptions, useQuery } from '../../lib/hooks';
import { dateTime, relative, statusTone } from '../../lib/format';
import { ACTIVITY_ACTIONS, actionLabel, actionTone, activityLink, entityLabel, validateActivityRange } from './activityUtils';
import { roleLabel } from './permissionGroups';
import type { ActivityRow } from './types';

export default function ActivityPage() {
  const { can } = useAuth();
  const [entity, setEntity] = useState('');
  const [action, setAction] = useState('');
  const [userId, setUserId] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);

  const rangeError = validateActivityRange(from, to);
  const entities = useQuery<string[]>('/activity/entities');
  const { options: userOptions } = useOptions('/users', (u: { name: string; role: string }) => `${u.name} · ${roleLabel(u.role)}`);

  const { rows, meta, loading, error, reload } = useList<ActivityRow>(rangeError ? null : '/activity', {
    page,
    limit: 20,
    entity: entity || undefined,
    action: action || undefined,
    userId: userId || undefined,
    from: from || undefined,
    to: to || undefined,
    search: search || undefined,
  });

  const filterBy = (set: (v: string) => void) => (value: string) => {
    set(value);
    setPage(1);
  };
  const filtered = Boolean(entity || action || userId || from || to || search);
  const clearAll = () => {
    setEntity('');
    setAction('');
    setUserId('');
    setFrom('');
    setTo('');
    setSearch('');
    setPage(1);
  };

  const columns: Column<ActivityRow>[] = [
    {
      key: 'createdAt',
      header: 'When',
      render: (a) => (
        <div>
          <p className="text-slate-900">{relative(a.createdAt)}</p>
          <p className="text-xs text-slate-500">{dateTime(a.createdAt)}</p>
        </div>
      ),
    },
    {
      key: 'user',
      header: 'User',
      render: (a) =>
        a.user ? (
          <div className="flex items-center gap-2.5">
            <Avatar name={a.user.name} size="sm" />
            <div>
              <p className="font-medium text-slate-900">{a.user.name}</p>
              {a.user.role && (
                <Badge tone={statusTone(a.user.role)} className="mt-0.5">
                  {roleLabel(a.user.role)}
                </Badge>
              )}
            </div>
          </div>
        ) : (
          <span className="text-slate-500" title="Public action (e.g. signup or password reset) or a deleted account">
            System / public
          </span>
        ),
    },
    { key: 'action', header: 'Action', render: (a) => <Badge tone={actionTone(a.action)}>{actionLabel(a.action)}</Badge> },
    { key: 'entity', header: 'Record', render: (a) => <span className="text-slate-700">{entityLabel(a.entity)}</span> },
    {
      key: 'summary',
      header: 'Summary',
      render: (a) => (
        <p className="max-w-[22rem] truncate text-slate-700 md:max-w-md" title={a.summary}>
          {a.summary}
        </p>
      ),
    },
    {
      key: 'link',
      header: '',
      align: 'right',
      render: (a) => {
        const to = activityLink(a, (p) => can(p));
        return to ? (
          <Link
            to={to}
            className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-medium text-brand-600 hover:bg-brand-50 hover:text-brand-700"
            aria-label={`Open ${entityLabel(a.entity).toLowerCase()}: ${a.summary}`}
          >
            Open <ArrowUpRight size={13} aria-hidden />
          </Link>
        ) : null;
      },
    },
  ];

  return (
    <div className="animate-fade-in space-y-6 p-4 sm:p-6 lg:p-8">
      <PageHeader
        title="Activity log"
        subtitle="Audit trail of who changed what — job cards, billing, inventory, accounts and settings."
        icon={Activity}
      />

      <div className="space-y-4">
        <div className="space-y-3">
          <FilterBar>
            <SearchInput value={search} onChange={filterBy(setSearch)} placeholder="Search summary, user or record id…" />
            <Select
              aria-label="Filter by record type"
              placeholder={entities.loading ? 'Loading record types…' : 'All record types'}
              options={(entities.data ?? []).map((e) => ({ value: e, label: entityLabel(e) }))}
              value={entity}
              onChange={(e) => filterBy(setEntity)(e.target.value)}
              containerClassName="sm:w-48"
            />
            <Select
              aria-label="Filter by action"
              placeholder="All actions"
              options={ACTIVITY_ACTIONS.map((a) => ({ value: a, label: actionLabel(a) }))}
              value={action}
              onChange={(e) => filterBy(setAction)(e.target.value)}
              containerClassName="sm:w-48"
            />
            <Select
              aria-label="Filter by user"
              placeholder="All users"
              options={userOptions}
              value={userId}
              onChange={(e) => filterBy(setUserId)(e.target.value)}
              containerClassName="sm:w-56"
            />
          </FilterBar>
          <FilterBar>
            <label className="flex items-center gap-2 text-sm text-slate-500">
              <span className="w-10 shrink-0 sm:w-auto">From</span>
              <Input type="date" value={from} max={to || undefined} onChange={(e) => filterBy(setFrom)(e.target.value)} />
            </label>
            <label className="flex items-center gap-2 text-sm text-slate-500">
              <span className="w-10 shrink-0 sm:w-auto">To</span>
              <Input type="date" value={to} min={from || undefined} onChange={(e) => filterBy(setTo)(e.target.value)} />
            </label>
            {filtered && (
              <Button variant="ghost" size="sm" icon={X} onClick={clearAll}>
                Clear filters
              </Button>
            )}
            {rangeError && (
              <p className="text-sm font-medium text-rose-600" role="alert">
                {rangeError}
              </p>
            )}
          </FilterBar>
          {entities.error && (
            <p className="text-xs text-rose-600" role="alert">
              Record types could not be loaded: {entities.error.message}
            </p>
          )}
        </div>

        <DataTable
          columns={columns}
          rows={rangeError ? [] : rows}
          loading={!rangeError && loading}
          error={rangeError ? null : error}
          onRetry={reload}
          rowKey={(a) => a.id}
          meta={rangeError ? undefined : meta}
          onPageChange={setPage}
          empty={{
            title: rangeError ? 'Fix the date range' : filtered ? 'No activity matches' : 'No activity recorded yet',
            description: rangeError
              ? rangeError
              : filtered
                ? 'Try other filters or a wider date range.'
                : 'Changes made by staff are recorded here automatically.',
          }}
        />
      </div>
    </div>
  );
}
