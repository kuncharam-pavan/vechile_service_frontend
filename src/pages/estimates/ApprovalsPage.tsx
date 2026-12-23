import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { CheckCircle2, ChevronDown, ChevronUp, ClipboardCheck, ExternalLink, Phone, RefreshCw, XCircle } from 'lucide-react';
import { useList, useQuery } from '../../lib/hooks';
import { date, money, num, relative } from '../../lib/format';
import {
  Badge,
  Button,
  Card,
  EmptyState,
  ErrorState,
  FilterBar,
  LoadingBlock,
  PageHeader,
  Pagination,
  SearchInput,
  Select,
  Skeleton,
} from '../../components/ui';
import { useAuth } from '../../auth/AuthContext';
import { PlateBadge } from '../vehicles/components/PlateBadge';
import type { Estimate } from '../jobs/types';
import { isExpired } from './utils';
import { EstimateLinesTable } from './components/EstimateLinesTable';
import { EstimateDecisionModal, type DecisionMode, type DecisionTarget } from './components/EstimateDecisionModal';

const PAGE_SIZE = 12;

const SORT_OPTIONS = [
  { value: 'asc', label: 'Oldest first' },
  { value: 'desc', label: 'Newest first' },
];

/** Lazily loads the full estimate so the advisor can read the lines back to the customer. */
function EstimateLines({ id }: { id: string }) {
  const { data, loading, error, reload } = useQuery<Estimate>(`/estimates/${id}`);
  if (loading && !data) return <LoadingBlock label="Loading lines…" />;
  if (error && !data) return <ErrorState error={error} onRetry={reload} />;
  if (!data) return null;
  return <EstimateLinesTable items={data.items ?? []} totals={data} />;
}

function ApprovalCard({
  estimate,
  canDecide,
  canOpenJob,
  onDecide,
}: {
  estimate: Estimate;
  canDecide: boolean;
  canOpenJob: boolean;
  onDecide: (mode: DecisionMode) => void;
}) {
  const [expanded, setExpanded] = useState(false);
  const job = estimate.serviceOrder;
  const vehicle = job?.vehicle;
  const customer = vehicle?.customer;
  const expired = isExpired(estimate.validUntil);
  const jobWaiting = job?.status === 'AWAITING_APPROVAL';
  const lines = estimate._count?.items;

  return (
    <article className="flex flex-col rounded-2xl border border-slate-200 bg-white shadow-sm">
      <div className="flex-1 space-y-4 p-4 sm:p-5">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <Link to={`/estimates/${estimate.id}`} className="font-mono text-sm font-semibold text-slate-900 hover:text-brand-600">
              {estimate.estimateNumber}
            </Link>
            <p className="text-xs text-slate-500">
              {job?.orderNumber ? `Job ${job.orderNumber}` : 'Job card'}
              {estimate.sentAt ? ` · sent ${relative(estimate.sentAt)}` : ''}
            </p>
          </div>
          <div className="text-right">
            <p className="text-lg font-semibold tabular-nums text-slate-900">{money(estimate.totalAmount)}</p>
            {lines !== undefined && <p className="text-xs text-slate-500">{num(lines)} {lines === 1 ? 'line' : 'lines'}</p>}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {vehicle && <PlateBadge value={vehicle.registrationNumber} />}
          {vehicle && (
            <span className="text-sm text-slate-700">
              {vehicle.brand} {vehicle.model}
            </span>
          )}
        </div>

        {customer && (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-slate-50 px-3 py-2 text-sm">
            <span className="font-medium text-slate-900">{customer.name}</span>
            {customer.phone && (
              <a
                href={`tel:${customer.phone}`}
                className="inline-flex items-center gap-1.5 text-brand-600 hover:underline"
                aria-label={`Call ${customer.name} on ${customer.phone}`}
              >
                <Phone className="h-4 w-4" aria-hidden /> {customer.phone}
              </a>
            )}
          </div>
        )}

        {job?.complaint && <p className="line-clamp-2 text-sm text-slate-600">{job.complaint}</p>}

        <div className="flex flex-wrap items-center gap-2 text-xs">
          {expired ? (
            <Badge tone="red">Expired {date(estimate.validUntil)}</Badge>
          ) : estimate.validUntil ? (
            <Badge tone="gray">Valid until {date(estimate.validUntil)}</Badge>
          ) : (
            <Badge tone="gray">No expiry</Badge>
          )}
          {!jobWaiting && job && <Badge tone="amber">Job is not awaiting approval</Badge>}
        </div>

        {expired && (
          <p className="text-xs text-rose-700">
            Expired estimates cannot be approved. Prepare a revised estimate from the job card and send it again.
          </p>
        )}

        <button
          type="button"
          onClick={() => setExpanded((v) => !v)}
          aria-expanded={expanded}
          className="inline-flex items-center gap-1 text-sm font-medium text-slate-600 hover:text-brand-600"
        >
          {expanded ? <ChevronUp className="h-4 w-4" aria-hidden /> : <ChevronDown className="h-4 w-4" aria-hidden />}
          {expanded ? 'Hide lines' : 'Show lines'}
        </button>
        {expanded && (
          <div className="-mx-4 sm:-mx-5">
            <EstimateLines id={estimate.id} />
          </div>
        )}
      </div>

      <div className="flex flex-wrap items-center justify-end gap-2 border-t border-slate-100 px-4 py-3 sm:px-5">
        {canOpenJob && job && (
          <Link
            to={`/jobs/${job.id}?tab=estimates`}
            className="mr-auto inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-brand-600"
          >
            {expired ? <RefreshCw className="h-4 w-4" aria-hidden /> : <ExternalLink className="h-4 w-4" aria-hidden />}
            {expired ? 'Revise on job card' : 'Job card'}
          </Link>
        )}
        {canDecide && jobWaiting && (
          <>
            <Button size="sm" variant="outline" icon={XCircle} onClick={() => onDecide('reject')}>
              Rejected
            </Button>
            <Button size="sm" variant="success" icon={CheckCircle2} disabled={expired} onClick={() => onDecide('approve')}>
              Approved
            </Button>
          </>
        )}
      </div>
    </article>
  );
}

export default function ApprovalsPage() {
  const { can } = useAuth();
  const [params, setParams] = useSearchParams();
  const search = params.get('search') ?? '';
  const sortOrder = params.get('sort') === 'desc' ? 'desc' : 'asc';
  const page = Math.max(1, Number(params.get('page')) || 1);
  const [decision, setDecision] = useState<{ target: DecisionTarget; mode: DecisionMode } | null>(null);

  const setParam = (updates: Record<string, string | null>, resetPage = true) => {
    const next = new URLSearchParams(params);
    for (const [k, v] of Object.entries(updates)) {
      if (v) next.set(k, v);
      else next.delete(k);
    }
    if (resetPage) next.delete('page');
    setParams(next, { replace: true });
  };

  const { rows, meta, loading, error, reload } = useList<Estimate>('/estimates', {
    status: 'SENT',
    search,
    sortOrder,
    page,
    limit: PAGE_SIZE,
  });

  const canDecide = can('estimates.approve');
  const canOpenJob = can('jobs.read');
  const pageTotal = rows.reduce((sum, e) => sum + e.totalAmount, 0);

  return (
    <div className="animate-fade-in space-y-6 p-4 sm:p-6 lg:p-8">
      <PageHeader
        title="Approvals"
        subtitle={
          meta
            ? `${num(meta.total)} ${meta.total === 1 ? 'estimate is' : 'estimates are'} waiting for the customer's decision`
            : 'Estimates waiting for the customer\'s decision'
        }
        icon={ClipboardCheck}
        actions={
          <Button variant="outline" icon={RefreshCw} onClick={reload} loading={loading && rows.length > 0}>
            Refresh
          </Button>
        }
      />

      <FilterBar>
        <SearchInput
          value={search}
          onChange={(v) => setParam({ search: v || null })}
          placeholder="Search estimate, job, registration…"
        />
        <Select
          aria-label="Sort order"
          value={sortOrder}
          onChange={(e) => setParam({ sort: e.target.value === 'desc' ? 'desc' : null })}
          options={SORT_OPTIONS}
          containerClassName="sm:w-44"
        />
      </FilterBar>

      {error && rows.length === 0 ? (
        <Card>
          <ErrorState error={error} onRetry={reload} />
        </Card>
      ) : loading && rows.length === 0 ? (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 2xl:grid-cols-3">
          {Array.from({ length: 6 }, (_, i) => (
            <Skeleton key={i} className="h-64 rounded-2xl" />
          ))}
        </div>
      ) : rows.length === 0 ? (
        <Card>
          <EmptyState
            illustration={search ? 'search' : 'invoice'}
            title={search ? 'No matching estimates' : 'Nothing awaiting approval'}
            description={
              search
                ? 'No sent estimate matches your search.'
                : 'Estimates appear here once they are sent to the customer.'
            }
            action={
              search ? (
                <Button variant="outline" onClick={() => setParam({ search: null })}>
                  Clear search
                </Button>
              ) : (
                <Link to="/estimates" className="text-sm font-medium text-brand-600 hover:underline">
                  View all estimates
                </Link>
              )
            }
          />
        </Card>
      ) : (
        <>
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 2xl:grid-cols-3">
            {rows.map((estimate) => (
              <ApprovalCard
                key={estimate.id}
                estimate={estimate}
                canDecide={canDecide}
                canOpenJob={canOpenJob}
                onDecide={(mode) =>
                  setDecision({
                    mode,
                    target: {
                      id: estimate.id,
                      estimateNumber: estimate.estimateNumber,
                      totalAmount: estimate.totalAmount,
                      validUntil: estimate.validUntil,
                      customerName: estimate.serviceOrder?.vehicle?.customer?.name,
                    },
                  })
                }
              />
            ))}
          </div>
          <div className="flex flex-col items-center justify-between gap-3 sm:flex-row">
            <p className="text-sm text-slate-500">
              {num(rows.length)} on this page · {money(pageTotal)}
            </p>
            {meta && <Pagination meta={meta} onPageChange={(p) => setParam({ page: p > 1 ? String(p) : null }, false)} />}
          </div>
        </>
      )}

      <EstimateDecisionModal
        target={decision?.target ?? null}
        mode={decision?.mode ?? 'approve'}
        onClose={() => setDecision(null)}
        onDone={() => {
          setDecision(null);
          reload();
        }}
      />
    </div>
  );
}
