import { useState } from 'react';
import { Link } from 'react-router-dom';
import { CheckCircle2, ClipboardCheck, ExternalLink, FilePlus2, Pencil, RefreshCw, Send, XCircle } from 'lucide-react';
import { api } from '../../../lib/api';
import { useMutation } from '../../../lib/hooks';
import { date, dateTime, money, relative } from '../../../lib/format';
import { Badge, Button, Card, EmptyState, StatusBadge, useConfirm } from '../../../components/ui';
import type { Estimate, JobCard } from '../types';
import { channelLabel, currentEstimate, isEstimateEditable, isExpired } from '../../estimates/utils';
import { EstimateLinesTable } from '../../estimates/components/EstimateLinesTable';
import { EstimateEditorModal } from '../../estimates/components/EstimateEditorModal';
import { EstimateDecisionModal, type DecisionMode } from '../../estimates/components/EstimateDecisionModal';

interface Props {
  job: JobCard;
  /** estimates.write on a job under inspection / awaiting approval. */
  canEstimate: boolean;
  /** estimates.approve while the job awaits approval. */
  canDecide: boolean;
  onChanged: () => void;
  onOpenInspection: () => void;
}

/** Estimates for this job: the current one in full, earlier ones as history. */
export function JobEstimatesPanel({ job, canEstimate, canDecide, onChanged, onOpenInspection }: Props) {
  const confirm = useConfirm();
  const estimates = [...(job.estimates ?? [])].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const current = currentEstimate(estimates);
  const history = estimates.filter((e) => e.id !== current?.id);
  const [editor, setEditor] = useState<{ estimate?: Estimate; base?: Estimate } | null>(null);
  const [decision, setDecision] = useState<{ mode: DecisionMode; estimate: Estimate } | null>(null);
  const subtitle = `${job.orderNumber}${job.vehicle ? ` · ${job.vehicle.registrationNumber}` : ''}`;

  const send = useMutation((id: string) => api.post<Estimate>(`/estimates/${id}/send`), {
    success: (e) => `${e.estimateNumber} sent to the customer`,
    onSuccess: onChanged,
  });

  const onSend = async (e: Estimate) => {
    if (isExpired(e.validUntil)) {
      setEditor({ estimate: e });
      return;
    }
    const ok = await confirm({
      title: `Send ${e.estimateNumber}?`,
      message: `The customer is notified of the ${money(e.totalAmount)} estimate and the job waits for their approval.`,
      confirmLabel: 'Send estimate',
      tone: 'primary',
    });
    if (ok) await send.run(e.id);
  };

  const editable = current ? isEstimateEditable(current.status, job.status) && canEstimate : false;

  const actions = (
    <>
      {canEstimate && !current && job.status !== 'PENDING' && (
        <Button size="sm" icon={FilePlus2} onClick={() => setEditor({})}>
          Prepare estimate
        </Button>
      )}
      {current && editable && (
        <>
          <Button size="sm" variant="outline" icon={Pencil} onClick={() => setEditor({ estimate: current })}>
            Edit draft
          </Button>
          <Button size="sm" icon={Send} loading={send.loading} onClick={() => onSend(current)}>
            Send to customer
          </Button>
        </>
      )}
      {current && canEstimate && (current.status === 'SENT' || current.status === 'REJECTED') && (
        <Button size="sm" variant="outline" icon={RefreshCw} onClick={() => setEditor({ base: current })}>
          Revise
        </Button>
      )}
      {current && canDecide && current.status === 'SENT' && (
        <>
          <Button size="sm" variant="danger" icon={XCircle} onClick={() => setDecision({ mode: 'reject', estimate: current })}>
            Rejected
          </Button>
          <Button size="sm" variant="success" icon={CheckCircle2} onClick={() => setDecision({ mode: 'approve', estimate: current })}>
            Approved
          </Button>
        </>
      )}
    </>
  );

  return (
    <div className="space-y-6">
      {!current ? (
        <Card>
          {job.status === 'PENDING' ? (
            <EmptyState
              illustration="invoice"
              title="Inspect the vehicle first"
              description="An estimate is prepared from the inspection findings. Record the inspection to unlock estimates."
              action={
                <Button variant="outline" icon={ClipboardCheck} onClick={onOpenInspection}>
                  Go to inspection
                </Button>
              }
            />
          ) : (
            <EmptyState
              illustration="invoice"
              title={estimates.length ? 'No open estimate' : 'No estimate yet'}
              description={
                canEstimate
                  ? 'Quote labour, parts and packages for the customer to approve.'
                  : 'Estimates prepared for this job appear here.'
              }
              action={canEstimate ? actions : undefined}
            />
          )}
        </Card>
      ) : (
        <Card
          title={
            <span className="flex flex-wrap items-center gap-2">
              {current.estimateNumber}
              <StatusBadge status={current.status} />
              {isExpired(current.validUntil) && (current.status === 'DRAFT' || current.status === 'SENT') && (
                <Badge tone="red">Expired</Badge>
              )}
            </span>
          }
          subtitle={`Prepared ${relative(current.createdAt)}${current.validUntil ? ` · valid until ${date(current.validUntil)}` : ''}`}
          actions={actions}
        >
          <div className="space-y-5">
            <EstimateLinesTable items={current.items ?? []} totals={current} />
            {current.notes && (
              <p className="whitespace-pre-line rounded-xl bg-slate-50 px-4 py-3 text-sm text-slate-700 ring-1 ring-slate-200/70">
                {current.notes}
              </p>
            )}
            <dl className="grid grid-cols-1 gap-4 border-t border-slate-100 pt-4 text-sm sm:grid-cols-3">
              <div>
                <dt className="text-xs font-medium uppercase tracking-wide text-slate-500">Sent</dt>
                <dd className="mt-1 text-slate-800">{current.sentAt ? dateTime(current.sentAt) : 'Not sent yet'}</dd>
              </div>
              <div>
                <dt className="text-xs font-medium uppercase tracking-wide text-slate-500">Customer response</dt>
                <dd className="mt-1 text-slate-800">
                  {current.respondedAt
                    ? `${current.status === 'APPROVED' ? 'Approved' : 'Declined'} ${dateTime(current.respondedAt)}`
                    : current.status === 'SENT'
                      ? `Awaiting reply (sent ${relative(current.sentAt ?? current.createdAt)})`
                      : '—'}
                </dd>
              </div>
              <div>
                <dt className="text-xs font-medium uppercase tracking-wide text-slate-500">Recorded as</dt>
                <dd className="mt-1 text-slate-800">
                  {current.approvedByName || current.approvalChannel
                    ? `${current.approvedByName ?? 'Customer'} · ${channelLabel(current.approvalChannel)}`
                    : '—'}
                  {current.responseNote && <span className="block text-xs text-slate-500">“{current.responseNote}”</span>}
                </dd>
              </div>
            </dl>
            <div className="flex justify-end">
              <Link to={`/estimates/${current.id}`} className="inline-flex items-center gap-1.5 text-sm font-medium text-brand-600 hover:text-brand-700">
                Open estimate &amp; print <ExternalLink className="h-3.5 w-3.5" aria-hidden />
              </Link>
            </div>
          </div>
        </Card>
      )}

      {history.length > 0 && (
        <Card title="Earlier estimates" padded={false}>
          <ul className="divide-y divide-slate-100">
            {history.map((e) => (
              <li key={e.id}>
                <Link to={`/estimates/${e.id}`} className="flex flex-wrap items-center justify-between gap-3 px-5 py-3 transition hover:bg-slate-50">
                  <span className="flex items-center gap-3">
                    <span className="font-mono text-sm font-medium text-slate-900">{e.estimateNumber}</span>
                    <StatusBadge status={e.status} />
                  </span>
                  <span className="flex items-center gap-4 text-sm text-slate-500">
                    <span>{date(e.createdAt)}</span>
                    <span className="font-medium tabular-nums text-slate-900">{money(e.totalAmount)}</span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </Card>
      )}

      <EstimateEditorModal
        open={editor !== null}
        onClose={() => setEditor(null)}
        serviceOrderId={job.id}
        estimate={editor?.estimate ?? null}
        base={editor?.base ?? null}
        subtitle={subtitle}
        onSaved={() => {
          setEditor(null);
          onChanged();
        }}
      />
      <EstimateDecisionModal
        target={
          decision
            ? {
                id: decision.estimate.id,
                estimateNumber: decision.estimate.estimateNumber,
                totalAmount: decision.estimate.totalAmount,
                validUntil: decision.estimate.validUntil,
                customerName: job.vehicle?.customer?.name,
              }
            : null
        }
        mode={decision?.mode ?? 'approve'}
        onClose={() => setDecision(null)}
        onDone={onChanged}
      />
    </div>
  );
}
