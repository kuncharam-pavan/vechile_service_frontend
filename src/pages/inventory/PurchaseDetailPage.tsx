import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { AlertTriangle, Ban, PackageCheck, Pencil, Printer, Send, ShoppingCart } from 'lucide-react';
import {
  Button,
  Card,
  DescriptionList,
  ErrorState,
  LoadingBlock,
  Modal,
  PageHeader,
  StatusBadge,
  Timeline,
  cx,
  useConfirm,
  type TimelineItem,
} from '../../components/ui';
import { useAuth } from '../../auth/AuthContext';
import { api } from '../../lib/api';
import { useMutation, useQuery } from '../../lib/hooks';
import { date, dateTime, money, num, titleCase } from '../../lib/format';
import type { Settings } from '../../lib/types';
import { PurchaseOrderForm } from './components/PurchaseOrderForm';
import type { PurchaseOrder, PurchasePayload, PurchaseUpdatePayload, Supplier } from './types';
import { buildPurchaseUpdatePayload, isPurchaseOverdue, purchaseTimeline, purchaseUnits, type PurchaseStep } from './utils';

const STEP_TONE: Record<PurchaseStep['state'], TimelineItem['tone']> = {
  done: 'green',
  current: 'orange',
  upcoming: 'gray',
  cancelled: 'red',
};

function stepTime(step: PurchaseStep): string {
  if (step.id === 'received' && step.state === 'current') return step.at ? `Expected ${date(step.at)}` : 'No delivery date set';
  if (!step.at) return step.state === 'upcoming' ? 'Pending' : '—';
  return dateTime(step.at);
}

function isFullSupplier(s: PurchaseOrder['supplier']): s is Supplier {
  return Boolean(s && 'isActive' in s);
}

export default function PurchaseDetailPage() {
  const { id = '' } = useParams();
  const { can } = useAuth();
  const confirm = useConfirm();
  const [editing, setEditing] = useState(false);
  const { data: po, loading, error, reload } = useQuery<PurchaseOrder>(id ? `/purchases/${id}` : null);
  const settings = useQuery<Settings>('/settings');

  const update = useMutation((body: PurchaseUpdatePayload) => api.patch<PurchaseOrder>(`/purchases/${id}`, body), {
    success: (p) => `Draft ${p.poNumber} updated`,
    onSuccess: () => {
      setEditing(false);
      reload();
    },
  });
  const place = useMutation(() => api.post<PurchaseOrder>(`/purchases/${id}/order`), {
    success: (p) => `${p.poNumber} placed with the supplier`,
    onSuccess: reload,
  });
  const receive = useMutation(() => api.post<PurchaseOrder>(`/purchases/${id}/receive`), {
    success: (p) => `${p.poNumber} received — stock updated`,
    onSuccess: reload,
  });
  const cancel = useMutation(() => api.post<PurchaseOrder>(`/purchases/${id}/cancel`), {
    success: (p) => `${p.poNumber} cancelled`,
    onSuccess: reload,
  });

  const page = 'animate-fade-in space-y-6 p-4 sm:p-6 lg:p-8 print:space-y-0 print:p-0';
  if (loading && !po) {
    return (
      <div className={page}>
        <LoadingBlock label="Loading purchase order…" />
      </div>
    );
  }
  if (!po) {
    return (
      <div className={page}>
        <PageHeader title="Purchase order" icon={ShoppingCart} breadcrumbs={[{ label: 'Purchases', to: '/purchases' }, { label: 'Not found' }]} />
        <Card>
          <ErrorState error={error ?? 'Purchase order not found'} onRetry={reload} />
        </Card>
      </div>
    );
  }

  const items = po.items ?? [];
  const units = purchaseUnits(items);
  const supplier = po.supplier;
  const fullSupplier = isFullSupplier(supplier) ? supplier : null;
  const supplierInactive = fullSupplier ? !fullSupplier.isActive : false;
  const overdue = isPurchaseOverdue(po);
  const canWrite = can('purchases.write');
  const canSeeParts = can('inventory.read');
  const isDraft = po.status === 'DRAFT';
  const isOrdered = po.status === 'ORDERED';
  const busy = place.loading || receive.loading || cancel.loading;
  const placeBlocker = items.length === 0 ? 'Add at least one item before placing the order.' : supplierInactive ? `${supplier?.name ?? 'The supplier'} is inactive — reactivate the supplier or choose another one.` : null;
  const steps = purchaseTimeline(po);

  const onPlace = async () => {
    const ok = await confirm({
      title: `Place ${po.poNumber}?`,
      message: `The order is sent to ${supplier?.name ?? 'the supplier'} for ${num(units)} units (${money(po.totalAmount)}). The order date becomes today and the order can no longer be edited.`,
      confirmLabel: 'Place order',
      tone: 'primary',
    });
    if (ok) await place.run();
  };
  const onReceive = async () => {
    const ok = await confirm({
      title: `Receive ${po.poNumber} into stock?`,
      message: `${num(units)} units across ${items.length} part${items.length === 1 ? '' : 's'} are added to stock, and each part's cost price is updated to the unit cost on this order.`,
      confirmLabel: 'Receive into stock',
      tone: 'primary',
    });
    if (ok) await receive.run();
  };
  const onCancel = async () => {
    const ok = await confirm({
      title: `Cancel ${po.poNumber}?`,
      message: isOrdered
        ? `Let ${supplier?.name ?? 'the supplier'} know the order is cancelled. Nothing is added to stock and this cannot be undone.`
        : 'The draft is closed and cannot be edited or placed afterwards.',
      confirmLabel: 'Cancel order',
    });
    if (ok) await cancel.run();
  };

  // Only changed fields are sent; a cleared expected date or cleared notes go out as null.
  const onEdit = (payload: PurchasePayload) => update.run(buildPurchaseUpdatePayload(po, payload));

  return (
    <div className={page}>
      <style>{'@page { size: A4; margin: 12mm; }'}</style>

      <div className="no-print space-y-4">
        <PageHeader
          title={po.poNumber}
          subtitle={`${supplier?.name ?? 'Supplier'} · ${num(units)} units · ${money(po.totalAmount)}`}
          icon={ShoppingCart}
          breadcrumbs={[{ label: 'Purchases', to: '/purchases' }, { label: po.poNumber }]}
          actions={
            <>
              <Button variant="outline" icon={Printer} onClick={() => window.print()}>
                Print
              </Button>
              {canWrite && isDraft && (
                <>
                  <Button variant="outline" icon={Pencil} onClick={() => setEditing(true)} disabled={busy}>
                    Edit draft
                  </Button>
                  <Button variant="ghost" icon={Ban} onClick={onCancel} loading={cancel.loading} disabled={busy && !cancel.loading}>
                    Cancel
                  </Button>
                  <Button icon={Send} onClick={onPlace} loading={place.loading} disabled={Boolean(placeBlocker) || (busy && !place.loading)}>
                    Place order
                  </Button>
                </>
              )}
              {canWrite && isOrdered && (
                <>
                  <Button variant="ghost" icon={Ban} onClick={onCancel} loading={cancel.loading} disabled={busy && !cancel.loading}>
                    Cancel order
                  </Button>
                  <Button variant="success" icon={PackageCheck} onClick={onReceive} loading={receive.loading} disabled={busy && !receive.loading}>
                    Receive into stock
                  </Button>
                </>
              )}
            </>
          }
        />

        {canWrite && isDraft && placeBlocker && (
          <div className="flex items-start gap-2 rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-800 ring-1 ring-amber-200">
            <AlertTriangle size={16} className="mt-0.5 shrink-0" aria-hidden />
            <span>{placeBlocker}</span>
          </div>
        )}
        {overdue && (
          <div className="flex items-start gap-2 rounded-xl bg-rose-50 px-4 py-3 text-sm text-rose-800 ring-1 ring-rose-200" role="status">
            <AlertTriangle size={16} className="mt-0.5 shrink-0" aria-hidden />
            <span>
              Delivery was expected on {date(po.expectedAt)}. Follow up with {supplier?.name ?? 'the supplier'}
              {fullSupplier?.phone ? ` on ${fullSupplier.phone}` : ''}.
            </span>
          </div>
        )}
      </div>

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-3 print:block">
        <Card className="print-full xl:col-span-2" padded={false}>
          <article className="space-y-8 p-5 sm:p-8 print:p-0">
            <header className="flex flex-col gap-6 border-b border-slate-200 pb-6 sm:flex-row sm:items-start sm:justify-between">
              <div className="min-w-0">
                <p className="text-xl font-bold tracking-tight text-slate-900">{settings.data?.workshopName ?? 'Workshop'}</p>
                {settings.data && (
                  <div className="mt-1 space-y-0.5 text-xs text-slate-500">
                    {settings.data.address && <p>{settings.data.address}</p>}
                    <p>{[settings.data.phone, settings.data.email].filter(Boolean).join(' · ')}</p>
                    {settings.data.gstNumber && (
                      <p>
                        GSTIN: <span className="font-mono text-slate-700">{settings.data.gstNumber}</span>
                      </p>
                    )}
                  </div>
                )}
              </div>
              <div className="sm:text-right">
                <p className="text-xs font-semibold uppercase tracking-widest text-brand-600">Purchase order</p>
                <p className="mt-1 font-mono text-lg font-semibold text-slate-900">{po.poNumber}</p>
                <div className="mt-2 sm:flex sm:justify-end">
                  <StatusBadge status={po.status} />
                </div>
              </div>
            </header>

            <section className="grid grid-cols-1 gap-6 sm:grid-cols-2">
              <div>
                <h2 className="text-xs font-semibold uppercase tracking-wide text-slate-400">Supplier</h2>
                <p className="mt-1.5 font-semibold text-slate-900">{supplier?.name ?? '—'}</p>
                {fullSupplier && (
                  <div className="mt-1 space-y-0.5 text-sm text-slate-600">
                    {fullSupplier.contactPerson && <p>Attn: {fullSupplier.contactPerson}</p>}
                    {fullSupplier.address && <p className="whitespace-pre-line">{fullSupplier.address}</p>}
                    {(fullSupplier.phone || fullSupplier.email) && (
                      <p>{[fullSupplier.phone, fullSupplier.email].filter(Boolean).join(' · ')}</p>
                    )}
                    {fullSupplier.gstNumber && (
                      <p>
                        GSTIN: <span className="font-mono">{fullSupplier.gstNumber}</span>
                      </p>
                    )}
                    {supplierInactive && <p className="no-print font-medium text-amber-700">Supplier is inactive</p>}
                  </div>
                )}
              </div>
              <DescriptionList
                columns={2}
                items={[
                  { label: isDraft ? 'Drafted' : 'Order date', value: date(isDraft ? po.createdAt : po.orderDate) },
                  {
                    label: 'Expected delivery',
                    value: po.expectedAt ? (
                      <span className={cx(overdue && 'font-semibold text-rose-600')}>{date(po.expectedAt)}</span>
                    ) : (
                      'Not set'
                    ),
                  },
                  { label: 'Received', value: po.receivedAt ? dateTime(po.receivedAt) : '—' },
                  { label: 'Status', value: titleCase(po.status) },
                ]}
              />
            </section>

            <section>
              <h2 className="mb-3 text-xs font-semibold uppercase tracking-wide text-slate-400">Items</h2>
              {items.length === 0 ? (
                <p className="rounded-xl border border-dashed border-slate-200 px-4 py-8 text-center text-sm text-slate-500">
                  No items on this draft yet.{canWrite && isDraft ? ' Use “Edit draft” to add parts.' : ''}
                </p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[560px] text-sm">
                    <thead>
                      <tr className="border-b border-slate-200 text-left text-xs uppercase tracking-wide text-slate-500">
                        <th scope="col" className="w-10 py-2 pr-2 font-medium">#</th>
                        <th scope="col" className="py-2 pr-3 font-medium">Part</th>
                        <th scope="col" className="no-print py-2 pr-3 text-right font-medium">In stock</th>
                        <th scope="col" className="py-2 pr-3 text-right font-medium">Qty</th>
                        <th scope="col" className="py-2 pr-3 text-right font-medium">Unit cost</th>
                        <th scope="col" className="py-2 text-right font-medium">Amount</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {items.map((item, index) => {
                        const stock = item.part?.availableStock;
                        return (
                          <tr key={item.id} className="align-top">
                            <td className="py-2.5 pr-2 tabular-nums text-slate-400">{index + 1}</td>
                            <td className="py-2.5 pr-3">
                              {canSeeParts && item.part?.partCode ? (
                                <Link
                                  to={`/inventory/parts?search=${encodeURIComponent(item.part.partCode)}`}
                                  className="font-medium text-slate-900 hover:text-brand-600 print:text-slate-900"
                                >
                                  {item.part.partName}
                                </Link>
                              ) : (
                                <span className="font-medium text-slate-900">{item.part?.partName ?? 'Part'}</span>
                              )}
                              {item.part?.partCode && <p className="font-mono text-xs text-slate-500">{item.part.partCode}</p>}
                            </td>
                            <td className="no-print py-2.5 pr-3 text-right tabular-nums text-slate-500">
                              {stock === undefined ? '—' : (
                                <>
                                  {num(stock)}
                                  {isOrdered && <span className="block text-xs text-emerald-600">→ {num(stock + item.quantity)}</span>}
                                </>
                              )}
                            </td>
                            <td className="py-2.5 pr-3 text-right tabular-nums">{num(item.quantity)}</td>
                            <td className="py-2.5 pr-3 text-right tabular-nums">{money(item.unitCost)}</td>
                            <td className="py-2.5 text-right font-medium tabular-nums text-slate-900">{money(item.amount)}</td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </section>

            <section className="flex flex-col gap-6 sm:flex-row sm:items-start sm:justify-between">
              <div className="max-w-md text-sm">
                {po.notes ? (
                  <>
                    <h2 className="text-xs font-semibold uppercase tracking-wide text-slate-400">Notes</h2>
                    <p className="mt-1.5 whitespace-pre-line text-slate-700">{po.notes}</p>
                  </>
                ) : null}
              </div>
              <dl className="w-full space-y-1.5 text-sm sm:w-64">
                <div className="flex justify-between text-slate-600">
                  <dt>Line items</dt>
                  <dd className="tabular-nums">{num(items.length)}</dd>
                </div>
                <div className="flex justify-between text-slate-600">
                  <dt>Total units</dt>
                  <dd className="tabular-nums">{num(units)}</dd>
                </div>
                <div className="flex justify-between border-t border-slate-200 pt-2 text-base font-semibold text-slate-900">
                  <dt>Order total</dt>
                  <dd className="tabular-nums">{money(po.totalAmount)}</dd>
                </div>
              </dl>
            </section>

            <footer className="hidden border-t border-slate-200 pt-6 text-xs text-slate-500 print:flex print:justify-between">
              <p>Please quote {po.poNumber} on your invoice and delivery challan.</p>
              <p className="text-right">
                Authorised signatory
                <br />
                <span className="font-medium text-slate-700">{settings.data?.workshopName ?? ''}</span>
              </p>
            </footer>
          </article>
        </Card>

        <aside className="no-print space-y-6">
          <Card title="Status">
            <Timeline
              items={steps.map((s) => ({
                id: s.id,
                title: s.label,
                time: stepTime(s),
                tone: STEP_TONE[s.state],
              }))}
            />
          </Card>
          {isOrdered && items.length > 0 && (
            <Card title="On receipt">
              <p className="text-sm text-slate-600">
                Receiving adds <span className="font-semibold text-slate-900">{num(units)} units</span> across {num(items.length)}{' '}
                part{items.length === 1 ? '' : 's'}, records a purchase stock movement for each and updates part cost prices to
                the unit costs above.
              </p>
            </Card>
          )}
          {po.status === 'RECEIVED' && canSeeParts && (
            <Card title="Stock">
              <p className="text-sm text-slate-600">
                These parts were added to stock on {date(po.receivedAt)}.{' '}
                <Link to="/inventory/movements" className="font-medium text-brand-600 hover:underline">
                  View stock movements
                </Link>
              </p>
            </Card>
          )}
          {settings.error && (
            <p className="text-xs text-amber-700">Workshop details could not be loaded for the printout ({settings.error.message}).</p>
          )}
        </aside>
      </div>

      <Modal
        open={editing}
        onClose={() => setEditing(false)}
        title={`Edit ${po.poNumber}`}
        description="Changing the items replaces the whole list. Drafts can be edited until the order is placed."
        size="xl"
      >
        {editing && <PurchaseOrderForm initial={po} submitLabel="Save draft" onCancel={() => setEditing(false)} onSubmit={onEdit} />}
      </Modal>
    </div>
  );
}
