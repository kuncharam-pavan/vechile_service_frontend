import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { CheckCircle2, Clock, IndianRupee, KeyRound, Mail, Pencil, Phone, Power, Trash2, Wrench } from 'lucide-react';
import {
  Avatar,
  Badge,
  Button,
  Card,
  DescriptionList,
  EmptyState,
  ErrorState,
  LoadingBlock,
  PageHeader,
  StatCard,
  StatusBadge,
  cx,
  useConfirm,
} from '../../components/ui';
import { useAuth } from '../../auth/AuthContext';
import { api } from '../../lib/api';
import { useMutation, useQuery } from '../../lib/hooks';
import { date, dateTime, money, num, relative } from '../../lib/format';
import { PriorityBadge } from '../jobs/components/badges';
import { AvailabilityToggle } from './components/AvailabilityToggle';
import { MechanicFormModal } from './components/MechanicFormModal';
import type { MechanicDetail, MechanicRow } from './types';
import { workloadLabel } from './utils';

export default function MechanicDetailPage() {
  const { id = '' } = useParams();
  const navigate = useNavigate();
  const { can, user } = useAuth();
  const confirm = useConfirm();
  const [editing, setEditing] = useState(false);
  const { data: mechanic, loading, error, reload, setData } = useQuery<MechanicDetail>(id ? `/mechanics/${id}` : null);

  // PATCH returns the bare mechanic; keep the jobs and stats already loaded.
  const merge = (updated: MechanicRow) => {
    if (mechanic) setData({ ...mechanic, ...updated });
  };

  const setActive = useMutation((isActive: boolean) => api.patch<MechanicRow>(`/mechanics/${id}`, { isActive }), {
    success: (m) => `${m.name} marked ${m.isActive ? 'active' : 'inactive'}`,
    onSuccess: merge,
  });
  const remove = useMutation(() => api.del<{ id: string }>(`/mechanics/${id}`), {
    success: 'Technician removed',
    onSuccess: () => navigate('/mechanics', { replace: true }),
  });

  const page = 'animate-fade-in space-y-6 p-4 sm:p-6 lg:p-8';
  if (loading && !mechanic) {
    return (
      <div className={page}>
        <LoadingBlock label="Loading technician…" />
      </div>
    );
  }
  if (!mechanic) {
    return (
      <div className={page}>
        <PageHeader title="Mechanic" icon={Wrench} breadcrumbs={[{ label: 'Mechanics', to: '/mechanics' }, { label: 'Not found' }]} />
        <Card>
          <ErrorState error={error ?? 'Technician not found'} onRetry={reload} />
        </Card>
      </div>
    );
  }

  const jobs = mechanic.serviceOrders ?? [];
  const stats = mechanic.stats;
  const canWrite = can('staff.write');
  const canJobs = can('jobs.read');
  // The API reports labour billed as 0 to other roles without billing.read; technicians still see their own.
  const showLabourBilled = can('billing.read') || (!!user?.mechanic && user.mechanic.id === mechanic.id);
  const hasHistory = stats.completedJobs > 0 || jobs.length > 0;
  const now = Date.now();

  const onToggleActive = async () => {
    if (mechanic.isActive) {
      const ok = await confirm({
        title: `Mark ${mechanic.name} inactive?`,
        message:
          jobs.length > 0
            ? `${mechanic.name} still has ${workloadLabel(jobs.length)}. Reassign them from the job cards — inactive technicians cannot be assigned new work.`
            : 'Inactive technicians are hidden from assignment and cannot be marked available. Their job history is kept.',
        confirmLabel: 'Mark inactive',
      });
      if (!ok) return;
    }
    await setActive.run(!mechanic.isActive);
  };

  const onDelete = async () => {
    const ok = await confirm({
      title: `Remove ${mechanic.name}?`,
      message: 'This permanently removes the technician profile. Technicians with job history cannot be removed — mark them inactive instead.',
      confirmLabel: 'Remove technician',
    });
    if (ok) await remove.run();
  };

  return (
    <div className={page}>
      <PageHeader
        title={mechanic.name}
        subtitle={[mechanic.specialization || 'General technician', mechanic.skillLevel].filter(Boolean).join(' · ')}
        icon={Wrench}
        breadcrumbs={[{ label: 'Mechanics', to: '/mechanics' }, { label: mechanic.name }]}
        actions={
          <>
            <div className="flex h-10 items-center rounded-xl border border-slate-200 bg-white px-3 shadow-sm">
              <AvailabilityToggle mechanic={mechanic} onChanged={merge} />
            </div>
            {canWrite && (
              <>
                <Button variant="outline" icon={Pencil} onClick={() => setEditing(true)}>
                  Edit
                </Button>
                <Button variant="outline" icon={Power} onClick={onToggleActive} loading={setActive.loading}>
                  {mechanic.isActive ? 'Mark inactive' : 'Reactivate'}
                </Button>
                <Button
                  variant="ghost"
                  icon={Trash2}
                  onClick={onDelete}
                  loading={remove.loading}
                  disabled={hasHistory}
                  title={hasHistory ? 'Technicians with job history cannot be removed — mark them inactive instead' : undefined}
                >
                  Remove
                </Button>
              </>
            )}
          </>
        }
      />

      {!mechanic.isActive && (
        <div className="rounded-xl bg-slate-100 px-4 py-3 text-sm text-slate-700 ring-1 ring-slate-200">
          {mechanic.name} is inactive and cannot be assigned to job cards.
        </div>
      )}

      <div className={cx('grid grid-cols-2 gap-4', showLabourBilled ? 'lg:grid-cols-4' : 'lg:grid-cols-3')}>
        <StatCard label="Current jobs" value={num(jobs.length)} icon={Wrench} tone="blue" hint={workloadLabel(jobs.length)} />
        <StatCard label="Jobs completed" value={num(stats.completedJobs)} icon={CheckCircle2} tone="green" />
        <StatCard label="Hours logged" value={num(stats.hoursLogged)} icon={Clock} tone="violet" />
        {showLabourBilled && <StatCard label="Labour billed" value={money(stats.labourBilled)} icon={IndianRupee} tone="orange" />}
      </div>

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
        <Card
          className="xl:col-span-2"
          title="Current jobs"
          subtitle="Job cards approved, in progress, on hold or in quality check."
          actions={
            canJobs ? (
              <Link to={`/jobs?mechanicId=${encodeURIComponent(mechanic.id)}`} className="text-xs font-medium text-brand-600 hover:underline">
                All jobs
              </Link>
            ) : undefined
          }
        >
          {jobs.length === 0 ? (
            <EmptyState
              illustration="tools"
              title="No jobs in hand"
              description={mechanic.isAvailable ? `${mechanic.name} is free for the next job card.` : `${mechanic.name} has no open job cards.`}
            />
          ) : (
            <ul className="divide-y divide-slate-100">
              {jobs.map((j) => {
                const late = j.promisedAt ? new Date(j.promisedAt).getTime() < now : false;
                const body = (
                  <div className="flex flex-col gap-2 py-3 sm:flex-row sm:items-start sm:justify-between">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-sm font-semibold text-slate-900">{j.orderNumber}</span>
                        <StatusBadge status={j.status} />
                        {j.priority && j.priority !== 'NORMAL' && <PriorityBadge priority={j.priority} />}
                      </div>
                      {j.vehicle && (
                        <p className="mt-1 text-sm text-slate-700">
                          <span className="font-mono font-medium">{j.vehicle.registrationNumber}</span> · {j.vehicle.brand} {j.vehicle.model}
                        </p>
                      )}
                      <p className="truncate text-sm text-slate-500">{j.complaint}</p>
                    </div>
                    <div className="shrink-0 text-xs sm:text-right">
                      <p className="text-slate-500">Opened {relative(j.createdAt)}</p>
                      {j.promisedAt && (
                        <p className={cx('mt-0.5', late ? 'font-semibold text-rose-600' : 'text-slate-500')}>
                          {late ? 'Overdue · ' : 'Promised '}
                          {dateTime(j.promisedAt)}
                        </p>
                      )}
                    </div>
                  </div>
                );
                return (
                  <li key={j.id}>
                    {canJobs ? (
                      <Link to={`/jobs/${j.id}`} className="-mx-2 block rounded-lg px-2 transition hover:bg-slate-50">
                        {body}
                      </Link>
                    ) : (
                      body
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </Card>

        <Card title="Profile">
          <div className="mb-5 flex items-center gap-3">
            <Avatar name={mechanic.name} size="lg" />
            <div className="min-w-0">
              <p className="truncate font-semibold text-slate-900">{mechanic.name}</p>
              <div className="mt-1 flex flex-wrap gap-1.5">
                <Badge tone={mechanic.isActive ? 'green' : 'gray'}>{mechanic.isActive ? 'Active' : 'Inactive'}</Badge>
                {mechanic.skillLevel && <Badge tone="violet">{mechanic.skillLevel}</Badge>}
              </div>
            </div>
          </div>
          <DescriptionList
            columns={1}
            items={[
              {
                label: 'Phone',
                value: (
                  <a href={`tel:${mechanic.phone}`} className="inline-flex items-center gap-1.5 hover:text-brand-600">
                    <Phone size={13} aria-hidden /> {mechanic.phone}
                  </a>
                ),
              },
              {
                label: 'Email',
                value: mechanic.email ? (
                  <a href={`mailto:${mechanic.email}`} className="inline-flex items-center gap-1.5 break-all hover:text-brand-600">
                    <Mail size={13} aria-hidden /> {mechanic.email}
                  </a>
                ) : (
                  '—'
                ),
              },
              { label: 'Specialization', value: mechanic.specialization || 'General' },
              { label: 'Hourly rate', value: `${money(mechanic.hourlyRate)} / hour` },
              { label: 'Joined', value: mechanic.joinedAt ? date(mechanic.joinedAt) : '—' },
              {
                label: 'Workshop login',
                value: mechanic.user ? (
                  <span className="inline-flex items-center gap-1.5">
                    <KeyRound size={13} className="text-emerald-600" aria-hidden />
                    {can('users.manage') ? (
                      <Link to="/users" className="break-all hover:text-brand-600">
                        {mechanic.user.email}
                      </Link>
                    ) : (
                      <span className="break-all">{mechanic.user.email}</span>
                    )}
                  </span>
                ) : (
                  'Not linked'
                ),
              },
              { label: 'Added', value: date(mechanic.createdAt) },
            ]}
          />
        </Card>
      </div>

      <MechanicFormModal
        open={editing}
        onClose={() => setEditing(false)}
        mechanic={mechanic}
        onSaved={() => {
          setEditing(false);
          reload();
        }}
      />
    </div>
  );
}
