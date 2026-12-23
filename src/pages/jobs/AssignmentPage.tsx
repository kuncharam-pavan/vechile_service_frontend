import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AlarmClock, HardHat, RefreshCw, UserCheck, UserRoundX, Users, X } from 'lucide-react';
import { useList } from '../../lib/hooks';
import { dateTime, relative } from '../../lib/format';
import {
  Avatar,
  Badge,
  Button,
  Card,
  DataTable,
  EmptyState,
  ErrorState,
  PageHeader,
  Skeleton,
  StatCard,
  StatusBadge,
  Tabs,
  cx,
  type Column,
} from '../../components/ui';
import { PlateBadge } from '../vehicles/components/PlateBadge';
import type { JobRow, MechanicRef } from './types';
import { ASSIGNABLE_STATUSES, byUrgency, overdueLabel } from './utils';
import { useAllPages } from './hooks';
import { PriorityBadge } from './components/badges';
import { AssignTechnicianModal } from './components/AssignTechnicianModal';

type View = 'unassigned' | 'assigned' | 'all';

export default function AssignmentPage() {
  const navigate = useNavigate();
  const [view, setView] = useState<View>('unassigned');
  const [technician, setTechnician] = useState<MechanicRef | null>(null);
  const [assigning, setAssigning] = useState<JobRow | null>(null);

  const mechanics = useList<MechanicRef>('/mechanics', { isActive: true, limit: 100 });
  const jobs = useAllPages<JobRow>('/service-orders', { status: ASSIGNABLE_STATUSES.join(',') }, 5);

  const reload = () => {
    mechanics.reload();
    jobs.reload();
  };

  const sorted = useMemo(() => [...jobs.rows].sort(byUrgency), [jobs.rows]);
  const unassigned = sorted.filter((j) => !j.mechanicId);
  const assigned = sorted.filter((j) => j.mechanicId);
  const openByTechnician = useMemo(() => {
    const m = new Map<string, number>();
    for (const j of jobs.rows) if (j.mechanicId) m.set(j.mechanicId, (m.get(j.mechanicId) ?? 0) + 1);
    return m;
  }, [jobs.rows]);
  const busiest = Math.max(1, ...mechanics.rows.map((m) => openByTechnician.get(m.id) ?? 0));
  const available = mechanics.rows.filter((m) => m.isAvailable !== false);
  const overdueUnassigned = unassigned.filter((j) => overdueLabel(j.promisedAt, j.status)).length;

  const rows = technician
    ? assigned.filter((j) => j.mechanicId === technician.id)
    : view === 'unassigned'
      ? unassigned
      : view === 'assigned'
        ? assigned
        : sorted;

  const columns: Column<JobRow>[] = [
    {
      key: 'orderNumber',
      header: 'Job card',
      render: (j) => (
        <div>
          <p className="font-mono text-sm font-medium text-slate-900">{j.orderNumber}</p>
          <p className="text-xs text-slate-500">Opened {relative(j.createdAt)}</p>
        </div>
      ),
    },
    {
      key: 'vehicle',
      header: 'Vehicle',
      render: (j) =>
        j.vehicle ? (
          <div>
            <PlateBadge value={j.vehicle.registrationNumber} />
            <p className="mt-1 max-w-[200px] truncate text-xs text-slate-500" title={j.complaint}>
              {j.vehicle.brand} {j.vehicle.model} · {j.complaint}
            </p>
          </div>
        ) : (
          '—'
        ),
    },
    { key: 'status', header: 'Status', render: (j) => <StatusBadge status={j.status} /> },
    { key: 'priority', header: 'Priority', render: (j) => <PriorityBadge priority={j.priority} /> },
    {
      key: 'promisedAt',
      header: 'Promised',
      render: (j) => {
        const overdue = overdueLabel(j.promisedAt, j.status);
        return j.promisedAt ? (
          <span className={overdue ? 'font-medium text-rose-600' : 'text-slate-700'}>
            {dateTime(j.promisedAt)}
            {overdue && <span className="block text-xs">{overdue}</span>}
          </span>
        ) : (
          <span className="text-slate-400">—</span>
        );
      },
    },
    {
      key: 'mechanic',
      header: 'Technician',
      render: (j) => (j.mechanic ? j.mechanic.name : <Badge tone="amber">Unassigned</Badge>),
    },
    {
      key: 'action',
      header: '',
      align: 'right',
      render: (j) => (
        <Button
          size="sm"
          variant={j.mechanicId ? 'outline' : 'primary'}
          icon={UserCheck}
          onClick={(e) => {
            e.stopPropagation();
            setAssigning(j);
          }}
        >
          {j.mechanicId ? 'Reassign' : 'Assign'}
        </Button>
      ),
    },
  ];

  return (
    <div className="animate-fade-in space-y-6 p-4 sm:p-6 lg:p-8">
      <PageHeader
        title="Technician assignment"
        subtitle="Balance the workload: put unassigned jobs in the right hands."
        icon={HardHat}
        breadcrumbs={[{ label: 'Job cards', to: '/jobs' }, { label: 'Assignment' }]}
        actions={
          <Button variant="outline" icon={RefreshCw} loading={jobs.loading && jobs.rows.length > 0} onClick={reload}>
            Refresh
          </Button>
        }
      />

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Unassigned jobs" value={jobs.loading && !jobs.rows.length ? '—' : unassigned.length} icon={UserRoundX} tone="amber" />
        <StatCard
          label="Overdue & unassigned"
          value={jobs.loading && !jobs.rows.length ? '—' : overdueUnassigned}
          icon={AlarmClock}
          tone={overdueUnassigned > 0 ? 'red' : 'gray'}
        />
        <StatCard
          label="Technicians available"
          value={mechanics.loading && !mechanics.rows.length ? '—' : `${available.length} / ${mechanics.rows.length}`}
          icon={Users}
          tone="green"
        />
        <StatCard label="Assigned open jobs" value={jobs.loading && !jobs.rows.length ? '—' : assigned.length} icon={UserCheck} tone="blue" />
      </div>

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
        <Card title="Technician workload" subtitle="Open jobs per technician. Select one to see their jobs." padded={false}>
          {mechanics.error && mechanics.rows.length === 0 ? (
            <ErrorState error={mechanics.error} onRetry={mechanics.reload} />
          ) : mechanics.loading && mechanics.rows.length === 0 ? (
            <div className="space-y-3 p-5">
              {Array.from({ length: 4 }).map((_, i) => (
                <Skeleton key={i} className="h-14 w-full" />
              ))}
            </div>
          ) : mechanics.rows.length === 0 ? (
            <EmptyState illustration="tools" title="No active technicians" description="Add technicians under Mechanics to start assigning jobs." />
          ) : (
            <ul className="divide-y divide-slate-100">
              {mechanics.rows.map((m) => {
                const open = openByTechnician.get(m.id) ?? 0;
                const selected = technician?.id === m.id;
                const unavailable = m.isAvailable === false;
                return (
                  <li key={m.id}>
                    <button
                      type="button"
                      aria-pressed={selected}
                      onClick={() => setTechnician(selected ? null : m)}
                      className={cx(
                        'flex w-full items-center gap-3 px-5 py-3 text-left transition',
                        selected ? 'bg-brand-50/70' : 'hover:bg-slate-50',
                      )}
                    >
                      <Avatar name={m.name} />
                      <span className="min-w-0 flex-1">
                        <span className="flex items-center justify-between gap-2">
                          <span className="truncate text-sm font-medium text-slate-900">{m.name}</span>
                          <Badge tone={unavailable ? 'gray' : 'green'} dot>
                            {unavailable ? 'Unavailable' : 'Available'}
                          </Badge>
                        </span>
                        <span className="block truncate text-xs text-slate-500">
                          {m.specialization ?? 'General technician'}
                          {m.skillLevel ? ` · ${m.skillLevel}` : ''}
                        </span>
                        <span className="mt-1.5 flex items-center gap-2">
                          <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-slate-100" aria-hidden>
                            <span
                              className={cx('block h-full rounded-full', open >= busiest && open > 0 ? 'bg-brand-500' : 'bg-sky-500')}
                              style={{ width: `${(open / busiest) * 100}%` }}
                            />
                          </span>
                          <span className="whitespace-nowrap text-xs tabular-nums text-slate-600">
                            {open} open · {m.activeJobs ?? 0} in work
                          </span>
                        </span>
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </Card>

        <Card padded={false} className="xl:col-span-2">
          <div className="space-y-3 border-b border-slate-100 p-4">
            {technician ? (
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-sm font-medium text-slate-900">Open jobs assigned to {technician.name}</p>
                <Button size="sm" variant="ghost" icon={X} onClick={() => setTechnician(null)}>
                  Show all
                </Button>
              </div>
            ) : (
              <Tabs
                value={view}
                onChange={(v) => setView(v as View)}
                tabs={[
                  { id: 'unassigned', label: 'Unassigned', count: unassigned.length },
                  { id: 'assigned', label: 'Assigned', count: assigned.length },
                  { id: 'all', label: 'All open', count: sorted.length },
                ]}
              />
            )}
            {jobs.truncated && <p className="text-xs text-amber-700">Showing the first 500 open jobs.</p>}
          </div>
          <DataTable
            className="rounded-none border-0 shadow-none"
            columns={columns}
            rows={rows}
            loading={jobs.loading}
            error={jobs.error}
            onRetry={jobs.reload}
            rowKey={(j) => j.id}
            onRowClick={(j) => navigate(`/jobs/${j.id}`)}
            empty={{
              title: technician
                ? `${technician.name} has no open jobs`
                : view === 'unassigned'
                  ? 'Every open job has a technician'
                  : 'No open jobs',
              description: view === 'unassigned' && !technician ? 'New check-ins without a technician will appear here.' : undefined,
            }}
          />
        </Card>
      </div>

      <AssignTechnicianModal job={assigning} onClose={() => setAssigning(null)} onDone={reload} />
    </div>
  );
}
