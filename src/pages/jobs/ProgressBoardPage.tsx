import { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ClipboardCheck,
  ExternalLink,
  FilePlus2,
  FileSignature,
  KanbanSquare,
  KeyRound,
  List,
  Receipt,
  RefreshCw,
  ShieldCheck,
  UserCheck,
} from 'lucide-react';
import { useList, useQuery } from '../../lib/hooks';
import { useDebounced } from '../../lib/hooks';
import { relative, statusTone } from '../../lib/format';
import {
  Avatar,
  Badge,
  Button,
  Card,
  ErrorState,
  FilterBar,
  PageHeader,
  SearchInput,
  Select,
  Skeleton,
  cx,
} from '../../components/ui';
import { dotTone } from '../../components/ui/tones';
import { PlateBadge } from '../vehicles/components/PlateBadge';
import type { BoardCounts, JobRow, MechanicRef, ServiceStatus } from './types';
import { ASSIGNABLE_STATUSES, BOARD_STATUSES, byUrgency, manualTransitions, overdueLabel, STATUS_LABEL, transitionLabel } from './utils';
import { useAllPages } from './hooks';
import { useActor } from './components/useActor';
import { PriorityBadge } from './components/badges';
import { StatusActionModal } from './components/StatusActionModal';
import { AssignTechnicianModal } from './components/AssignTechnicianModal';
import { QualityCheckModal } from './components/QualityCheckModal';
import { GenerateInvoiceModal } from './components/GenerateInvoiceModal';
import { DeliverModal } from './components/DeliverModal';

type BoardAction =
  | { kind: 'status'; job: JobRow; target: ServiceStatus }
  | { kind: 'assign'; job: JobRow }
  | { kind: 'qc'; job: JobRow }
  | { kind: 'invoice'; job: JobRow }
  | { kind: 'deliver'; job: JobRow };

interface CardAction {
  key: string;
  label: string;
  icon?: typeof KeyRound;
  run: () => void;
  primary?: boolean;
}

export default function ProgressBoardPage() {
  const navigate = useNavigate();
  const { can, isMechanic, ownsJob } = useActor();
  const [search, setSearch] = useState('');
  const [mechanicId, setMechanicId] = useState('');
  const [action, setAction] = useState<BoardAction | null>(null);
  const debounced = useDebounced(search, 300);

  const board = useQuery<BoardCounts>('/service-orders/board');
  const jobs = useAllPages<JobRow>(
    '/service-orders',
    { status: BOARD_STATUSES.join(','), search: debounced || undefined, mechanicId: mechanicId || undefined, sortOrder: 'asc' },
    5,
  );
  const showTechnicianFilter = !isMechanic && can('staff.read');
  const { rows: mechanics } = useList<MechanicRef>(showTechnicianFilter ? '/mechanics' : null, { isActive: true, limit: 100 });
  const filtered = Boolean(debounced || mechanicId);

  const columns = useMemo(() => {
    const byStatus = new Map<ServiceStatus, JobRow[]>(BOARD_STATUSES.map((s) => [s, []]));
    for (const j of jobs.rows) byStatus.get(j.status)?.push(j);
    // Within a column: urgent first, then the earliest promise.
    for (const list of byStatus.values()) list.sort(byUrgency);
    return byStatus;
  }, [jobs.rows]);

  const reload = () => {
    board.reload();
    jobs.reload();
  };

  const actionsFor = (job: JobRow): CardAction[] => {
    const list: CardAction[] = [];
    const owns = ownsJob(job);
    if (can('jobs.progress') && owns) {
      for (const t of manualTransitions(job)) {
        list.push({ key: t, label: transitionLabel(job.status, t), run: () => setAction({ kind: 'status', job, target: t }), primary: t !== 'ON_HOLD' });
      }
    }
    if (!job.mechanicId && can('jobs.assign', 'staff.read') && ASSIGNABLE_STATUSES.includes(job.status)) {
      list.push({ key: 'assign', label: 'Assign', icon: UserCheck, run: () => setAction({ kind: 'assign', job }) });
    }
    switch (job.status) {
      case 'PENDING':
      case 'INSPECTION':
        if (can('inspections.write') && owns) {
          list.push({ key: 'inspect', label: 'Inspection', icon: ClipboardCheck, run: () => navigate(`/jobs/${job.id}?tab=inspection`) });
        }
        if (job.status === 'INSPECTION' && can('estimates.write') && owns) {
          list.push({ key: 'estimate', label: 'Estimate', icon: FilePlus2, run: () => navigate(`/jobs/${job.id}?tab=estimates`) });
        }
        break;
      case 'AWAITING_APPROVAL':
        if (can('estimates.approve')) {
          list.push({ key: 'decide', label: 'Record decision', icon: FileSignature, run: () => navigate(`/jobs/${job.id}?tab=estimates`), primary: true });
        }
        break;
      case 'QUALITY_CHECK':
        if (can('jobs.qc')) list.push({ key: 'qc', label: 'Quality check', icon: ShieldCheck, run: () => setAction({ kind: 'qc', job }), primary: true });
        break;
      case 'COMPLETED': {
        const active = job.invoice && job.invoice.status !== 'CANCELLED' ? job.invoice : null;
        if (!active && can('billing.write')) {
          list.push({ key: 'invoice', label: 'Generate invoice', icon: Receipt, run: () => setAction({ kind: 'invoice', job }), primary: true });
        } else if (active && can('billing.read')) {
          list.push({ key: 'issue', label: 'Issue invoice', icon: Receipt, run: () => navigate(`/invoices/${active.id}`) });
        }
        break;
      }
      case 'READY_FOR_DELIVERY': {
        const inv = job.invoice;
        if (inv?.status === 'PAID' && can('jobs.deliver')) {
          list.push({ key: 'deliver', label: 'Deliver', icon: KeyRound, run: () => setAction({ kind: 'deliver', job }), primary: true });
        } else if (inv && can('billing.read')) {
          list.push({ key: 'payment', label: 'Collect payment', icon: Receipt, run: () => navigate(`/invoices/${inv.id}`) });
        }
        break;
      }
      default:
        break;
    }
    return list.slice(0, 3);
  };

  const target = action?.job;

  return (
    <div className="animate-fade-in space-y-6 p-4 sm:p-6 lg:p-8">
      <PageHeader
        title="Progress board"
        subtitle={isMechanic ? 'Your jobs by stage' : 'Every open job card by stage. Cards move only through the allowed actions.'}
        icon={KanbanSquare}
        breadcrumbs={[{ label: 'Job cards', to: '/jobs' }, { label: 'Progress board' }]}
        actions={
          <>
            <Button variant="outline" icon={RefreshCw} loading={jobs.loading && jobs.rows.length > 0} onClick={reload}>
              Refresh
            </Button>
            <Button variant="outline" icon={List} onClick={() => navigate('/jobs')}>
              List view
            </Button>
          </>
        }
      />

      <FilterBar>
        <SearchInput value={search} onChange={setSearch} placeholder="Search job no., reg no. or customer…" />
        {showTechnicianFilter && (
          <Select
            aria-label="Filter by technician"
            placeholder="All technicians"
            value={mechanicId}
            onChange={(e) => setMechanicId(e.target.value)}
            options={mechanics.map((m) => ({ value: m.id, label: m.name }))}
            className="sm:w-56"
          />
        )}
        {jobs.truncated && <p className="text-xs text-amber-700">Showing the first 500 open jobs — use search to find others.</p>}
      </FilterBar>

      {jobs.error && jobs.rows.length === 0 ? (
        <Card>
          <ErrorState error={jobs.error} onRetry={reload} />
        </Card>
      ) : (
        <div className="scrollbar-thin -mx-4 flex snap-x gap-4 overflow-x-auto px-4 pb-4 sm:-mx-6 sm:px-6 lg:-mx-8 lg:px-8">
          {BOARD_STATUSES.map((status) => {
            const list = columns.get(status) ?? [];
            const count = filtered || !board.data ? list.length : (board.data[status] ?? list.length);
            const hidden = count - list.length;
            return (
              <section key={status} className="flex w-72 shrink-0 snap-start flex-col rounded-2xl bg-slate-100/80 ring-1 ring-slate-200/70" aria-label={STATUS_LABEL[status]}>
                <header className="flex items-center justify-between gap-2 px-4 py-3">
                  <h2 className="flex items-center gap-2 text-sm font-semibold text-slate-800">
                    <span className={cx('h-2 w-2 rounded-full', dotTone[statusTone(status)])} aria-hidden />
                    {STATUS_LABEL[status]}
                  </h2>
                  <span className="rounded-full bg-white px-2 py-0.5 text-xs font-semibold tabular-nums text-slate-600 shadow-sm">{count}</span>
                </header>
                <div className="flex max-h-[calc(100vh-17rem)] min-h-[8rem] flex-col gap-3 overflow-y-auto px-3 pb-3">
                  {jobs.loading && jobs.rows.length === 0 ? (
                    Array.from({ length: 2 }).map((_, i) => <Skeleton key={i} className="h-32 w-full rounded-xl" />)
                  ) : list.length === 0 ? (
                    <p className="rounded-xl border border-dashed border-slate-300 px-3 py-6 text-center text-xs text-slate-500">No jobs here</p>
                  ) : (
                    list.map((job) => <BoardCard key={job.id} job={job} actions={actionsFor(job)} />)
                  )}
                  {hidden > 0 && !jobs.loading && (
                    <Link to={`/jobs?status=${status}`} className="text-center text-xs font-medium text-brand-600 hover:underline">
                      +{hidden} more in the list
                    </Link>
                  )}
                </div>
              </section>
            );
          })}
        </div>
      )}

      <StatusActionModal
        job={action?.kind === 'status' ? action.job : null}
        target={action?.kind === 'status' ? action.target : null}
        onClose={() => setAction(null)}
        onDone={reload}
      />
      <AssignTechnicianModal job={action?.kind === 'assign' ? target ?? null : null} onClose={() => setAction(null)} onDone={reload} />
      <QualityCheckModal job={action?.kind === 'qc' ? target ?? null : null} onClose={() => setAction(null)} onDone={reload} />
      <GenerateInvoiceModal
        job={action?.kind === 'invoice' ? target ?? null : null}
        onClose={() => setAction(null)}
        onDone={(inv) => (can('billing.read') ? navigate(`/invoices/${inv.id}`) : reload())}
      />
      <DeliverModal
        job={
          action?.kind === 'deliver' && target
            ? { id: target.id, orderNumber: target.orderNumber, status: target.status, invoice: target.invoice, vehicle: target.vehicle }
            : null
        }
        onClose={() => setAction(null)}
        onDone={reload}
      />
    </div>
  );
}

function BoardCard({ job, actions }: { job: JobRow; actions: CardAction[] }) {
  const overdue = overdueLabel(job.promisedAt, job.status);
  return (
    <article
      className={cx(
        'rounded-xl border bg-white p-3 shadow-sm transition hover:shadow-md',
        overdue ? 'border-rose-200 ring-1 ring-rose-100' : 'border-slate-200/80',
      )}
    >
      <div className="flex items-start justify-between gap-2">
        <Link to={`/jobs/${job.id}`} className="group min-w-0">
          <p className="flex items-center gap-1 font-mono text-xs font-semibold text-slate-900 group-hover:text-brand-600">
            {job.orderNumber}
            <ExternalLink className="h-3 w-3 opacity-0 transition group-hover:opacity-100" aria-hidden />
          </p>
        </Link>
        <PriorityBadge priority={job.priority} />
      </div>
      {job.vehicle && (
        <div className="mt-2">
          <PlateBadge value={job.vehicle.registrationNumber} />
          <p className="mt-1 truncate text-xs text-slate-500">
            {job.vehicle.brand} {job.vehicle.model}
            {job.vehicle.customer && ` · ${job.vehicle.customer.name}`}
          </p>
        </div>
      )}
      <p className="mt-2 line-clamp-2 text-xs text-slate-600" title={job.complaint}>
        {job.complaint}
      </p>
      <div className="mt-3 flex items-center justify-between gap-2 text-xs">
        {job.mechanic ? (
          <span className="flex min-w-0 items-center gap-1.5 text-slate-600">
            <Avatar name={job.mechanic.name} size="sm" />
            <span className="truncate">{job.mechanic.name}</span>
          </span>
        ) : (
          <Badge tone="amber">Unassigned</Badge>
        )}
        <span className={overdue ? 'font-medium text-rose-600' : 'text-slate-400'}>{overdue ?? relative(job.createdAt)}</span>
      </div>
      {actions.length > 0 && (
        <div className="mt-3 flex flex-wrap gap-1.5 border-t border-slate-100 pt-3">
          {actions.map((a) => (
            <Button key={a.key} size="sm" variant={a.primary ? 'primary' : 'outline'} icon={a.icon} onClick={a.run} className="px-2.5">
              {a.label}
            </Button>
          ))}
        </div>
      )}
    </article>
  );
}
