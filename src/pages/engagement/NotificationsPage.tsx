import { useState } from 'react';
import { Link } from 'react-router-dom';
import { AlertCircle, Bell, Info, RotateCw, Send } from 'lucide-react';
import {
  Badge,
  Button,
  DataTable,
  DescriptionList,
  FilterBar,
  Modal,
  PageHeader,
  SearchInput,
  Select,
  Tabs,
  useConfirm,
  useToast,
  type Column,
} from '../../components/ui';
import { useAuth } from '../../auth/AuthContext';
import { api } from '../../lib/api';
import { useList, useMutation } from '../../lib/hooks';
import { dateTime, relative, titleCase } from '../../lib/format';
import { PlateBadge } from '../vehicles/components/PlateBadge';
import { ChannelBadge } from './components/ChannelBadge';
import { SendMessageModal } from './components/SendMessageModal';
import { channelLabel, deliveryOutcome, deliveryTone, notificationTypeLabel, resendNeedsConfirm } from './notificationUtils';
import { NOTIFICATION_CHANNELS, NOTIFICATION_TYPES, type NotificationRow } from './types';

/** Delivery status badge: Queued amber, Sent green, Failed red (the shared StatusBadge shows Sent amber). */
function DeliveryBadge({ status }: { status: string }) {
  return (
    <Badge tone={deliveryTone(status)} dot>
      {titleCase(status)}
    </Badge>
  );
}

const STATUS_TABS = [
  { id: '', label: 'All' },
  { id: 'QUEUED', label: 'Queued' },
  { id: 'SENT', label: 'Sent' },
  { id: 'FAILED', label: 'Failed' },
];

export default function NotificationsPage() {
  const { can } = useAuth();
  const confirm = useConfirm();
  const toast = useToast();
  const canWrite = can('notifications.write');

  const [status, setStatus] = useState('');
  const [channel, setChannel] = useState('');
  const [type, setType] = useState('');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [composing, setComposing] = useState(false);
  const [selected, setSelected] = useState<NotificationRow | null>(null);
  const [resendingId, setResendingId] = useState<string | null>(null);

  const { rows, meta, loading, error, reload } = useList<NotificationRow>('/notifications', {
    page,
    limit: 15,
    status: status || undefined,
    channel: channel || undefined,
    type: type || undefined,
    search: search || undefined,
  });

  const resend = useMutation((id: string) => api.post<NotificationRow>(`/notifications/${id}/resend`), {
    onSuccess: (n) => {
      const outcome = deliveryOutcome(n);
      toast[outcome.kind](outcome.message);
      setSelected((current) => (current && current.id === n.id ? n : current));
      reload();
    },
  });

  const onResend = async (n: NotificationRow) => {
    if (resendNeedsConfirm(n.status)) {
      const ok = await confirm({
        title: 'Send this message again?',
        message: `It was already sent to ${n.customer?.name ?? 'the customer'} (${n.recipient}). Sending it again delivers a second copy.`,
        confirmLabel: 'Send again',
        tone: 'primary',
      });
      if (!ok) return;
    }
    setResendingId(n.id);
    await resend.run(n.id);
    setResendingId(null);
  };

  const columns: Column<NotificationRow>[] = [
    {
      key: 'createdAt',
      header: 'Created',
      render: (n) => (
        <div>
          <p className="text-slate-900">{relative(n.createdAt)}</p>
          <p className="text-xs text-slate-500">{dateTime(n.createdAt)}</p>
        </div>
      ),
    },
    {
      key: 'customer',
      header: 'Customer',
      render: (n) => (
        <div className="min-w-0">
          <p className="font-medium text-slate-900">{n.customer?.name ?? '—'}</p>
          <p className="text-xs text-slate-500">{n.recipient}</p>
        </div>
      ),
    },
    {
      key: 'message',
      header: 'Message',
      render: (n) => (
        <div className="max-w-[14rem] 2xl:max-w-xs">
          <p className="truncate font-medium text-slate-800">{n.subject || notificationTypeLabel(n.type)}</p>
          <p className="truncate text-xs text-slate-500">{n.message}</p>
        </div>
      ),
    },
    { key: 'channel', header: 'Channel', render: (n) => <ChannelBadge channel={n.channel} /> },
    {
      key: 'vehicle',
      header: 'Vehicle',
      render: (n) => (n.vehicle ? <PlateBadge value={n.vehicle.registrationNumber} /> : <span className="text-slate-400">—</span>),
    },
    {
      key: 'status',
      header: 'Status',
      render: (n) => (
        <span className="inline-flex items-center gap-1.5" title={n.error ?? undefined}>
          <DeliveryBadge status={n.status} />
          {n.status === 'FAILED' && n.error && <AlertCircle size={14} className="text-rose-500" aria-label={n.error} />}
          {n.status === 'QUEUED' && n.error && <AlertCircle size={14} className="text-amber-500" aria-label={n.error} />}
        </span>
      ),
    },
  ];
  if (canWrite) {
    columns.push({
      key: 'actions',
      header: '',
      align: 'right',
      render: (n) => (
        <Button
          size="sm"
          variant="ghost"
          icon={RotateCw}
          loading={resendingId === n.id}
          disabled={resendingId !== null && resendingId !== n.id}
          onClick={(e) => {
            e.stopPropagation();
            void onResend(n);
          }}
          aria-label={`Resend message to ${n.customer?.name ?? n.recipient}`}
        >
          Resend
        </Button>
      ),
    });
  }

  const filtered = Boolean(status || channel || type || search);
  /** Applies a filter change and returns to the first page. */
  const filterBy = (set: (value: string) => void) => (value: string) => {
    set(value);
    setPage(1);
  };

  return (
    <div className="animate-fade-in space-y-6 p-4 sm:p-6 lg:p-8">
      <PageHeader
        title="Notifications"
        subtitle="Every message sent to customers — booking updates, estimates, payments, reminders and one-off messages."
        icon={Bell}
        actions={
          canWrite && (
            <Button icon={Send} onClick={() => setComposing(true)}>
              Send message
            </Button>
          )
        }
      />

      <div className="flex items-start gap-3 rounded-2xl border border-sky-200/70 bg-sky-50/70 p-4 text-sm text-sky-900">
        <Info size={18} className="mt-0.5 shrink-0 text-sky-600" aria-hidden />
        <p>
          <span className="font-semibold">How delivery works.</span> Each message is handed to the server’s SMS or
          e-mail gateway and the status shown is what the gateway reported. Until a gateway is connected, messages are
          recorded here as <span className="font-semibold">Queued</span> and the customer is not contacted; once it is
          connected, use Resend to deliver them.
        </p>
      </div>

      <div className="space-y-4">
        <div className="space-y-3">
          <Tabs tabs={STATUS_TABS} value={status} onChange={filterBy(setStatus)} />
          <FilterBar>
            <SearchInput value={search} onChange={filterBy(setSearch)} placeholder="Search customer, recipient or text…" />
            <Select
              aria-label="Filter by channel"
              placeholder="All channels"
              options={NOTIFICATION_CHANNELS.map((c) => ({ value: c, label: channelLabel(c) }))}
              value={channel}
              onChange={(e) => filterBy(setChannel)(e.target.value)}
              containerClassName="sm:w-44"
            />
            <Select
              aria-label="Filter by type"
              placeholder="All types"
              options={NOTIFICATION_TYPES.map((t) => ({ value: t, label: notificationTypeLabel(t) }))}
              value={type}
              onChange={(e) => filterBy(setType)(e.target.value)}
              containerClassName="sm:w-52"
            />
          </FilterBar>
        </div>
        <DataTable
          columns={columns}
          rows={rows}
          loading={loading}
          error={error}
          onRetry={reload}
          rowKey={(n) => n.id}
          onRowClick={setSelected}
          meta={meta}
          onPageChange={setPage}
          empty={{
            title: filtered ? 'No messages match' : 'No messages yet',
            description: filtered
              ? 'Try another status, channel, type or search term.'
              : 'Messages appear here as bookings, estimates, payments and reminders are processed, or when you send one.',
            action:
              !filtered && canWrite ? (
                <Button icon={Send} onClick={() => setComposing(true)}>
                  Send message
                </Button>
              ) : undefined,
          }}
        />
      </div>

      <NotificationDetail
        notification={selected}
        onClose={() => setSelected(null)}
        canResend={canWrite}
        resending={selected !== null && resendingId === selected.id}
        onResend={onResend}
        canOpenCustomer={can('customers.read')}
        canOpenJob={can('jobs.read')}
      />

      {canWrite && (
        <SendMessageModal
          open={composing}
          onClose={() => setComposing(false)}
          onSent={() => {
            setComposing(false);
            setPage(1);
            reload();
          }}
        />
      )}
    </div>
  );
}

function NotificationDetail({
  notification: n,
  onClose,
  canResend,
  resending,
  onResend,
  canOpenCustomer,
  canOpenJob,
}: {
  notification: NotificationRow | null;
  onClose: () => void;
  canResend: boolean;
  resending: boolean;
  onResend: (n: NotificationRow) => void;
  canOpenCustomer: boolean;
  canOpenJob: boolean;
}) {
  return (
    <Modal
      open={n !== null}
      onClose={onClose}
      title={n?.subject || (n ? notificationTypeLabel(n.type) : 'Message')}
      description={n ? `${channelLabel(n.channel)} to ${n.recipient}` : undefined}
      size="lg"
      footer={
        n && (
          <>
            <Button variant="ghost" onClick={onClose}>
              Close
            </Button>
            {canResend && (
              <Button icon={RotateCw} loading={resending} onClick={() => onResend(n)}>
                Resend
              </Button>
            )}
          </>
        )
      }
    >
      {n && (
        <div className="space-y-5">
          {n.status === 'FAILED' && (
            <div className="flex items-start gap-2 rounded-xl bg-rose-50 p-3 text-sm text-rose-800 ring-1 ring-rose-200" role="alert">
              <AlertCircle size={16} className="mt-0.5 shrink-0" aria-hidden />
              <span>
                <span className="font-semibold">Delivery failed.</span> {n.error ?? 'The provider did not report a reason.'}
              </span>
            </div>
          )}
          {n.status === 'QUEUED' && n.error && (
            <div className="flex items-start gap-2 rounded-xl bg-amber-50 p-3 text-sm text-amber-900 ring-1 ring-amber-200" role="status">
              <AlertCircle size={16} className="mt-0.5 shrink-0" aria-hidden />
              <span>
                <span className="font-semibold">Not delivered yet.</span> {n.error}. The customer has not received this
                message.
              </span>
            </div>
          )}
          <DescriptionList
            items={[
              {
                label: 'Customer',
                value:
                  n.customer && canOpenCustomer ? (
                    <Link to={`/customers/${n.customer.id}`} className="font-medium text-brand-600 hover:text-brand-700">
                      {n.customer.name}
                    </Link>
                  ) : (
                    n.customer?.name ?? '—'
                  ),
              },
              { label: 'Recipient', value: n.recipient },
              { label: 'Channel', value: <ChannelBadge channel={n.channel} /> },
              { label: 'Type', value: notificationTypeLabel(n.type) },
              { label: 'Status', value: <DeliveryBadge status={n.status} /> },
              { label: 'Created', value: dateTime(n.createdAt) },
              { label: 'Sent', value: n.sentAt ? dateTime(n.sentAt) : 'Not sent' },
              { label: 'Vehicle', value: n.vehicle ? <PlateBadge value={n.vehicle.registrationNumber} /> : '—' },
              ...(n.serviceOrderId
                ? [
                    {
                      label: 'Job card',
                      value: canOpenJob ? (
                        <Link to={`/jobs/${n.serviceOrderId}`} className="font-medium text-brand-600 hover:text-brand-700">
                          Open job card
                        </Link>
                      ) : (
                        'Linked to a job card'
                      ),
                    },
                  ]
                : []),
            ]}
          />
          <div>
            <p className="text-xs font-medium uppercase tracking-wide text-slate-500">Message</p>
            <p className="mt-1.5 whitespace-pre-wrap rounded-xl bg-slate-50 p-4 text-sm leading-relaxed text-slate-800 ring-1 ring-slate-200/70">
              {n.message}
            </p>
          </div>
        </div>
      )}
    </Modal>
  );
}
