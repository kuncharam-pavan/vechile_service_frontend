import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  Bell,
  CalendarPlus,
  Car,
  ClipboardList,
  Gauge,
  History,
  Pencil,
  Phone,
  ShieldCheck,
  Star,
  Trash2,
  UserRound,
  Wrench,
} from 'lucide-react';
import {
  Badge,
  Button,
  Card,
  DescriptionList,
  EmptyState,
  ErrorState,
  LoadingBlock,
  PageHeader,
  Skeleton,
  StatCard,
  StatusBadge,
  useConfirm,
} from '../../components/ui';
import { CarIllustration } from '../../components/illustrations';
import { useAuth } from '../../auth/AuthContext';
import { api } from '../../lib/api';
import { useMutation, useQuery } from '../../lib/hooks';
import { date, dateTime, money, num, relative, titleCase } from '../../lib/format';
import { DueBadge } from './components/DueBadge';
import { LinkButton } from './components/LinkButton';
import { PlateBadge } from './components/PlateBadge';
import { VehicleFormModal } from './components/VehicleFormModal';
import { VehicleWalkInModal } from './components/VehicleWalkInModal';
import type { HistoryOrder, VehicleDetail, VehicleHistory } from './types';
import { nextServiceReminder, openJob, serviceHistoryCopy, vehicleSpecLine, vehicleTitle } from './utils';
import { vehicleTypeLabel } from './vehicleFields';

function orderTotal(o: HistoryOrder): number {
  if (o.invoice) return o.invoice.totalAmount;
  const labour = o.labourLines.reduce((s, l) => s + l.amount, 0);
  const parts = o.partUsages.reduce((s, p) => s + p.quantity * p.unitPrice, 0);
  return labour + parts;
}

export default function VehicleDetailPage() {
  const { id = '' } = useParams();
  const navigate = useNavigate();
  const { can, user } = useAuth();
  const confirm = useConfirm();
  const [editing, setEditing] = useState(false);
  const [walkIn, setWalkIn] = useState(false);

  const { data: vehicle, loading, error, reload } = useQuery<VehicleDetail>(id ? `/vehicles/${id}` : null);
  const canHistory = can('jobs.read');
  const history = useQuery<VehicleHistory>(id && canHistory ? `/vehicles/${id}/history` : null);

  const remove = useMutation(() => api.del<{ id: string }>(`/vehicles/${id}`), {
    success: 'Vehicle deleted',
    onSuccess: () => navigate('/vehicles', { replace: true }),
  });

  const page = 'animate-fade-in space-y-6 p-4 sm:p-6 lg:p-8';
  if (loading && !vehicle) {
    return (
      <div className={page}>
        <LoadingBlock label="Loading vehicle…" />
      </div>
    );
  }
  if (!vehicle) {
    return (
      <div className={page}>
        <PageHeader title="Vehicle" icon={Car} breadcrumbs={[{ label: 'Vehicles', to: '/vehicles' }, { label: 'Not found' }]} />
        <Card>
          <ErrorState error={error ?? 'Vehicle not found'} onRetry={reload} />
        </Card>
      </div>
    );
  }

  const customer = vehicle.customer;
  const orders = history.data?.orders ?? [];
  const summary = history.data?.summary;
  const active = openJob(orders);
  const next = nextServiceReminder(vehicle.reminders);
  const visits = vehicle._count?.serviceOrders ?? 0;
  const deleteBlocked = visits > 0 || vehicle.bookings.length > 0;
  const canWrite = can('vehicles.write');
  const canBook = can('bookings.write');
  const canWalkIn = can('jobs.write');
  const canDelete = can('vehicles.delete');
  const canCustomers = can('customers.read');
  const canInvoices = can('billing.read');
  const historyCopy = serviceHistoryCopy(user?.role);

  const onDelete = async () => {
    const ok = await confirm({
      title: `Delete ${vehicle.registrationNumber}?`,
      message: 'The vehicle and its service reminders are removed permanently. This cannot be undone.',
      confirmLabel: 'Delete vehicle',
    });
    if (ok) await remove.run();
  };

  return (
    <div className={page}>
      <PageHeader
        title={vehicle.registrationNumber}
        subtitle={`${vehicleTitle(vehicle)} · ${customer.name}`}
        icon={Car}
        breadcrumbs={[{ label: 'Vehicles', to: '/vehicles' }, { label: vehicle.registrationNumber }]}
        actions={
          <>
            {canBook && (
              <LinkButton
                to={`/bookings?new=1&customerId=${encodeURIComponent(customer.id)}&vehicleId=${encodeURIComponent(vehicle.id)}`}
                icon={CalendarPlus}
              >
                Book service
              </LinkButton>
            )}
            {canWalkIn && !active && (
              <Button variant="outline" icon={ClipboardList} onClick={() => setWalkIn(true)} disabled={history.loading}>
                Walk-in
              </Button>
            )}
            {canWrite && (
              <Button variant="outline" icon={Pencil} onClick={() => setEditing(true)}>
                Edit
              </Button>
            )}
            {canDelete && (
              <Button
                variant="ghost"
                icon={Trash2}
                onClick={onDelete}
                loading={remove.loading}
                disabled={deleteBlocked}
                title={deleteBlocked ? 'Vehicles with bookings or service history cannot be deleted' : undefined}
              >
                Delete
              </Button>
            )}
          </>
        }
      />

      {active && (
        <div className="flex flex-col gap-3 rounded-2xl bg-brand-50 px-5 py-4 ring-1 ring-brand-200 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-3">
            <Wrench size={20} className="shrink-0 text-brand-600" aria-hidden />
            <div className="text-sm">
              <p className="font-semibold text-slate-900">
                In the workshop — job card {active.orderNumber}
              </p>
              <p className="text-slate-600">
                Opened {relative(active.createdAt)}
                {active.mechanic ? ` · ${active.mechanic.name}` : ' · not assigned yet'}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-3">
            <StatusBadge status={active.status} />
            <LinkButton to={`/jobs/${active.id}`} size="sm" variant="primary">
              Open job card
            </LinkButton>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
        <div className="space-y-6 xl:col-span-2">
          <Card padded={false} className="overflow-hidden">
            <div className="flex flex-col gap-6 p-5 sm:flex-row sm:items-center sm:p-6">
              <div className="flex shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-slate-900 to-slate-700 p-4 sm:w-56">
                <CarIllustration className="h-24 w-auto" paint="brand" title={vehicleTitle(vehicle)} />
              </div>
              <div className="min-w-0 flex-1 space-y-2">
                <PlateBadge value={vehicle.registrationNumber} size="lg" />
                <h2 className="text-xl font-semibold text-slate-900">{vehicleTitle(vehicle)}</h2>
                <p className="text-sm text-slate-500">{[vehicleTypeLabel(vehicle.type), vehicleSpecLine(vehicle)].filter(Boolean).join(' · ')}</p>
                <div className="flex flex-wrap gap-2 pt-1">
                  {vehicle.currentMileage != null && (
                    <Badge tone="gray">
                      <Gauge size={12} aria-hidden /> {num(vehicle.currentMileage)} km
                    </Badge>
                  )}
                  <Badge tone="gray">
                    <History size={12} aria-hidden /> {num(visits)} visit{visits === 1 ? '' : 's'}
                  </Badge>
                </div>
              </div>
            </div>
            <div className="border-t border-slate-100 p-5 sm:p-6">
              <DescriptionList
                columns={3}
                items={[
                  { label: 'Type', value: vehicleTypeLabel(vehicle.type) },
                  { label: 'Make', value: vehicle.brand },
                  { label: 'Model', value: [vehicle.model, vehicle.variant].filter(Boolean).join(' ') },
                  { label: 'Year', value: vehicle.manufacturingYear ?? '—' },
                  { label: 'Fuel', value: vehicle.fuelType || '—' },
                  { label: 'Transmission', value: vehicle.transmission || '—' },
                  { label: 'Colour', value: vehicle.color || '—' },
                  { label: 'VIN', value: vehicle.vin ? <span className="font-mono text-xs">{vehicle.vin}</span> : '—' },
                  { label: 'Engine no.', value: vehicle.engineNumber ? <span className="font-mono text-xs">{vehicle.engineNumber}</span> : '—' },
                  { label: 'Registered on', value: vehicle.registrationDate ? date(vehicle.registrationDate) : '—' },
                  { label: 'Added to workshop', value: date(vehicle.createdAt) },
                  { label: 'Last updated', value: vehicle.updatedAt ? relative(vehicle.updatedAt) : '—' },
                ]}
              />
            </div>
          </Card>

          <Card title="Service history" subtitle={canHistory ? historyCopy.subtitle : undefined}>
            {!canHistory ? (
              <p className="text-sm text-slate-500">Your role cannot view job cards, so service history is hidden.</p>
            ) : history.loading && !history.data ? (
              <div className="space-y-3">
                <Skeleton className="h-16" />
                <Skeleton className="h-16" />
              </div>
            ) : history.error ? (
              <ErrorState error={history.error} onRetry={history.reload} />
            ) : (
              <div className="space-y-5">
                {summary && (
                  <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
                    <StatCard label="Visits" value={num(summary.visits)} icon={History} />
                    <StatCard label="Completed" value={num(summary.completed)} icon={Wrench} tone="green" />
                    <StatCard label="Total spent" value={money(summary.totalSpent)} icon={ShieldCheck} tone="orange" />
                    <StatCard label="Last visit" value={summary.lastVisit ? date(summary.lastVisit) : '—'} icon={CalendarPlus} tone="blue" />
                  </div>
                )}
                {orders.length === 0 ? (
                  <EmptyState
                    illustration="tools"
                    title={historyCopy.emptyTitle}
                    description={historyCopy.emptyDescription}
                  />
                ) : (
                  <ol className="relative space-y-4 border-l border-slate-200 pl-5">
                    {orders.map((o) => (
                      <li key={o.id} className="relative">
                        <span className="absolute -left-[26px] top-4 h-3 w-3 rounded-full border-2 border-white bg-brand-500 ring-1 ring-brand-200" aria-hidden />
                        <div className="rounded-xl border border-slate-200 p-4 transition hover:border-slate-300">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex flex-wrap items-center gap-2">
                              <Link to={`/jobs/${o.id}`} className="font-mono text-sm font-semibold text-slate-900 hover:text-brand-600">
                                {o.orderNumber}
                              </Link>
                              <StatusBadge status={o.status} />
                            </div>
                            <span className="text-xs text-slate-500">{dateTime(o.createdAt)}</span>
                          </div>
                          <p className="mt-2 text-sm text-slate-700">{o.complaint}</p>
                          {o.workDescription && <p className="mt-1 text-sm text-slate-500">Work done: {o.workDescription}</p>}
                          <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-500">
                            {o.mechanic && (
                              <span className="inline-flex items-center gap-1">
                                <Wrench size={12} aria-hidden /> {o.mechanic.name}
                              </span>
                            )}
                            {o.odometerReading != null && (
                              <span className="inline-flex items-center gap-1">
                                <Gauge size={12} aria-hidden /> {num(o.odometerReading)} km
                              </span>
                            )}
                            <span>
                              {num(o.labourLines.length)} labour · {num(o.partUsages.length)} part{o.partUsages.length === 1 ? '' : 's'}
                            </span>
                            <span className="font-medium text-slate-700">{money(orderTotal(o))}</span>
                            {o.feedback && (
                              <span className="inline-flex items-center gap-1 text-amber-600">
                                <Star size={12} className="fill-current" aria-hidden /> {o.feedback.rating}/5
                              </span>
                            )}
                          </div>
                          {o.invoice && (
                            <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-slate-100 pt-3 text-xs">
                              <span className="text-slate-500">Invoice</span>
                              {canInvoices ? (
                                <Link to={`/invoices/${o.invoice.id}`} className="font-mono font-medium text-brand-600 hover:underline">
                                  {o.invoice.invoiceNumber}
                                </Link>
                              ) : (
                                <span className="font-mono font-medium text-slate-700">{o.invoice.invoiceNumber}</span>
                              )}
                              <StatusBadge status={o.invoice.status} />
                              <span className="text-slate-500">
                                {money(o.invoice.amountPaid)} of {money(o.invoice.totalAmount)} paid
                              </span>
                            </div>
                          )}
                        </div>
                      </li>
                    ))}
                  </ol>
                )}
              </div>
            )}
          </Card>
        </div>

        <aside className="space-y-6">
          <Card title="Owner">
            <div className="flex items-start gap-3">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-brand-50 text-brand-600">
                <UserRound size={18} aria-hidden />
              </span>
              <div className="min-w-0 text-sm">
                {canCustomers ? (
                  <Link to={`/customers/${customer.id}`} className="font-semibold text-slate-900 hover:text-brand-600">
                    {customer.name}
                  </Link>
                ) : (
                  <p className="font-semibold text-slate-900">{customer.name}</p>
                )}
                <a href={`tel:${customer.phone}`} className="mt-1 flex items-center gap-1.5 text-slate-600 hover:text-brand-600">
                  <Phone size={13} aria-hidden /> {customer.phone}
                </a>
                {customer.email && (
                  <a href={`mailto:${customer.email}`} className="block truncate text-slate-600 hover:text-brand-600">
                    {customer.email}
                  </a>
                )}
                {(customer.city || customer.address) && (
                  <p className="mt-1 text-slate-500">{[customer.address, customer.city].filter(Boolean).join(', ')}</p>
                )}
              </div>
            </div>
          </Card>

          <Card title="Due dates">
            <dl className="space-y-4 text-sm">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <dt className="font-medium text-slate-700">Insurance</dt>
                  <dd className="text-slate-500">
                    {vehicle.insuranceProvider || 'Insurer not recorded'}
                    {vehicle.insuranceExpiry && ` · until ${date(vehicle.insuranceExpiry)}`}
                  </dd>
                </div>
                <DueBadge value={vehicle.insuranceExpiry} pastWord="Expired" emptyLabel="Not recorded" />
              </div>
              <div className="flex items-start justify-between gap-3">
                <div>
                  <dt className="font-medium text-slate-700">Next service</dt>
                  <dd className="text-slate-500">
                    {next
                      ? [next.reminderDate ? date(next.reminderDate) : null, next.reminderMileage ? `at ${num(next.reminderMileage)} km` : null]
                          .filter(Boolean)
                          .join(' or ') || next.reminderMessage
                      : 'No reminder scheduled'}
                  </dd>
                </div>
                {next?.reminderDate ? (
                  <DueBadge value={next.reminderDate} soonDays={14} />
                ) : next ? (
                  <Badge tone="blue">By mileage</Badge>
                ) : (
                  <Badge tone="gray">Not scheduled</Badge>
                )}
              </div>
            </dl>
          </Card>

          <Card
            title="Reminders"
            actions={
              can('notifications.read') ? (
                <Link to="/reminders" className="text-xs font-medium text-brand-600 hover:underline">
                  All reminders
                </Link>
              ) : undefined
            }
          >
            {vehicle.reminders.length === 0 ? (
              <p className="flex items-center gap-2 text-sm text-slate-500">
                <Bell size={14} aria-hidden /> No reminders for this vehicle.
              </p>
            ) : (
              <ul className="divide-y divide-slate-100">
                {vehicle.reminders.map((r) => (
                  <li key={r.id} className="flex items-start justify-between gap-3 py-2.5 first:pt-0 last:pb-0">
                    <div className="min-w-0 text-sm">
                      <p className="text-slate-700">{r.reminderMessage}</p>
                      <p className="text-xs text-slate-500">
                        {[r.reminderDate ? date(r.reminderDate) : null, r.reminderMileage ? `${num(r.reminderMileage)} km` : null].filter(Boolean).join(' · ') ||
                          'No date'}
                      </p>
                    </div>
                    <Badge tone={r.reminderStatus === 'PENDING' ? 'amber' : r.reminderStatus === 'SENT' ? 'blue' : r.reminderStatus === 'COMPLETED' ? 'green' : 'gray'}>
                      {titleCase(r.reminderStatus)}
                    </Badge>
                  </li>
                ))}
              </ul>
            )}
          </Card>

          <Card
            title="Recent bookings"
            actions={
              can('bookings.read') ? (
                <Link to={`/bookings?vehicleId=${encodeURIComponent(vehicle.id)}`} className="text-xs font-medium text-brand-600 hover:underline">
                  View all
                </Link>
              ) : undefined
            }
          >
            {vehicle.bookings.length === 0 ? (
              <p className="text-sm text-slate-500">No bookings yet.</p>
            ) : (
              <ul className="divide-y divide-slate-100">
                {vehicle.bookings.map((b) => (
                  <li key={b.id} className="flex items-start justify-between gap-3 py-2.5 first:pt-0 last:pb-0">
                    <div className="min-w-0 text-sm">
                      <p className="font-mono text-xs font-semibold text-slate-800">{b.bookingNumber}</p>
                      <p className="text-xs text-slate-500">{dateTime(b.scheduledAt)}</p>
                      <p className="truncate text-slate-600">{b.complaint}</p>
                    </div>
                    <StatusBadge status={b.status} />
                  </li>
                ))}
              </ul>
            )}
          </Card>

          {canDelete && deleteBlocked && (
            <p className="text-xs text-slate-500">
              This vehicle has bookings or service history, so it cannot be deleted — service records must be retained.
            </p>
          )}
        </aside>
      </div>

      <VehicleFormModal
        open={editing}
        onClose={() => setEditing(false)}
        vehicle={vehicle}
        onSaved={() => {
          setEditing(false);
          reload();
          history.reload();
        }}
      />
      <VehicleWalkInModal open={walkIn} onClose={() => setWalkIn(false)} vehicle={{ ...vehicle, customer }} />
    </div>
  );
}
