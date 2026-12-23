import { useState, type FormEvent } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  Ban,
  CarFront,
  ClipboardList,
  FileCheck2,
  IndianRupee,
  Info,
  Pencil,
  Printer,
  Receipt,
  Undo2,
  UserRound,
} from 'lucide-react';
import {
  Badge,
  Button,
  Card,
  ErrorState,
  LoadingBlock,
  Modal,
  PageHeader,
  StatusBadge,
  Textarea,
  Timeline,
  useConfirm,
} from '../../components/ui';
import { useAuth } from '../../auth/AuthContext';
import { api } from '../../lib/api';
import { useMutation, useQuery } from '../../lib/hooks';
import { dateTime, money, relative } from '../../lib/format';
import { InvoiceDocument } from './components/InvoiceDocument';
import { InvoicePricingFields, useInvoicePricing, type PricingInitial } from './components/InvoicePricing';
import { RecordPaymentModal } from './components/RecordPaymentModal';
import { RefundModal, type RefundTarget } from './components/RefundModal';
import type { InvoiceDetail, Settings } from './types';
import {
  balanceDue,
  cancelBlocker,
  canTakePayment,
  discountLabel,
  invoiceTimeline,
  paymentDue,
  refundableAmount,
} from './utils';

export default function InvoiceDetailPage() {
  const { id = '' } = useParams();
  const { can } = useAuth();
  const confirm = useConfirm();
  const { data: invoice, loading, error, reload, setData } = useQuery<InvoiceDetail>(`/invoices/${id}`);
  const settings = useQuery<Settings>('/settings');
  const [editing, setEditing] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const [paying, setPaying] = useState(false);
  const [refunding, setRefunding] = useState<RefundTarget | null>(null);

  const issue = useMutation(() => api.post<InvoiceDetail>(`/invoices/${id}/issue`), {
    success: (inv) => `Invoice ${inv.invoiceNumber} issued — the customer has been notified`,
    onSuccess: setData,
  });

  const page = 'animate-fade-in space-y-6 p-4 sm:p-6 lg:p-8 print:space-y-0 print:p-0';
  if (loading && !invoice) {
    return (
      <div className={page}>
        <LoadingBlock label="Loading invoice…" />
      </div>
    );
  }
  if (!invoice) {
    return (
      <div className={page}>
        <Card>
          <ErrorState error={error ?? 'Invoice not found'} onRetry={reload} />
        </Card>
      </div>
    );
  }

  const order = invoice.serviceOrder;
  const customer = order.vehicle.customer;
  const balance = balanceDue(invoice);
  const due = paymentDue(invoice);
  const blocker = cancelBlocker(invoice);
  const isDraft = invoice.status === 'DRAFT';
  const canWrite = can('billing.write');
  const canPay = can('payments.write') && canTakePayment(invoice);
  const canRefund = can('payments.refund') && invoice.status !== 'CANCELLED';

  const onIssue = async () => {
    const ok = await confirm({
      title: `Issue ${invoice.invoiceNumber}?`,
      message: `The invoice is locked for editing, a due date is set from the workshop's payment terms, the job moves to Ready for delivery and ${customer.name} is notified. Total ${money(invoice.totalAmount)}.`,
      confirmLabel: 'Issue invoice',
      tone: 'primary',
    });
    if (ok) await issue.run();
  };

  return (
    <div className={page}>
      <style>{'@page { size: A4; margin: 12mm; }'}</style>

      <div className="no-print">
        <PageHeader
          title={invoice.invoiceNumber}
          subtitle={`${customer.name} · ${order.vehicle.registrationNumber} · ${order.orderNumber}`}
          icon={Receipt}
          breadcrumbs={[{ label: 'Invoices', to: '/invoices' }, { label: invoice.invoiceNumber }]}
          actions={
            <>
              <Button variant="outline" icon={Printer} onClick={() => window.print()}>
                Print / Save as PDF
              </Button>
              {isDraft && canWrite && (
                <Button variant="outline" icon={Pencil} onClick={() => setEditing(true)}>
                  Edit draft
                </Button>
              )}
              {canWrite && !blocker && (
                <Button variant="outline" icon={Ban} onClick={() => setCancelling(true)}>
                  Cancel invoice
                </Button>
              )}
              {isDraft && canWrite && (
                <Button icon={FileCheck2} loading={issue.loading} onClick={onIssue}>
                  Issue invoice
                </Button>
              )}
              {canPay && (
                <Button variant="success" icon={IndianRupee} onClick={() => setPaying(true)}>
                  Record payment
                </Button>
              )}
            </>
          }
        />
        <p className="-mt-2 flex items-center gap-2 text-xs text-slate-500">
          <Info size={14} aria-hidden /> To download a PDF, choose “Save as PDF” as the printer in the print dialog.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-3 print:block">
        <div className="xl:col-span-2">
          <InvoiceDocument
            invoice={invoice}
            settings={settings.data}
            settingsLoading={settings.loading}
            paymentAction={
              canRefund
                ? (p) => {
                    const refundable = refundableAmount(p);
                    return refundable > 0 ? (
                      <Button
                        size="sm"
                        variant="ghost"
                        icon={Undo2}
                        onClick={() =>
                          setRefunding({ ...p, refundable, invoiceNumber: invoice.invoiceNumber })
                        }
                      >
                        Refund
                      </Button>
                    ) : null;
                  }
                : undefined
            }
          />
          {settings.error && (
            <p className="no-print mt-3 text-sm text-amber-700">
              Workshop details could not be loaded ({settings.error.message}).{' '}
              <button type="button" className="font-medium underline" onClick={settings.reload}>
                Try again
              </button>
            </p>
          )}
        </div>

        <aside className="no-print space-y-6">
          <Card>
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-sm text-slate-500">{isDraft ? 'Draft total' : 'Balance due'}</p>
                <p className="mt-1 text-3xl font-semibold tracking-tight tabular-nums text-slate-900">
                  {money(isDraft ? invoice.totalAmount : balance)}
                </p>
                {due && <p className={`mt-1 text-sm ${due.overdue ? 'font-medium text-rose-600' : 'text-slate-500'}`}>{due.label}</p>}
              </div>
              <StatusBadge status={invoice.status} />
            </div>
            <dl className="mt-5 grid grid-cols-2 gap-3 text-sm">
              <div className="rounded-xl bg-slate-50 p-3">
                <dt className="text-xs text-slate-500">Invoice total</dt>
                <dd className="font-semibold tabular-nums text-slate-900">{money(invoice.totalAmount)}</dd>
              </div>
              <div className="rounded-xl bg-slate-50 p-3">
                <dt className="text-xs text-slate-500">Paid (net of refunds)</dt>
                <dd className="font-semibold tabular-nums text-emerald-700">{money(invoice.amountPaid)}</dd>
              </div>
            </dl>
            {isDraft && (
              <p className="mt-4 rounded-lg bg-sky-50 px-3 py-2 text-sm text-sky-800 ring-1 ring-sky-200">
                Drafts can still be repriced. Issue the invoice to start collecting payment.
              </p>
            )}
            {invoice.status === 'PAID' && (
              <p className="mt-4 rounded-lg bg-emerald-50 px-3 py-2 text-sm text-emerald-800 ring-1 ring-emerald-200">
                Fully paid — the vehicle can be delivered.
              </p>
            )}
            {canWrite && blocker && invoice.status !== 'CANCELLED' && (
              <p className="mt-4 text-xs text-slate-500">{blocker}</p>
            )}
          </Card>

          <Card title="Linked records" padded={false}>
            <ul className="divide-y divide-slate-100 text-sm">
              <LinkedRow icon={UserRound} label="Customer" value={customer.name} to={can('customers.read') ? `/customers/${customer.id}` : undefined} />
              <LinkedRow
                icon={CarFront}
                label="Vehicle"
                value={`${order.vehicle.registrationNumber} · ${order.vehicle.brand} ${order.vehicle.model}`}
                to={can('vehicles.read') ? `/vehicles/${order.vehicle.id}` : undefined}
              />
              <LinkedRow icon={ClipboardList} label="Job card" value={order.orderNumber} to={can('jobs.read') ? `/jobs/${order.id}` : undefined} />
            </ul>
          </Card>

          <Card title="Activity">
            <Timeline
              items={invoiceTimeline(invoice).map((e) => ({
                id: e.id,
                title: e.title,
                description: e.description,
                time: <span title={dateTime(e.at)}>{relative(e.at)}</span>,
                tone: e.tone,
              }))}
            />
          </Card>
        </aside>
      </div>

      {editing && <EditInvoiceModal invoice={invoice} onClose={() => setEditing(false)} onSaved={(inv) => { setData(inv); setEditing(false); }} />}

      <CancelInvoiceModal
        open={cancelling}
        invoice={invoice}
        onClose={() => setCancelling(false)}
        onCancelled={(inv) => {
          setData(inv);
          setCancelling(false);
        }}
      />

      <RecordPaymentModal
        open={paying}
        onClose={() => setPaying(false)}
        invoice={{ id: invoice.id, invoiceNumber: invoice.invoiceNumber, balance, customerName: customer.name }}
        onRecorded={() => {
          setPaying(false);
          reload();
        }}
      />

      <RefundModal
        payment={refunding}
        onClose={() => setRefunding(null)}
        onRefunded={() => {
          setRefunding(null);
          reload();
        }}
      />
    </div>
  );
}

function LinkedRow({ icon: Icon, label, value, to }: { icon: typeof UserRound; label: string; value: string; to?: string }) {
  const body = (
    <>
      <Icon size={16} className="shrink-0 text-slate-400" aria-hidden />
      <span className="w-20 shrink-0 text-slate-500">{label}</span>
      <span className={`min-w-0 truncate font-medium ${to ? 'text-brand-700' : 'text-slate-800'}`}>{value}</span>
    </>
  );
  return (
    <li>
      {to ? (
        <Link to={to} className="flex items-center gap-3 px-5 py-3 transition hover:bg-slate-50">
          {body}
        </Link>
      ) : (
        <div className="flex items-center gap-3 px-5 py-3">{body}</div>
      )}
    </li>
  );
}

function pricingInitial(inv: InvoiceDetail): PricingInitial {
  const base = { notes: inv.notes ?? '', currentRate: inv.taxRate };
  if (inv.discountRef) {
    return {
      ...base,
      mode: 'code',
      code: inv.discountRef.code,
      manual: '',
      currentCodeAmount: inv.discount,
      currentCodeLabel: `${inv.discountRef.name} · ${discountLabel(inv.discountRef)}`,
    };
  }
  if (inv.discount > 0) return { ...base, mode: 'manual', code: '', manual: String(inv.discount) };
  return { ...base, mode: 'none', code: '', manual: '' };
}

function EditInvoiceModal({ invoice, onClose, onSaved }: { invoice: InvoiceDetail; onClose: () => void; onSaved: (inv: InvoiceDetail) => void }) {
  const pricing = useInvoicePricing('edit', invoice.subtotal, pricingInitial(invoice));
  const save = useMutation((body: Record<string, unknown>) => api.patch<InvoiceDetail>(`/invoices/${invoice.id}`, body), {
    success: 'Draft invoice updated',
    onSuccess: onSaved,
  });

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const body = await pricing.buildPayload();
    if (body) await save.run(body);
  };

  return (
    <Modal
      open
      onClose={onClose}
      title={`Edit ${invoice.invoiceNumber}`}
      description="Lines are taken from the job card; adjust the discount, tax rate or notes."
      size="md"
      footer={
        <>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" form="edit-invoice-form" loading={save.loading} disabled={pricing.check.status === 'checking'}>
            Save & recalculate
          </Button>
        </>
      }
    >
      <form id="edit-invoice-form" onSubmit={submit}>
        <InvoicePricingFields pricing={pricing} />
      </form>
    </Modal>
  );
}

function CancelInvoiceModal({
  open,
  invoice,
  onClose,
  onCancelled,
}: {
  open: boolean;
  invoice: InvoiceDetail;
  onClose: () => void;
  onCancelled: (inv: InvoiceDetail) => void;
}) {
  const [reason, setReason] = useState('');
  const cancel = useMutation(
    () => api.post<InvoiceDetail>(`/invoices/${invoice.id}/cancel`, reason.trim() ? { reason: reason.trim() } : {}),
    { success: `Invoice ${invoice.invoiceNumber} cancelled`, onSuccess: onCancelled },
  );
  const wasIssued = invoice.status !== 'DRAFT';

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={`Cancel ${invoice.invoiceNumber}?`}
      size="sm"
      footer={
        <>
          <Button variant="outline" onClick={onClose}>
            Keep invoice
          </Button>
          <Button variant="danger" icon={Ban} loading={cancel.loading} onClick={() => void cancel.run()}>
            Cancel invoice
          </Button>
        </>
      }
    >
      <div className="space-y-4 text-sm text-slate-600">
        <p>
          The invoice is voided and kept for the record.
          {wasIssued
            ? ' The job returns to Completed so a corrected invoice can be generated, and any discount use is released.'
            : ' A new invoice can be generated for the job afterwards.'}
        </p>
        {invoice.discountRef && <Badge tone="amber">Discount {invoice.discountRef.code} applied</Badge>}
        <Textarea
          label="Reason"
          rows={2}
          maxLength={500}
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          placeholder="Optional — recorded in the activity log and job history"
        />
      </div>
    </Modal>
  );
}
