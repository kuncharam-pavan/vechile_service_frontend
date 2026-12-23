import { useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Briefcase, KeyRound, Pencil, Plus, Trash2, UserCheck, Users, Wrench } from 'lucide-react';
import {
  Avatar,
  Badge,
  Button,
  Card,
  DataTable,
  FilterBar,
  IconButton,
  PageHeader,
  SearchInput,
  Select,
  StatCard,
  cx,
  useConfirm,
  type Column,
} from '../../components/ui';
import { useAuth } from '../../auth/AuthContext';
import { api } from '../../lib/api';
import { useList, useMutation } from '../../lib/hooks';
import { money, num } from '../../lib/format';
import { AvailabilityToggle } from './components/AvailabilityToggle';
import { MechanicFormModal } from './components/MechanicFormModal';
import type { MechanicRow } from './types';
import { summariseTeam, workloadLabel, workloadPercent, workloadTone } from './utils';

const BAR_TONE = { green: 'bg-emerald-500', blue: 'bg-sky-500', amber: 'bg-amber-500' } as const;

export default function MechanicsPage() {
  const navigate = useNavigate();
  const { can } = useAuth();
  const confirm = useConfirm();
  const [params, setParams] = useSearchParams();
  const [editing, setEditing] = useState<MechanicRow | 'new' | null>(null);

  const search = params.get('search') ?? '';
  const available = params.get('available') ?? '';
  const status = params.get('status') ?? '';
  const page = Math.max(1, Number(params.get('page')) || 1);

  const update = (patch: Record<string, string>) => {
    const next = new URLSearchParams(params);
    for (const [key, value] of Object.entries(patch)) {
      if (value) next.set(key, value);
      else next.delete(key);
    }
    if (!('page' in patch)) next.delete('page');
    setParams(next, { replace: true });
  };

  const list = useList<MechanicRow>('/mechanics', {
    page,
    limit: 20,
    search: search || undefined,
    isAvailable: available || undefined,
    isActive: status || undefined,
  });
  const team = useList<MechanicRow>('/mechanics', { isActive: true, limit: 100 });
  const summary = useMemo(() => summariseTeam(team.rows), [team.rows]);
  const busiest = useMemo(
    () => Math.max(1, ...team.rows.map((m) => m.activeJobs ?? 0), ...list.rows.map((m) => m.activeJobs ?? 0)),
    [team.rows, list.rows],
  );

  const refresh = () => {
    list.reload();
    team.reload();
  };

  const remove = useMutation((id: string) => api.del<{ id: string }>(`/mechanics/${id}`), {
    success: 'Technician removed',
    onSuccess: refresh,
  });

  const canWrite = can('staff.write');

  const columns: Column<MechanicRow>[] = [
    {
      key: 'name',
      header: 'Technician',
      render: (m) => (
        <div className="flex min-w-0 items-center gap-3">
          <Avatar name={m.name} />
          <div className="min-w-0">
            <p className={cx('truncate font-medium', m.isActive ? 'text-slate-900' : 'text-slate-400')}>{m.name}</p>
            <p className="truncate text-xs text-slate-500">{[m.phone, m.email].filter(Boolean).join(' · ')}</p>
          </div>
        </div>
      ),
    },
    {
      key: 'specialization',
      header: 'Specialization',
      render: (m) => (
        <div className="min-w-0">
          <p className="truncate text-slate-700">{m.specialization || 'General'}</p>
          {m.skillLevel && <p className="text-xs text-slate-500">{m.skillLevel}</p>}
        </div>
      ),
    },
    {
      key: 'workload',
      header: 'Workload',
      render: (m) => {
        const tone = workloadTone(m.activeJobs, busiest);
        const pct = workloadPercent(m.activeJobs, busiest);
        return (
          <div className="w-36">
            <p className="text-xs font-medium text-slate-700">{workloadLabel(m.activeJobs)}</p>
            <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-slate-100" aria-hidden>
              <div className={cx('h-full rounded-full', BAR_TONE[tone as keyof typeof BAR_TONE] ?? 'bg-sky-500')} style={{ width: `${pct}%` }} />
            </div>
          </div>
        );
      },
    },
    {
      key: 'rate',
      header: 'Rate',
      align: 'right',
      render: (m) => <span className="whitespace-nowrap tabular-nums text-slate-600">{money(m.hourlyRate)}/hr</span>,
    },
    {
      key: 'login',
      header: 'Login',
      render: (m) =>
        m.user ? (
          <span className="inline-flex max-w-[180px] items-center gap-1 truncate text-xs text-slate-600" title={m.user.email}>
            <KeyRound size={12} className="shrink-0 text-emerald-600" aria-hidden /> {m.user.email}
          </span>
        ) : (
          <span className="text-xs text-slate-400">No login</span>
        ),
    },
    {
      key: 'availability',
      header: 'Availability',
      render: (m) => <AvailabilityToggle mechanic={m} onChanged={refresh} />,
    },
    {
      key: 'status',
      header: 'Status',
      render: (m) => <Badge tone={m.isActive ? 'green' : 'gray'}>{m.isActive ? 'Active' : 'Inactive'}</Badge>,
    },
    ...(canWrite
      ? [
          {
            key: 'actions',
            header: '',
            align: 'right' as const,
            render: (m: MechanicRow) => (
              <div className="flex items-center justify-end gap-1" onClick={(e) => e.stopPropagation()}>
                <IconButton size="sm" icon={Pencil} label={`Edit ${m.name}`} onClick={() => setEditing(m)} />
                <IconButton
                  size="sm"
                  icon={Trash2}
                  label={`Remove ${m.name}`}
                  onClick={async () => {
                    const ok = await confirm({
                      title: `Remove ${m.name}?`,
                      message:
                        'Only technicians without any job history can be removed. Anyone who has worked on job cards must be marked inactive instead, so their records stay intact.',
                      confirmLabel: 'Remove technician',
                    });
                    if (ok) await remove.run(m.id);
                  }}
                />
              </div>
            ),
          },
        ]
      : []),
  ];

  const filtered = Boolean(search || available || status);

  return (
    <div className="animate-fade-in space-y-6 p-4 sm:p-6 lg:p-8">
      <PageHeader
        title="Mechanics"
        subtitle="Workshop team, their workload and who can take the next job."
        icon={Wrench}
        actions={
          canWrite && (
            <Button icon={Plus} onClick={() => setEditing('new')}>
              Add technician
            </Button>
          )
        }
      />

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatCard label="Active technicians" value={team.loading && !team.rows.length ? '…' : num(summary.total)} icon={Users} />
        <StatCard
          label="Available now"
          value={team.loading && !team.rows.length ? '…' : num(summary.available)}
          icon={UserCheck}
          tone="green"
          hint={summary.total ? `${Math.round((summary.available / summary.total) * 100)}% of the team` : undefined}
        />
        <StatCard label="On a job" value={team.loading && !team.rows.length ? '…' : num(summary.busy)} icon={Wrench} tone="blue" />
        <StatCard
          label="Open job cards"
          value={team.loading && !team.rows.length ? '…' : num(summary.activeJobs)}
          icon={Briefcase}
          tone="violet"
          hint={summary.total ? `${(summary.activeJobs / summary.total).toFixed(1)} per technician` : undefined}
        />
      </div>

      <Card padded={false}>
        <div className="border-b border-slate-100 p-4">
          <FilterBar>
            <SearchInput value={search} onChange={(v) => update({ search: v })} placeholder="Search name, phone or specialization…" className="sm:w-80" />
            <Select
              aria-label="Filter by availability"
              placeholder="Any availability"
              options={[
                { value: 'true', label: 'Available' },
                { value: 'false', label: 'Unavailable' },
              ]}
              value={available}
              onChange={(e) => update({ available: e.target.value })}
              className="sm:w-44"
            />
            <Select
              aria-label="Filter by status"
              placeholder="Active & inactive"
              options={[
                { value: 'true', label: 'Active' },
                { value: 'false', label: 'Inactive' },
              ]}
              value={status}
              onChange={(e) => update({ status: e.target.value })}
              className="sm:w-44"
            />
            {filtered && (
              <Button variant="ghost" size="sm" onClick={() => setParams({}, { replace: true })}>
                Clear filters
              </Button>
            )}
          </FilterBar>
        </div>
        <DataTable
          columns={columns}
          rows={list.rows}
          loading={list.loading}
          error={list.error}
          onRetry={list.reload}
          rowKey={(m) => m.id}
          onRowClick={(m) => navigate(`/mechanics/${m.id}`)}
          meta={list.meta}
          onPageChange={(p) => update({ page: p > 1 ? String(p) : '' })}
          empty={{
            title: filtered ? 'No technicians match' : 'No technicians yet',
            description: filtered ? 'Try another search or filter.' : 'Add your workshop technicians so job cards can be assigned to them.',
            action:
              !filtered && canWrite ? (
                <Button icon={Plus} onClick={() => setEditing('new')}>
                  Add technician
                </Button>
              ) : undefined,
          }}
        />
      </Card>

      <MechanicFormModal
        open={editing !== null}
        onClose={() => setEditing(null)}
        mechanic={editing && editing !== 'new' ? editing : undefined}
        onSaved={(m) => {
          const created = editing === 'new';
          setEditing(null);
          if (created) navigate(`/mechanics/${m.id}`);
          else refresh();
        }}
      />
    </div>
  );
}
