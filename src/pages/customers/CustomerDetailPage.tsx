import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  CalendarPlus,
  CarFront,
  ClipboardList,
  IndianRupee,
  Mail,
  MapPin,
  MessageSquare,
  Pencil,
  Phone,
  Plus,
  Send,
  Star,
  Trash2,
  Wallet,
} from 'lucide-react';
import { ResourceForm } from '../../components/resource/ResourcePage';
import {
  Avatar,
  Badge,
  Button,
  Card,
  DataTable,
  EmptyState,
  ErrorState,
  LoadingBlock,
  Modal,
  PageHeader,
  Select,
  StatCard,
  StatusBadge,
  Textarea,
  Input,
  cx,
  useConfirm,
  useToast,
  type Column,
} from '../../components/ui';
import { CarIllustration } from '../../components/illustrations';
import { useAuth } from '../../auth/AuthContext';
import { api } from '../../lib/api';
import { useMutation, useQuery } from '../../lib/hooks';
import { date, dateTime, money, num, titleCase } from '../../lib/format';
import { Stars } from '../engagement/components/Stars';
import { deliveryOutcome } from '../engagement/notificationUtils';
import { NOTIFICATION_CHANNELS, type NotificationRow } from '../engagement/types';
import { PlateBadge } from '../vehicles/components/PlateBadge';
import { ownerField, vehicleFields } from '../vehicles/vehicleFields';
import { customerFields, customerToForm } from './customerFields';
import type { CustomerDetail, CustomerOrder } from './types';

export default function CustomerDetailPage() {
  const { id = '' } = useParams();
  const navigate = useNavigate();
  const { can } = useAuth();
  const confirm = useConfirm();
  const { data: customer, loading, error, reload } = useQuery<CustomerDetail>(`/customers/${id}`);
  const [editing, setEditing] = useState(false);
  const [addingVehicle, setAddingVehicle] = useState(false);
  const [notifying, setNotifying] = useState(false);

  const remove = useMutation(() => api.del(`/customers/${id}`), {
    success: 'Customer deleted',
    onSuccess: () => navigate('/customers'),
  });

  if (loading && !customer) return <div className="p-4 sm:p-6 lg:p-8"><LoadingBlock label="Loading customer…" /></div>;
  if (error && !customer) return <div className="p-4 sm:p-6 lg:p-8"><ErrorState error={error} onRetry={reload} /></div>;
  if (!customer) return null;

  // Roles without these permissions get zero totals and empty lists from the API: hide them rather than show fake figures.
  const showBilling = can('billing.read');
  const showBookings = can('bookings.read');
  const showFeedback = can('feedback.read');
  const showSideCards = showBookings || showFeedback;
  const outstanding = Math.max(0, customer.totals.invoiced - customer.totals.paid);
  const vehicleCount = customer._count?.vehicles ?? customer.vehicles.length;

  const orderColumns: Column<CustomerOrder>[] = [
    {
      key: 'orderNumber',
      header: 'Job card',
      render: (o) => <span className="font-medium text-slate-900">{o.orderNumber}</span>,
    },
    {
      key: 'vehicle',
      header: 'Vehicle',
      render: (o) =>
        o.vehicle ? (
          <div className="flex items-center gap-2">
            <PlateBadge value={o.vehicle.registrationNumber} />
            <span className="hidden text-xs text-slate-500 sm:inline">
              {o.vehicle.brand} {o.vehicle.model}
            </span>
          </div>
        ) : (
          '—'
        ),
    },
    { key: 'status', header: 'Status', render: (o) => <StatusBadge status={o.status} /> },
    { key: 'createdAt', header: 'Opened', render: (o) => date(o.createdAt) },
  ];
  if (showBilling) {
    orderColumns.push({
      key: 'invoice',
      header: 'Invoice',
      align: 'right',
      render: (o) =>
        o.invoice ? (
          <div className="text-right">
            <p className="font-medium tabular-nums">{money(o.invoice.totalAmount)}</p>
            <p className="text-xs text-slate-500">{titleCase(o.invoice.status)}</p>
          </div>
        ) : (
          <span className="text-xs text-slate-400">Not billed</span>
        ),
    });
  }

  const onDelete = async () => {
    const ok = await confirm({
      title: `Delete ${customer.name}?`,
      message: 'Customers with vehicles, bookings or feedback on record cannot be deleted.',
      confirmLabel: 'Delete customer',
      tone: 'danger',
    });
    if (ok) await remove.run();
  };

  return (
    <div className="space-y-6 p-4 animate-fade-in sm:p-6 lg:p-8">
      <PageHeader
        title={customer.name}
        subtitle={`Customer since ${date(customer.createdAt)}`}
        breadcrumbs={[{ label: 'Customers', to: '/customers' }, { label: customer.name }]}
        actions={
          <>
            {can('notifications.write') && (
              <Button variant="outline" icon={Send} onClick={() => setNotifying(true)}>
                Message
              </Button>
            )}
            {can('bookings.write') && (
              <Button
                variant="outline"
                icon={CalendarPlus}
                onClick={() => navigate(`/bookings?customerId=${customer.id}`)}
              >
                New booking
              </Button>
            )}
            {can('customers.write') && (
              <Button variant="outline" icon={Pencil} onClick={() => setEditing(true)}>
                Edit
              </Button>
            )}
            {can('customers.delete') && (
              <Button variant="danger" icon={Trash2} loading={remove.loading} onClick={onDelete}>
                Delete
              </Button>
            )}
          </>
        }
      />

      <div className={cx('grid grid-cols-1 gap-6', showBilling && 'xl:grid-cols-3')}>
        <Card className={showBilling ? 'xl:col-span-1' : undefined}>
          <div className="flex items-center gap-4">
            <Avatar name={customer.name} size="lg" />
            <div className="min-w-0">
              <h2 className="truncate text-lg font-semibold text-slate-900">{customer.name}</h2>
              <p className="text-sm text-slate-500">
                {vehicleCount} vehicle{vehicleCount === 1 ? '' : 's'}
                {showBookings && ` · ${customer._count?.bookings ?? customer.bookings.length} bookings`}
              </p>
            </div>
          </div>
          <ul className={cx('mt-5 text-sm', showBilling ? 'space-y-3' : 'grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3')}>
            <li className="flex items-center gap-3 text-slate-700">
              <Phone size={16} className="text-slate-400" />
              <a className="hover:text-brand-600" href={`tel:${customer.phone}`}>
                {customer.phone}
              </a>
            </li>
            <li className="flex items-center gap-3 text-slate-700">
              <Mail size={16} className="text-slate-400" />
              <a className="truncate hover:text-brand-600" href={`mailto:${customer.email}`}>
                {customer.email}
              </a>
            </li>
            {(customer.address || customer.city) && (
              <li className="flex items-start gap-3 text-slate-700">
                <MapPin size={16} className="mt-0.5 shrink-0 text-slate-400" />
                <span>{[customer.address, customer.city].filter(Boolean).join(', ')}</span>
              </li>
            )}
          </ul>
          {customer.notes && (
            <div className="mt-5 rounded-xl bg-amber-50 p-3 text-sm text-amber-900 ring-1 ring-amber-200/70">
              <p className="mb-1 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-amber-700">
                <MessageSquare size={13} /> Notes
              </p>
              {customer.notes}
            </div>
          )}
        </Card>

        {showBilling && (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3 xl:col-span-2">
            <StatCard label="Total invoiced" value={money(customer.totals.invoiced)} icon={IndianRupee} tone="blue" />
            <StatCard label="Total paid" value={money(customer.totals.paid)} icon={Wallet} tone="green" />
            <StatCard
              label="Outstanding"
              value={money(outstanding)}
              icon={ClipboardList}
              tone={outstanding > 0 ? 'amber' : 'gray'}
              hint={outstanding > 0 ? 'Awaiting payment' : 'All settled'}
            />
          </div>
        )}
      </div>

      <Card
        title="Vehicles"
        subtitle="Registered to this customer"
        actions={
          can('vehicles.write') && (
            <Button size="sm" icon={Plus} onClick={() => setAddingVehicle(true)}>
              Add vehicle
            </Button>
          )
        }
      >
        {customer.vehicles.length === 0 ? (
          <EmptyState
            illustration="car"
            title="No vehicles yet"
            description="Add the customer's first vehicle to start booking services."
          />
        ) : (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {customer.vehicles.map((v) => (
              <Link
                key={v.id}
                to={`/vehicles/${v.id}`}
                className="group overflow-hidden rounded-2xl border border-slate-200 bg-gradient-to-br from-slate-50 to-white p-4 transition hover:-translate-y-0.5 hover:border-brand-200 hover:shadow-md"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <PlateBadge value={v.registrationNumber} />
                    <p className="mt-2 truncate font-semibold text-slate-900">
                      {v.brand} {v.model}
                    </p>
                    <p className="truncate text-xs text-slate-500">
                      {[v.variant, v.manufacturingYear, v.fuelType, v.transmission].filter(Boolean).join(' · ') ||
                        titleCase(v.type)}
                    </p>
                  </div>
                  <Badge tone="gray">{v.type === 'SUV' ? 'SUV' : titleCase(v.type)}</Badge>
                </div>
                <CarIllustration
                  className="mx-auto mt-2 h-20 w-full max-w-[220px] transition group-hover:scale-[1.03]"
                  paint={v.type === 'BIKE' || v.type === 'SCOOTER' ? 'graphite' : 'brand'}
                />
                <p className="mt-1 text-xs text-slate-500">
                  {v.currentMileage != null ? `${num(v.currentMileage)} km` : 'Odometer not recorded'}
                </p>
              </Link>
            ))}
          </div>
        )}
      </Card>

      <div className={cx('grid grid-cols-1 gap-6', showSideCards && 'xl:grid-cols-3')}>
        <Card title="Recent job cards" className={showSideCards ? 'xl:col-span-2' : undefined} padded={false}>
          <DataTable
            columns={orderColumns}
            rows={customer.recentOrders}
            rowKey={(o) => o.id}
            onRowClick={can('jobs.read') ? (o) => navigate(`/jobs/${o.id}`) : undefined}
            empty={{ title: 'No service visits yet', description: 'Job cards appear here once a vehicle is checked in.' }}
          />
        </Card>

        {showSideCards && (
          <div className="space-y-6">
            {showBookings && (
              <Card title="Bookings" padded={false}>
                {customer.bookings.length === 0 ? (
                  <p className="p-5 text-sm text-slate-500">No bookings yet.</p>
                ) : (
                  <ul className="divide-y divide-slate-100">
                    {customer.bookings.map((b) => (
                      <li key={b.id} className="flex items-start justify-between gap-3 px-5 py-3">
                        <div className="min-w-0">
                          <p className="text-sm font-medium text-slate-900">{dateTime(b.scheduledAt)}</p>
                          <p className="truncate text-xs text-slate-500">
                            {b.vehicle?.registrationNumber} · {b.complaint}
                          </p>
                        </div>
                        <StatusBadge status={b.status} />
                      </li>
                    ))}
                  </ul>
                )}
              </Card>
            )}

            {showFeedback && (
              <Card title="Feedback" padded={false}>
                {customer.feedback.length === 0 ? (
                  <p className="flex items-center gap-2 p-5 text-sm text-slate-500">
                    <Star size={16} /> No reviews yet.
                  </p>
                ) : (
                  <ul className="divide-y divide-slate-100">
                    {customer.feedback.map((f) => (
                      <li key={f.id} className="px-5 py-3">
                        <div className="flex items-center justify-between">
                          <Stars value={f.rating} size={14} />
                          <span className="text-xs text-slate-400">{date(f.createdAt)}</span>
                        </div>
                        {f.comment && <p className="mt-1 text-sm text-slate-700">“{f.comment}”</p>}
                      </li>
                    ))}
                  </ul>
                )}
              </Card>
            )}
          </div>
        )}
      </div>

      <Modal open={editing} onClose={() => setEditing(false)} title="Edit customer" size="lg">
        <ResourceForm
          mode="edit"
          fields={customerFields}
          initial={customerToForm(customer)}
          submitLabel="Save changes"
          onCancel={() => setEditing(false)}
          onSubmit={async (values) => {
            await api.patch(`/customers/${id}`, values);
            setEditing(false);
            reload();
          }}
        />
      </Modal>

      <Modal
        open={addingVehicle}
        onClose={() => setAddingVehicle(false)}
        title="Add vehicle"
        description={`Registered to ${customer.name}`}
        size="lg"
      >
        <ResourceForm
          mode="create"
          fields={vehicleFields.filter((f) => f.name !== ownerField.name)}
          initial={{ type: 'CAR' }}
          submitLabel="Add vehicle"
          onCancel={() => setAddingVehicle(false)}
          onSubmit={async (values) => {
            await api.post('/vehicles', { ...values, customerId: customer.id });
            setAddingVehicle(false);
            reload();
          }}
        />
      </Modal>

      <SendMessageModal
        open={notifying}
        onClose={() => setNotifying(false)}
        customer={customer}
        onSent={() => setNotifying(false)}
      />
    </div>
  );
}

function SendMessageModal({
  open,
  onClose,
  customer,
  onSent,
}: {
  open: boolean;
  onClose: () => void;
  customer: CustomerDetail;
  onSent: () => void;
}) {
  const [channel, setChannel] = useState<string>('SMS');
  const [vehicleId, setVehicleId] = useState('');
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [error, setError] = useState<string | undefined>();
  const toast = useToast();
  const send = useMutation(
    () =>
      api.post<NotificationRow>('/notifications', {
        customerId: customer.id,
        channel,
        subject: subject.trim() || undefined,
        message: message.trim(),
        vehicleId: vehicleId || undefined,
      }),
    {
      // Report what the server did: without an SMS/e-mail gateway the message stays queued, undelivered.
      onSuccess: (n) => {
        const outcome = deliveryOutcome(n);
        toast[outcome.kind](outcome.message);
        setSubject('');
        setMessage('');
        setVehicleId('');
        onSent();
      },
    },
  );

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!message.trim()) {
      setError('Write a message');
      return;
    }
    setError(undefined);
    await send.run();
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Send a message"
      description={`To ${customer.name} · ${channel === 'EMAIL' ? customer.email : customer.phone}`}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" form="customer-message" icon={Send} loading={send.loading}>
            Send
          </Button>
        </>
      }
    >
      <form id="customer-message" onSubmit={submit} className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <Select
          label="Channel"
          value={channel}
          onChange={(e) => setChannel(e.target.value)}
          options={NOTIFICATION_CHANNELS.map((c) => ({ value: c, label: c === 'IN_APP' ? 'In-app' : titleCase(c) }))}
        />
        <Select
          label="About vehicle"
          value={vehicleId}
          onChange={(e) => setVehicleId(e.target.value)}
          placeholder="General message"
          options={customer.vehicles.map((v) => ({ value: v.id, label: `${v.registrationNumber} · ${v.brand} ${v.model}` }))}
        />
        <Input
          containerClassName="sm:col-span-2"
          label="Subject"
          value={subject}
          maxLength={120}
          onChange={(e) => setSubject(e.target.value)}
          placeholder="Optional"
        />
        <Textarea
          containerClassName="sm:col-span-2"
          label="Message"
          required
          rows={4}
          maxLength={1000}
          value={message}
          error={error}
          onChange={(e) => setMessage(e.target.value)}
          placeholder="Your vehicle is ready for pickup…"
        />
        <p className="flex items-center gap-2 text-xs text-slate-500 sm:col-span-2">
          <CarFront size={14} /> Messages are logged under Notifications with their delivery status.
        </p>
      </form>
    </Modal>
  );
}
