import type { ReactNode } from 'react';
import { Gauge } from 'lucide-react';
import { Skeleton, cx } from '../../../components/ui';
import { date, dateTime, money, num, titleCase } from '../../../lib/format';
import type { InvoiceDetail, InvoiceLine, InvoicePayment, Settings } from '../types';
import { amountInWords, balanceDue, PAYMENT_METHOD_LABEL, percent, round2 } from '../utils';

interface Props {
  invoice: InvoiceDetail;
  settings?: Settings;
  settingsLoading?: boolean;
  /** Screen-only controls next to each payment (e.g. Refund); hidden when printing. */
  paymentAction?: (payment: InvoicePayment) => ReactNode;
}

const stamp: Partial<Record<InvoiceDetail['status'], { text: string; className: string }>> = {
  DRAFT: { text: 'Draft', className: 'text-slate-400/25' },
  CANCELLED: { text: 'Cancelled', className: 'text-rose-500/20' },
  PAID: { text: 'Paid', className: 'text-emerald-500/15' },
};

/** The tax invoice as the customer receives it — designed to print on A4. */
export function InvoiceDocument({ invoice, settings, settingsLoading, paymentAction }: Props) {
  const order = invoice.serviceOrder;
  const vehicle = order.vehicle;
  const customer = vehicle.customer;
  const labour = invoice.items.filter((i) => i.type === 'LABOUR');
  const parts = invoice.items.filter((i) => i.type !== 'LABOUR');
  const taxable = round2(invoice.subtotal - invoice.discount);
  const balance = balanceDue(invoice);
  const mark = stamp[invoice.status];

  return (
    <article
      className="print-full relative overflow-hidden rounded-2xl border border-slate-200/70 bg-white shadow-sm print:overflow-visible print:rounded-none"
      style={{ WebkitPrintColorAdjust: 'exact', printColorAdjust: 'exact' }}
      aria-label={`Tax invoice ${invoice.invoiceNumber}`}
    >
      <div className="h-1.5 bg-gradient-to-r from-brand-600 via-brand-500 to-amber-400" aria-hidden />
      {mark && (
        <span
          className={cx(
            'pointer-events-none absolute left-1/2 top-[38%] -translate-x-1/2 -translate-y-1/2 -rotate-[24deg] select-none text-[7rem] font-black uppercase tracking-widest',
            mark.className,
          )}
          aria-hidden
        >
          {mark.text}
        </span>
      )}

      <div className="relative space-y-8 p-6 sm:p-10 print:p-0 print:pt-4">
        {/* ── header */}
        <header className="flex flex-col gap-6 sm:flex-row sm:items-start sm:justify-between print:flex-row">
          <div className="min-w-0">
            <div className="flex items-center gap-3">
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-slate-900 text-white">
                <Gauge size={22} aria-hidden />
              </span>
              <div className="min-w-0">
                {settingsLoading && !settings ? (
                  <Skeleton className="h-5 w-48" />
                ) : (
                  <p className="text-xl font-bold tracking-tight text-slate-900">{settings?.workshopName ?? 'Workshop'}</p>
                )}
                {settings?.tagline && <p className="text-xs text-slate-500">{settings.tagline}</p>}
              </div>
            </div>
            {settings && (
              <address className="mt-4 space-y-0.5 text-sm not-italic leading-relaxed text-slate-600">
                {settings.address && <p>{settings.address}</p>}
                <p>{[settings.phone, settings.email].filter(Boolean).join(' · ')}</p>
                {settings.gstNumber && (
                  <p>
                    GSTIN: <span className="font-mono font-medium text-slate-800">{settings.gstNumber}</span>
                  </p>
                )}
              </address>
            )}
          </div>
          <div className="sm:text-right print:text-right">
            <p className="text-2xl font-semibold uppercase tracking-[0.12em] text-slate-900">Tax invoice</p>
            <p className="mt-1 font-mono text-sm font-medium text-brand-700">{invoice.invoiceNumber}</p>
            <dl className="mt-3 grid grid-cols-[auto_auto] justify-start gap-x-4 gap-y-1 text-sm sm:justify-end print:justify-end">
              <dt className="text-slate-500">Invoice date</dt>
              <dd className="font-medium text-slate-800">{invoice.issuedAt ? date(invoice.issuedAt) : 'Not issued yet'}</dd>
              {invoice.dueAt && (
                <>
                  <dt className="text-slate-500">Due date</dt>
                  <dd className="font-medium text-slate-800">{date(invoice.dueAt)}</dd>
                </>
              )}
              <dt className="text-slate-500">Job card</dt>
              <dd className="font-medium text-slate-800">{order.orderNumber}</dd>
              <dt className="text-slate-500">Status</dt>
              <dd className="font-medium text-slate-800">{titleCase(invoice.status)}</dd>
            </dl>
          </div>
        </header>

        {/* ── parties */}
        <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 print:grid-cols-2">
          <div className="rounded-xl bg-slate-50 p-4 ring-1 ring-slate-200/70">
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Billed to</p>
            <p className="mt-2 font-semibold text-slate-900">{customer.name}</p>
            <div className="mt-1 space-y-0.5 text-sm text-slate-600">
              <p>{customer.phone}</p>
              {customer.email && <p>{customer.email}</p>}
              {(customer.address || customer.city) && <p>{[customer.address, customer.city].filter(Boolean).join(', ')}</p>}
            </div>
          </div>
          <div className="rounded-xl bg-slate-50 p-4 ring-1 ring-slate-200/70">
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Vehicle</p>
            <p className="mt-2 font-mono font-semibold tracking-wider text-slate-900">{vehicle.registrationNumber}</p>
            <div className="mt-1 space-y-0.5 text-sm text-slate-600">
              <p>{[vehicle.brand, vehicle.model, vehicle.variant].filter(Boolean).join(' ')}</p>
              <p>
                {[
                  vehicle.manufacturingYear,
                  vehicle.fuelType,
                  order.odometerReading != null ? `${num(order.odometerReading)} km` : null,
                ]
                  .filter(Boolean)
                  .join(' · ')}
              </p>
              {order.mechanic && <p>Technician: {order.mechanic.name}</p>}
            </div>
          </div>
        </section>

        {/* ── lines */}
        <section className="overflow-x-auto">
          <table className="w-full min-w-[560px] text-sm">
            <thead>
              <tr className="border-b-2 border-slate-900 text-left text-xs font-semibold uppercase tracking-wide text-slate-600">
                <th className="w-10 py-2 pr-2">#</th>
                <th className="py-2 pr-4">Description</th>
                <th className="py-2 pr-4 text-right">Qty / hrs</th>
                <th className="py-2 pr-4 text-right">Rate</th>
                <th className="py-2 text-right">Amount</th>
              </tr>
            </thead>
            <LineGroup title="Labour" lines={labour} total={invoice.labourTotal} start={1} unit="h" />
            <LineGroup title="Parts" lines={parts} total={invoice.partsTotal} start={labour.length + 1} />
          </table>
          {invoice.items.length === 0 && (
            <p className="py-6 text-center text-sm text-slate-500">No labour or parts were recorded on this job.</p>
          )}
        </section>

        {/* ── totals */}
        <section className="flex flex-col gap-6 sm:flex-row sm:items-start sm:justify-between print:flex-row">
          <div className="max-w-sm space-y-3 text-sm">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Amount in words</p>
              <p className="mt-1 font-medium text-slate-800">{amountInWords(invoice.totalAmount)}</p>
            </div>
            {invoice.notes && (
              <div>
                <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Notes</p>
                <p className="mt-1 whitespace-pre-line text-slate-700">{invoice.notes}</p>
              </div>
            )}
          </div>
          <dl className="w-full space-y-1.5 text-sm sm:w-72 print:w-72">
            <Total label="Subtotal" value={money(invoice.subtotal)} />
            {invoice.discount > 0 && (
              <Total
                label={invoice.discountRef ? `Discount (${invoice.discountRef.code})` : 'Discount'}
                value={`− ${money(invoice.discount)}`}
              />
            )}
            {invoice.discount > 0 && <Total label="Taxable amount" value={money(taxable)} />}
            <Total label={`Tax @ ${percent(invoice.taxRate)}`} value={money(invoice.taxAmount)} />
            <div className="flex items-center justify-between border-t-2 border-slate-900 pt-2 text-base font-bold text-slate-900">
              <dt>Total</dt>
              <dd className="tabular-nums">{money(invoice.totalAmount)}</dd>
            </div>
            {invoice.status !== 'DRAFT' && invoice.status !== 'CANCELLED' && (
              <>
                <Total label="Amount paid" value={money(invoice.amountPaid)} />
                <div className="flex items-center justify-between rounded-lg bg-slate-900 px-3 py-2 font-semibold text-white">
                  <dt>Balance due</dt>
                  <dd className="tabular-nums">{money(balance)}</dd>
                </div>
              </>
            )}
          </dl>
        </section>

        {/* ── payments */}
        {invoice.payments.length > 0 && (
          <section>
            <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-500">Payments</p>
            <div className="overflow-x-auto rounded-xl ring-1 ring-slate-200/70">
              <table className="w-full min-w-[560px] text-sm">
                <thead className="bg-slate-50 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
                  <tr>
                    <th className="px-3 py-2">Date</th>
                    <th className="px-3 py-2">Receipt</th>
                    <th className="px-3 py-2">Method</th>
                    <th className="px-3 py-2">Reference</th>
                    <th className="px-3 py-2 text-right">Amount</th>
                    {paymentAction && <th className="no-print px-3 py-2" aria-label="Actions" />}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {invoice.payments.map((p) => (
                    <PaymentRows key={p.id} payment={p} action={paymentAction} />
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        )}

        <footer className="flex flex-col gap-6 border-t border-slate-200 pt-6 text-xs text-slate-500 sm:flex-row sm:items-end sm:justify-between print:flex-row">
          <div className="space-y-1">
            <p className="font-medium text-slate-700">Thank you for choosing {settings?.workshopName ?? 'us'}.</p>
            <p>This is a computer-generated invoice.</p>
          </div>
          <div className="text-center sm:text-right print:text-right">
            <div className="mb-1 h-10" aria-hidden />
            <p className="border-t border-slate-300 pt-1">Authorised signatory</p>
          </div>
        </footer>
      </div>
    </article>
  );
}

function LineGroup({ title, lines, total, start, unit }: { title: string; lines: InvoiceLine[]; total: number; start: number; unit?: string }) {
  if (lines.length === 0) return null;
  return (
    <tbody className="divide-y divide-slate-100">
      <tr>
        <td colSpan={5} className="pb-1 pt-4 text-xs font-semibold uppercase tracking-wide text-slate-500">
          {title}
        </td>
      </tr>
      {lines.map((l, i) => (
        <tr key={l.id} className="align-top">
          <td className="py-2 pr-2 tabular-nums text-slate-400">{start + i}</td>
          <td className="py-2 pr-4 text-slate-800">{l.description}</td>
          <td className="py-2 pr-4 text-right tabular-nums text-slate-600">
            {num(l.quantity)}
            {unit ? ` ${unit}` : ''}
          </td>
          <td className="py-2 pr-4 text-right tabular-nums text-slate-600">{money(l.unitPrice)}</td>
          <td className="py-2 text-right font-medium tabular-nums text-slate-900">{money(l.amount)}</td>
        </tr>
      ))}
      <tr>
        <td colSpan={4} className="py-2 pr-4 text-right text-xs font-medium text-slate-500">
          {title} total
        </td>
        <td className="py-2 text-right font-semibold tabular-nums text-slate-900">{money(total)}</td>
      </tr>
    </tbody>
  );
}

function Total({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-center justify-between text-slate-600">
      <dt>{label}</dt>
      <dd className="tabular-nums text-slate-900">{value}</dd>
    </div>
  );
}

function PaymentRows({ payment: p, action }: { payment: InvoicePayment; action?: (p: InvoicePayment) => ReactNode }) {
  const cols = action ? 6 : 5;
  return (
    <>
      <tr>
        <td className="whitespace-nowrap px-3 py-2 text-slate-600">{dateTime(p.paidAt ?? p.createdAt)}</td>
        <td className="px-3 py-2 font-mono text-xs text-slate-700">{p.paymentNumber ?? '—'}</td>
        <td className="px-3 py-2 text-slate-700">
          {PAYMENT_METHOD_LABEL[p.method]}
          {p.status !== 'COMPLETED' && <span className="ml-1 text-xs text-slate-500">({titleCase(p.status)})</span>}
        </td>
        <td className="px-3 py-2 font-mono text-xs text-slate-600">{p.transactionId ?? '—'}</td>
        <td className="px-3 py-2 text-right font-medium tabular-nums text-slate-900">{money(p.amount)}</td>
        {action && <td className="no-print px-3 py-2 text-right">{action(p)}</td>}
      </tr>
      {(p.refunds ?? []).map((r) => (
        <tr key={r.id} className="bg-violet-50/40">
          <td className="whitespace-nowrap px-3 py-1.5 pl-6 text-xs text-slate-500">{dateTime(r.createdAt)}</td>
          <td colSpan={3} className="px-3 py-1.5 text-xs text-violet-800">
            Refund — {r.reason}
            {r.processedBy && <span className="text-slate-500"> · by {r.processedBy}</span>}
          </td>
          <td className="px-3 py-1.5 text-right text-xs font-medium tabular-nums text-violet-800">− {money(r.amount)}</td>
          {cols === 6 && <td className="no-print" />}
        </tr>
      ))}
    </>
  );
}
