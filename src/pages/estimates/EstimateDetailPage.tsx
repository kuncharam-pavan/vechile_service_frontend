import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { CheckCircle2, ClipboardList, FileText, Mail, Pencil, Phone, Printer, RefreshCw, Send, XCircle } from 'lucide-react';
import { api } from '../../lib/api';
import { useMutation, useQuery } from '../../lib/hooks';
import { date, dateTime, money } from '../../lib/format';
import {
  Badge,
  Button,
  Card,
  DescriptionList,
  ErrorState,
  LoadingBlock,
  PageHeader,
  StatusBadge,
  useConfirm,
} from '../../components/ui';
import { useAuth } from '../../auth/AuthContext';
import { PlateBadge } from '../vehicles/components/PlateBadge';
import type { Estimate, WorkshopSettings } from '../jobs/types';
import { ESTIMATE_EDITABLE_STATUSES, STATUS_LABEL } from '../jobs/utils';
import { PrintHeader, PrintSignatures } from '../jobs/components/PrintHeader';
import { channelLabel, isEstimateEditable, isExpired, totalsByType } from './utils';
import { EstimateLinesTable, TotalsBlock } from './components/EstimateLinesTable';
import { EstimateEditorModal } from './components/EstimateEditorModal';
import { EstimateDecisionModal, type DecisionMode } from './components/EstimateDecisionModal';

const PAGE = 'animate-fade-in space-y-6 p-4 sm:p-6 lg:p-8 print:space-y-0 print:p-0';

export default function EstimateDetailPage() {
  const { id = '' } = useParams();
  const { can } = useAuth();
  const confirm = useConfirm();
  const { data: estimate, loading, error, reload } = useQuery<Estimate>(id ? `/estimates/${id}` : null);
  const { data: settings } = useQuery<WorkshopSettings>('/settings');
  const [editing, setEditing] = useState(false);
  const [decision, setDecision] = useState<DecisionMode | null>(null);

  const send = useMutation((estimateId: string) => api.post<Estimate>(`/estimates/${estimateId}/send`), {
    success: (e) => `${e.estimateNumber} sent to the customer`,
    onSuccess: reload,
  });

  if (loading && !estimate) {
    return (
      <div className={PAGE}>
        <LoadingBlock label="Loading estimate…" />
      </div>
    );
  }
  if (error && !estimate) {
    return (
      <div className={PAGE}>
        <PageHeader title="Estimate" breadcrumbs={[{ label: 'Estimates', to: '/estimates' }, { label: 'Not available' }]} />
        <Card>
          <ErrorState error={error} onRetry={reload} />
        </Card>
      </div>
    );
  }
  if (!estimate) return null;

  const job = estimate.serviceOrder;
  const vehicle = job?.vehicle;
  const customer = vehicle?.customer;
  const expired = isExpired(estimate.validUntil);
  const open = estimate.status === 'DRAFT' || estimate.status === 'SENT';
  const canEdit = can('estimates.write') && isEstimateEditable(estimate.status, job?.status);
  const canDecide = can('estimates.approve') && estimate.status === 'SENT' && job?.status === 'AWAITING_APPROVAL';
  const canRevise =
    can('estimates.write') &&
    (estimate.status === 'SENT' || estimate.status === 'REJECTED') &&
    !!job &&
    ESTIMATE_EDITABLE_STATUSES.includes(job.status);
  const byType = totalsByType(estimate.items ?? []);

  const onSend = async () => {
    if (expired) {
      setEditing(true);
      return;
    }
    const ok = await confirm({
      title: `Send ${estimate.estimateNumber}?`,
      message: `${customer?.name ?? 'The customer'} is notified of the ${money(estimate.totalAmount)} estimate and the job waits for approval.`,
      confirmLabel: 'Send estimate',
      tone: 'primary',
    });
    if (ok) await send.run(estimate.id);
  };

  return (
    <div className={PAGE}>
      <div className="space-y-6 print:hidden">
        <PageHeader
          title={estimate.estimateNumber}
          subtitle={[job?.orderNumber && `Job ${job.orderNumber}`, vehicle?.registrationNumber, customer?.name].filter(Boolean).join(' · ')}
          icon={FileText}
          breadcrumbs={[{ label: 'Estimates', to: '/estimates' }, { label: estimate.estimateNumber }]}
          actions={
            <>
              <Button variant="outline" icon={Printer} onClick={() => window.print()}>
                Print
              </Button>
              {job && can('jobs.read') && (
                <Link
                  to={`/jobs/${job.id}?tab=estimates`}
                  className="inline-flex h-10 items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 text-sm font-medium text-slate-700 shadow-sm hover:bg-slate-50"
                >
                  <ClipboardList className="h-4 w-4" aria-hidden /> Job card
                </Link>
              )}
              {canEdit && (
                <>
                  <Button variant="outline" icon={Pencil} onClick={() => setEditing(true)}>
                    Edit draft
                  </Button>
                  <Button icon={Send} loading={send.loading} onClick={onSend}>
                    Send to customer
                  </Button>
                </>
              )}
              {canRevise && job && (
                <Link
                  to={`/jobs/${job.id}?tab=estimates`}
                  className="inline-flex h-10 items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 text-sm font-medium text-slate-700 shadow-sm hover:bg-slate-50"
                >
                  <RefreshCw className="h-4 w-4" aria-hidden /> Revise on job card
                </Link>
              )}
              {canDecide && (
                <>
                  <Button variant="danger" icon={XCircle} onClick={() => setDecision('reject')}>
                    Rejected
                  </Button>
                  <Button variant="success" icon={CheckCircle2} onClick={() => setDecision('approve')}>
                    Approved
                  </Button>
                </>
              )}
            </>
          }
        />

        {open && expired && (
          <p className="rounded-xl bg-rose-50 px-4 py-3 text-sm text-rose-700 ring-1 ring-rose-200" role="alert">
            This estimate expired on {date(estimate.validUntil)}.{' '}
            {estimate.status === 'DRAFT'
              ? 'Update its validity date before sending it.'
              : 'It can no longer be approved — prepare a revised estimate from the job card.'}
          </p>
        )}

        <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
          <div className="min-w-0 space-y-6 xl:col-span-2">
            <Card
              title="Line items"
              subtitle={[
                byType.LABOUR > 0 && `Labour ${money(byType.LABOUR)}`,
                byType.PART > 0 && `Parts ${money(byType.PART)}`,
                byType.PACKAGE > 0 && `Packages ${money(byType.PACKAGE)}`,
                byType.OTHER > 0 && `Other ${money(byType.OTHER)}`,
              ]
                .filter(Boolean)
                .join(' · ')}
            >
              <EstimateLinesTable items={estimate.items ?? []} totals={estimate} />
            </Card>
            {estimate.notes && (
              <Card title="Notes for the customer">
                <p className="whitespace-pre-line text-sm text-slate-700">{estimate.notes}</p>
              </Card>
            )}
          </div>

          <aside className="space-y-6">
            <Card title="Status">
              <div className="mb-4 flex flex-wrap items-center gap-2">
                <StatusBadge status={estimate.status} />
                {open && expired && <Badge tone="red">Expired</Badge>}
              </div>
              <DescriptionList
                columns={1}
                items={[
                  { label: 'Prepared', value: dateTime(estimate.createdAt) },
                  { label: 'Valid until', value: estimate.validUntil ? date(estimate.validUntil) : 'No expiry' },
                  { label: 'Sent', value: estimate.sentAt ? dateTime(estimate.sentAt) : 'Not sent yet' },
                  ...(estimate.respondedAt
                    ? [
                        {
                          label: estimate.status === 'APPROVED' ? 'Approved' : 'Declined',
                          value: (
                            <span>
                              {dateTime(estimate.respondedAt)}
                              <span className="block text-xs text-slate-500">
                                {[estimate.approvedByName, channelLabel(estimate.approvalChannel)].filter((v) => v && v !== '—').join(' · ')}
                              </span>
                              {estimate.responseNote && <span className="block text-xs text-slate-500">“{estimate.responseNote}”</span>}
                            </span>
                          ),
                        },
                      ]
                    : []),
                ]}
              />
            </Card>

            <Card title="Customer & vehicle">
              <div className="space-y-3 text-sm">
                {vehicle && (
                  <div>
                    <PlateBadge value={vehicle.registrationNumber} />
                    <p className="mt-1.5 font-medium text-slate-900">
                      {vehicle.brand} {vehicle.model}
                    </p>
                  </div>
                )}
                {customer && (
                  <div className="space-y-1.5 border-t border-slate-100 pt-3">
                    {can('customers.read') ? (
                      <Link to={`/customers/${customer.id}`} className="font-medium text-slate-900 hover:text-brand-600">
                        {customer.name}
                      </Link>
                    ) : (
                      <p className="font-medium text-slate-900">{customer.name}</p>
                    )}
                    {customer.phone && (
                      <a href={`tel:${customer.phone}`} className="flex items-center gap-2 text-slate-600 hover:text-brand-600">
                        <Phone className="h-4 w-4 text-slate-400" aria-hidden /> {customer.phone}
                      </a>
                    )}
                    {customer.email && (
                      <a href={`mailto:${customer.email}`} className="flex items-center gap-2 text-slate-600 hover:text-brand-600">
                        <Mail className="h-4 w-4 text-slate-400" aria-hidden /> <span className="truncate">{customer.email}</span>
                      </a>
                    )}
                  </div>
                )}
              </div>
            </Card>

            {job && (
              <Card title="Job card">
                <DescriptionList
                  columns={1}
                  items={[
                    {
                      label: 'Job',
                      value: can('jobs.read') ? (
                        <Link to={`/jobs/${job.id}`} className="font-mono font-medium text-brand-600 hover:underline">
                          {job.orderNumber}
                        </Link>
                      ) : (
                        job.orderNumber
                      ),
                    },
                    { label: 'Job status', value: STATUS_LABEL[job.status] ?? job.status },
                    { label: 'Complaint', value: job.complaint || '—' },
                    { label: 'Promised delivery', value: job.promisedAt ? dateTime(job.promisedAt) : '—' },
                  ]}
                />
              </Card>
            )}
          </aside>
        </div>
      </div>

      {/* Printable estimate */}
      <div className="hidden text-[12px] text-slate-900 print:block">
        <PrintHeader
          settings={settings}
          title="Estimate"
          number={estimate.estimateNumber}
          meta={
            <>
              <p>Date {date(estimate.createdAt)}</p>
              {estimate.validUntil && <p>Valid until {date(estimate.validUntil)}</p>}
              {job && <p>Job card {job.orderNumber}</p>}
            </>
          }
        />
        <section className="mb-5 grid grid-cols-2 gap-6">
          <div>
            <h2 className="mb-1 text-[11px] font-semibold uppercase tracking-wide text-slate-500">Customer</h2>
            <p className="font-semibold">{customer?.name ?? '—'}</p>
            {customer?.phone && <p>{customer.phone}</p>}
            {customer?.email && <p>{customer.email}</p>}
          </div>
          <div>
            <h2 className="mb-1 text-[11px] font-semibold uppercase tracking-wide text-slate-500">Vehicle</h2>
            <p className="font-mono font-semibold">{vehicle?.registrationNumber ?? '—'}</p>
            <p>{[vehicle?.brand, vehicle?.model].filter(Boolean).join(' ')}</p>
            {job?.complaint && <p className="mt-1">Complaint: {job.complaint}</p>}
          </div>
        </section>
        <table className="mb-4 w-full border-collapse">
          <thead>
            <tr>
              {['#', 'Description', 'Qty', 'Unit price', 'Amount'].map((h, i) => (
                <th key={h} className={`border border-slate-300 px-2 py-1.5 ${i >= 2 ? 'text-right' : 'text-left'}`}>
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {(estimate.items ?? []).map((it, i) => (
              <tr key={it.id}>
                <td className="border border-slate-300 px-2 py-1.5">{i + 1}</td>
                <td className="border border-slate-300 px-2 py-1.5">{it.description}</td>
                <td className="border border-slate-300 px-2 py-1.5 text-right">{it.quantity}</td>
                <td className="border border-slate-300 px-2 py-1.5 text-right">{money(it.unitPrice)}</td>
                <td className="border border-slate-300 px-2 py-1.5 text-right">{money(it.amount)}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <TotalsBlock totals={estimate} />
        {estimate.notes && <p className="mt-4 whitespace-pre-line">Notes: {estimate.notes}</p>}
        <p className="mt-4 text-[11px] text-slate-500">
          Prices include the parts and labour listed. Any additional work found during the repair will be quoted separately.
        </p>
        <PrintSignatures left="Customer approval (signature & date)" right="Service advisor" />
      </div>

      {job && (
        <EstimateEditorModal
          open={editing}
          onClose={() => setEditing(false)}
          serviceOrderId={job.id}
          estimate={estimate}
          subtitle={`${job.orderNumber}${vehicle ? ` · ${vehicle.registrationNumber}` : ''}`}
          onSaved={() => {
            setEditing(false);
            reload();
          }}
        />
      )}
      <EstimateDecisionModal
        target={
          decision
            ? {
                id: estimate.id,
                estimateNumber: estimate.estimateNumber,
                totalAmount: estimate.totalAmount,
                validUntil: estimate.validUntil,
                customerName: customer?.name,
              }
            : null
        }
        mode={decision ?? 'approve'}
        onClose={() => setDecision(null)}
        onDone={reload}
      />
    </div>
  );
}
