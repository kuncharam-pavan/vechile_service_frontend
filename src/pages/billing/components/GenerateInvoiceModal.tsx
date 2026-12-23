import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowLeft, CheckCircle2, ClipboardList, ExternalLink, FileText, Search } from 'lucide-react';
import { Button, ErrorState, Modal, SearchInput, Skeleton, StatusBadge } from '../../../components/ui';
import { api } from '../../../lib/api';
import { useDebounced, useList, useMutation, useQuery } from '../../../lib/hooks';
import { date, money, num, titleCase } from '../../../lib/format';
import { PlateBadge } from '../../vehicles/components/PlateBadge';
import type { BillableJobRow, InvoiceDetail, JobForInvoice } from '../types';
import { isBillable } from '../utils';
import { blankPricing, InvoicePricingFields, useInvoicePricing } from './InvoicePricing';

interface Props {
  open: boolean;
  onClose: () => void;
  /** Pre-select a job (e.g. /invoices?serviceOrderId=…). */
  initialJobId?: string | null;
}

/** Generates a DRAFT invoice for a COMPLETED job (POST /invoices/generate). */
export function GenerateInvoiceModal({ open, onClose, initialJobId }: Props) {
  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Generate invoice"
      description="Bills a completed job card: its labour lines and the parts used."
      size="lg"
    >
      {open && <GenerateFlow initialJobId={initialJobId ?? null} onCancel={onClose} />}
    </Modal>
  );
}

function GenerateFlow({ initialJobId, onCancel }: { initialJobId: string | null; onCancel: () => void }) {
  const [jobId, setJobId] = useState<string | null>(initialJobId);
  return jobId ? (
    <PriceJob jobId={jobId} onBack={() => setJobId(null)} onCancel={onCancel} />
  ) : (
    <PickJob onPick={setJobId} onCancel={onCancel} />
  );
}

function PickJob({ onPick, onCancel }: { onPick: (id: string) => void; onCancel: () => void }) {
  const [search, setSearch] = useState('');
  const term = useDebounced(search.trim(), 300);
  const { rows, loading, error, reload } = useList<BillableJobRow>('/service-orders', {
    status: 'COMPLETED',
    search: term || undefined,
    limit: 8,
  });

  return (
    <div className="space-y-4">
      <SearchInput
        value={search}
        onChange={setSearch}
        placeholder="Search completed jobs by job no., registration or customer"
        className="sm:w-full"
      />
      <div className="divide-y divide-slate-100 overflow-hidden rounded-xl border border-slate-200">
        {loading &&
          Array.from({ length: 3 }).map((_, i) => (
            <div key={i} className="flex items-center gap-3 p-4">
              <Skeleton className="h-9 w-9 rounded-lg" />
              <div className="flex-1 space-y-2">
                <Skeleton className="h-3 w-48" />
                <Skeleton className="h-3 w-32" />
              </div>
            </div>
          ))}
        {!loading && error && <ErrorState error={error} onRetry={reload} className="py-8" />}
        {!loading && !error && rows.length === 0 && (
          <div className="flex flex-col items-center gap-2 px-6 py-10 text-center text-sm text-slate-500">
            <Search size={20} aria-hidden />
            {term ? `No completed jobs match “${term}”.` : 'No jobs are waiting to be billed. Jobs appear here once they pass quality check.'}
          </div>
        )}
        {!loading &&
          !error &&
          rows.map((job) => {
            const billable = isBillable(job);
            return (
              <div key={job.id} className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex min-w-0 items-start gap-3">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-slate-600">
                    <ClipboardList size={18} aria-hidden />
                  </span>
                  <div className="min-w-0">
                    <p className="flex flex-wrap items-center gap-2 font-medium text-slate-900">
                      {job.orderNumber}
                      {job.vehicle && <PlateBadge value={job.vehicle.registrationNumber} />}
                    </p>
                    <p className="truncate text-xs text-slate-500">
                      {[
                        job.vehicle?.customer?.name,
                        job.vehicle ? `${job.vehicle.brand} ${job.vehicle.model}` : null,
                        `completed ${date(job.actualCompletionAt ?? job.qcAt ?? job.createdAt)}`,
                      ]
                        .filter(Boolean)
                        .join(' · ')}
                    </p>
                  </div>
                </div>
                {billable ? (
                  <Button size="sm" icon={FileText} onClick={() => onPick(job.id)}>
                    Bill this job
                  </Button>
                ) : job.invoice ? (
                  <Link
                    to={`/invoices/${job.invoice.id}`}
                    className="inline-flex items-center gap-1.5 text-sm font-medium text-brand-600 hover:text-brand-700"
                  >
                    {titleCase(job.invoice.status)} invoice exists <ExternalLink size={14} aria-hidden />
                  </Link>
                ) : null}
              </div>
            );
          })}
      </div>
      <div className="flex justify-end">
        <Button variant="outline" onClick={onCancel}>
          Cancel
        </Button>
      </div>
    </div>
  );
}

function PriceJob({ jobId, onBack, onCancel }: { jobId: string; onBack: () => void; onCancel: () => void }) {
  const navigate = useNavigate();
  const { data: job, loading, error, reload } = useQuery<JobForInvoice>(`/service-orders/${jobId}`);
  const subtotal = job?.totals ? job.totals.total : null;
  const pricing = useInvoicePricing('generate', subtotal, blankPricing());

  const generate = useMutation((body: Record<string, unknown>) => api.post<InvoiceDetail>('/invoices/generate', body), {
    success: (inv) => `Draft invoice ${inv.invoiceNumber} created`,
    onSuccess: (inv) => navigate(`/invoices/${inv.id}`),
  });

  if (loading && !job) {
    return (
      <div className="space-y-3">
        <Skeleton className="h-16 w-full" />
        <Skeleton className="h-40 w-full" />
      </div>
    );
  }
  if (error || !job) return <ErrorState error={error ?? 'Job card not found'} onRetry={reload} />;

  const labour = job.labourLines ?? [];
  const parts = job.partUsages ?? [];
  const ready = job.status === 'COMPLETED';

  const submit = async () => {
    const body = await pricing.buildPayload();
    if (!body) return;
    await generate.run({ serviceOrderId: job.id, ...body });
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50/70 p-4">
        <div className="min-w-0">
          <p className="flex flex-wrap items-center gap-2 font-semibold text-slate-900">
            {job.orderNumber} {job.vehicle && <PlateBadge value={job.vehicle.registrationNumber} />}
          </p>
          <p className="mt-0.5 text-sm text-slate-500">
            {[job.vehicle?.customer?.name, job.vehicle ? `${job.vehicle.brand} ${job.vehicle.model}` : null, job.mechanic?.name]
              .filter(Boolean)
              .join(' · ')}
          </p>
        </div>
        <StatusBadge status={job.status} />
      </div>

      {!ready && (
        <p className="rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-800 ring-1 ring-amber-200" role="alert">
          This job is {titleCase(job.status)}. Only completed jobs (after a passed quality check) can be invoiced.
        </p>
      )}

      <div className="overflow-x-auto rounded-xl border border-slate-200">
        <table className="w-full min-w-[480px] text-sm">
          <thead className="bg-slate-50 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
            <tr>
              <th className="px-4 py-2">Will be billed</th>
              <th className="px-4 py-2 text-right">Qty</th>
              <th className="px-4 py-2 text-right">Amount</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {labour.map((l) => (
              <tr key={l.id}>
                <td className="px-4 py-2 text-slate-700">
                  <span className="mr-2 text-[11px] font-semibold uppercase text-sky-600">Labour</span>
                  {l.description}
                </td>
                <td className="px-4 py-2 text-right tabular-nums text-slate-600">{num(l.hours)} h</td>
                <td className="px-4 py-2 text-right tabular-nums text-slate-900">{money(l.amount)}</td>
              </tr>
            ))}
            {parts.map((u) => (
              <tr key={u.id}>
                <td className="px-4 py-2 text-slate-700">
                  <span className="mr-2 text-[11px] font-semibold uppercase text-brand-600">Part</span>
                  {u.part ? `${u.part.partName} (${u.part.partCode})` : 'Part'}
                </td>
                <td className="px-4 py-2 text-right tabular-nums text-slate-600">{num(u.quantity)}</td>
                <td className="px-4 py-2 text-right tabular-nums text-slate-900">{money(u.quantity * u.unitPrice)}</td>
              </tr>
            ))}
            {labour.length + parts.length === 0 && (
              <tr>
                <td colSpan={3} className="px-4 py-6 text-center text-slate-500">
                  No labour or parts are recorded on this job — the invoice would total {money(0)}.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      <InvoicePricingFields pricing={pricing} />

      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-4">
        <Button variant="ghost" icon={ArrowLeft} onClick={onBack}>
          Choose another job
        </Button>
        <div className="flex gap-2">
          <Button variant="outline" onClick={onCancel}>
            Cancel
          </Button>
          <Button
            icon={CheckCircle2}
            onClick={() => void submit()}
            loading={generate.loading}
            disabled={!ready || pricing.check.status === 'checking'}
          >
            Generate draft invoice
          </Button>
        </div>
      </div>
    </div>
  );
}
