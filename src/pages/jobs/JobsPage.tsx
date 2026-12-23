import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { CarFront, ClipboardList, Clock, FileClock, KanbanSquare, Plus, Wrench, X } from 'lucide-react';
import { useList, useQuery } from '../../lib/hooks';
import { dateTime, money, relative, titleCase } from '../../lib/format';
import {
  Badge,
  Button,
  Card,
  DataTable,
  FilterBar,
  PageHeader,
  SearchInput,
  Select,
  StatCard,
  StatusBadge,
  Tabs,
  type Column,
} from '../../components/ui';
import { PlateBadge } from '../vehicles/components/PlateBadge';
import type { BoardCounts, JobRow, MechanicRef } from './types';
import {
  countForStatuses,
  JOB_LIST_TABS,
  overdueLabel,
  parsePriority,
  parseStatusList,
  PRIORITIES,
  STATUS_LABEL,
} from './utils';
import { useActor } from './components/useActor';
import { PriorityBadge } from './components/badges';
import { WalkInModal } from './components/WalkInModal';

const PAGE_SIZE = 15;

export default function JobsPage() {
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const { can, isMechanic } = useActor();
  const [walkIn, setWalkIn] = useState(false);

  const tabId = params.get('tab') ?? 'open';
  const explicitStatuses = parseStatusList(params.get('status'));
  const search = params.get('search') ?? '';
  const mechanicId = params.get('mechanicId') ?? '';
  // Filtered by the API (?priority=); an unknown value is ignored rather than sent.
  const priority = parsePriority(params.get('priority'));
  const vehicleId = params.get('vehicleId') ?? '';
  const page = Math.max(1, Number(params.get('page')) || 1);

  const setParam = (updates: Record<string, string | null>, resetPage = true) => {
    const next = new URLSearchParams(params);
    for (const [k, v] of Object.entries(updates)) {
      if (v) next.set(k, v);
      else next.delete(k);
    }
    if (resetPage) next.delete('page');
    setParams(next, { replace: true });
  };

  // "Walk-in job card" links (/jobs?new=1, dashboard quick action) open the check-in form once.
  const canWalkIn = can('jobs.write');
  const wantsNew = params.get('new') === '1';
  useEffect(() => {
    if (!wantsNew) return;
    const next = new URLSearchParams(params);
    next.delete('new');
    setParams(next, { replace: true });
    if (canWalkIn) setWalkIn(true);
  }, [wantsNew, canWalkIn, params, setParams]);

  const tab = JOB_LIST_TABS.find((t) => t.id === tabId) ?? JOB_LIST_TABS[0];
  const statuses = explicitStatuses.length > 0 ? explicitStatuses : tab.statuses;
  const baseQuery = {
    status: statuses.length > 0 ? statuses.join(',') : undefined,
    search: search || undefined,
    mechanicId: mechanicId || undefined,
    vehicleId: vehicleId || undefined,
    priority: priority || undefined,
  };

  const { rows, meta, loading, error, reload } = useList<JobRow>('/service-orders', { ...baseQuery, page, limit: PAGE_SIZE });

  const board = useQuery<BoardCounts>('/service-orders/board');
  const showTechnicianFilter = !isMechanic && can('staff.read');
  const { rows: mechanics } = useList<MechanicRef>(showTechnicianFilter ? '/mechanics' : null, { limit: 100 });
  const filtered = Boolean(search || mechanicId || priority || vehicleId || explicitStatuses.length);
  const showBilling = can('billing.read');

  const columns = useMemo<Column<JobRow>[]>(() => {
    const cols: Column<JobRow>[] = [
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
              <p className="mt-1 text-xs text-slate-500">
                {j.vehicle.brand} {j.vehicle.model}
              </p>
            </div>
          ) : (
            '—'
          ),
      },
      {
        key: 'customer',
        header: 'Customer',
        render: (j) => (
          <div>
            <p className="text-slate-800">{j.vehicle?.customer?.name ?? '—'}</p>
            {j.vehicle?.customer?.phone && <p className="text-xs text-slate-500">{j.vehicle.customer.phone}</p>}
          </div>
        ),
      },
      {
        key: 'complaint',
        header: 'Complaint',
        render: (j) => (
          <p className="max-w-[240px] truncate text-slate-600" title={j.complaint}>
            {j.complaint}
          </p>
        ),
      },
      {
        key: 'mechanic',
        header: 'Technician',
        render: (j) => (j.mechanic ? <span className="text-slate-700">{j.mechanic.name}</span> : <Badge tone="amber">Unassigned</Badge>),
      },
      { key: 'priority', header: 'Priority', render: (j) => <PriorityBadge priority={j.priority} /> },
      {
        key: 'promisedAt',
        header: 'Promised',
        render: (j) => {
          const overdue = overdueLabel(j.promisedAt, j.status);
          return j.promisedAt ? (
            <div>
              <p className={overdue ? 'font-medium text-rose-600' : 'text-slate-700'}>{dateTime(j.promisedAt)}</p>
              {overdue && (
                <Badge tone="red" dot className="mt-1">
                  {overdue}
                </Badge>
              )}
            </div>
          ) : (
            <span className="text-slate-400">—</span>
          );
        },
      },
      { key: 'status', header: 'Status', render: (j) => <StatusBadge status={j.status} /> },
    ];
    if (showBilling) {
      cols.push({
        key: 'invoice',
        header: 'Invoice',
        align: 'right',
        render: (j) =>
          j.invoice && j.invoice.status !== 'CANCELLED' ? (
            <div className="text-right">
              <p className="font-medium tabular-nums text-slate-900">{money(j.invoice.totalAmount)}</p>
              <p className="text-xs text-slate-500">{titleCase(j.invoice.status)}</p>
            </div>
          ) : (
            <span className="text-xs text-slate-400">Not billed</span>
          ),
      });
    }
    return cols;
  }, [showBilling]);

  const counts = board.data;

  return (
    <div className="animate-fade-in space-y-6 p-4 sm:p-6 lg:p-8">
      <PageHeader
        title="Job cards"
        subtitle={isMechanic ? 'Jobs assigned to you' : 'Every vehicle in the workshop, from check-in to delivery.'}
        icon={ClipboardList}
        actions={
          <>
            <Button variant="outline" icon={KanbanSquare} onClick={() => navigate('/jobs/board')}>
              Progress board
            </Button>
            {can('jobs.write') && (
              <Button icon={Plus} onClick={() => setWalkIn(true)}>
                Walk-in check-in
              </Button>
            )}
          </>
        }
      />

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Open jobs" value={countForStatuses(JOB_LIST_TABS[0].statuses, counts) ?? '—'} icon={ClipboardList} tone="orange" to="/jobs?tab=open" />
        <StatCard label="Awaiting approval" value={counts?.AWAITING_APPROVAL ?? '—'} icon={FileClock} tone="amber" to="/jobs?tab=approval" />
        <StatCard
          label="In the workshop"
          value={countForStatuses(['APPROVED', 'IN_PROGRESS', 'ON_HOLD', 'QUALITY_CHECK'], counts) ?? '—'}
          icon={Wrench}
          tone="violet"
          hint={counts?.ON_HOLD ? `${counts.ON_HOLD} on hold` : undefined}
          to="/jobs?tab=workshop"
        />
        <StatCard
          label="Ready for delivery"
          value={counts?.READY_FOR_DELIVERY ?? '—'}
          icon={CarFront}
          tone="green"
          hint={counts?.COMPLETED ? `${counts.COMPLETED} completed, awaiting invoice` : undefined}
          to="/jobs?status=READY_FOR_DELIVERY"
        />
      </div>

      <Card padded={false}>
        <div className="space-y-3 border-b border-slate-100 p-4">
          <Tabs
            value={explicitStatuses.length > 0 ? '' : tab.id}
            onChange={(id) => setParam({ tab: id === 'open' ? null : id, status: null })}
            tabs={JOB_LIST_TABS.map((t) => ({
              id: t.id,
              label: t.label,
              count: !search && !mechanicId && !priority && !vehicleId ? countForStatuses(t.statuses, counts) : undefined,
            }))}
          />
          <FilterBar>
            <SearchInput value={search} onChange={(v) => setParam({ search: v || null })} placeholder="Search job no., reg no., customer or phone…" />
            <Select
              aria-label="Filter by priority"
              placeholder="Any priority"
              value={priority}
              onChange={(e) => setParam({ priority: e.target.value || null })}
              options={PRIORITIES.map((p) => ({ value: p, label: titleCase(p) }))}
              className="sm:w-44"
            />
            {showTechnicianFilter && (
              <Select
                aria-label="Filter by technician"
                placeholder="All technicians"
                value={mechanicId}
                onChange={(e) => setParam({ mechanicId: e.target.value || null })}
                options={mechanics.map((m) => ({ value: m.id, label: m.isActive === false ? `${m.name} (inactive)` : m.name }))}
                className="sm:w-52"
              />
            )}
            {explicitStatuses.length > 0 && (
              <FilterChip label={`Status: ${explicitStatuses.map((s) => STATUS_LABEL[s]).join(', ')}`} onClear={() => setParam({ status: null })} />
            )}
            {vehicleId && (
              <FilterChip
                label={`Vehicle: ${rows[0]?.vehicle?.registrationNumber ?? 'selected vehicle'}`}
                onClear={() => setParam({ vehicleId: null })}
              />
            )}
          </FilterBar>
        </div>
        <DataTable
          className="rounded-none border-0 shadow-none"
          columns={columns}
          rows={rows}
          loading={loading}
          error={error}
          onRetry={reload}
          rowKey={(j) => j.id}
          onRowClick={(j) => navigate(`/jobs/${j.id}`)}
          meta={meta}
          onPageChange={(p) => setParam({ page: p > 1 ? String(p) : null }, false)}
          empty={{
            title: filtered ? 'No job cards match' : tab.id === 'open' ? 'The workshop is clear' : `No ${tab.label.toLowerCase()} job cards`,
            description: filtered
              ? 'Try another search, priority or technician.'
              : isMechanic
                ? 'Jobs assigned to you will appear here.'
                : 'Check in a booking or a walk-in vehicle to open a job card.',
            action:
              !filtered && can('jobs.write') ? (
                <Button icon={Plus} onClick={() => setWalkIn(true)}>
                  Walk-in check-in
                </Button>
              ) : undefined,
          }}
        />
      </Card>

      <p className="flex items-center gap-2 text-xs text-slate-500">
        <Clock className="h-3.5 w-3.5" aria-hidden />
        Jobs past their promised time are flagged in red.{' '}
        {can('bookings.read') && (
          <Link to="/bookings" className="font-medium text-brand-600 hover:underline">
            Today’s bookings
          </Link>
        )}
      </p>

      <WalkInModal open={walkIn} onClose={() => setWalkIn(false)} />
    </div>
  );
}

function FilterChip({ label, onClear }: { label: string; onClear: () => void }) {
  return (
    <span className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-brand-50 pl-3 pr-1.5 text-sm font-medium text-brand-700 ring-1 ring-brand-200">
      {label}
      <button type="button" onClick={onClear} aria-label={`Clear ${label}`} className="rounded-md p-1 hover:bg-brand-100">
        <X className="h-3.5 w-3.5" />
      </button>
    </span>
  );
}
