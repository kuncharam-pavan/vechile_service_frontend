import { useEffect, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { Ban, BellRing, CircleCheck, Pencil, Plus, RotateCcw, Send, Trash2 } from 'lucide-react';
import {
  Badge,
  Button,
  Checkbox,
  DataTable,
  Field,
  FilterBar,
  IconButton,
  Input,
  Modal,
  PageHeader,
  SearchInput,
  StatusBadge,
  Tabs,
  Textarea,
  useConfirm,
  type Column,
} from '../../components/ui';
import { useAuth } from '../../auth/AuthContext';
import { api } from '../../lib/api';
import { useList, useMutation } from '../../lib/hooks';
import { date, num, relative } from '../../lib/format';
import { PlateBadge } from '../vehicles/components/PlateBadge';
import { VehiclePicker, type PickedVehicle } from './components/VehiclePicker';
import {
  REMINDER_MESSAGE_MAX,
  reminderActions,
  reminderDueState,
  reminderPayload,
  reminderToDraft,
  validateReminder,
  type ReminderDraft,
  type ReminderErrors,
  type ReminderPayload,
} from './reminderUtils';
import type { ReminderRow } from './types';

const STATUS_TABS = [
  { id: '', label: 'All' },
  { id: 'PENDING', label: 'Pending' },
  { id: 'SENT', label: 'Sent' },
  { id: 'COMPLETED', label: 'Completed' },
  { id: 'CANCELLED', label: 'Cancelled' },
];

type Editing = { mode: 'create' } | { mode: 'edit'; reminder: ReminderRow } | null;

export default function RemindersPage() {
  const { can } = useAuth();
  const confirm = useConfirm();
  const canWrite = can('notifications.write');
  const canOpenCustomer = can('customers.read');
  const canOpenVehicle = can('vehicles.read');
  const canOpenJob = can('jobs.read');

  const [status, setStatus] = useState('');
  const [dueOnly, setDueOnly] = useState(false);
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [editing, setEditing] = useState<Editing>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const { rows, meta, loading, error, reload } = useList<ReminderRow>('/service-reminders', {
    page,
    limit: 15,
    reminderStatus: status || undefined,
    due: dueOnly || undefined,
    search: search || undefined,
  });

  const send = useMutation((r: ReminderRow) => api.post<ReminderRow>(`/service-reminders/${r.id}/send`), {
    success: (r) => `Reminder sent to ${r.vehicle?.customer?.name ?? 'the customer'}`,
    onSuccess: () => reload(),
  });
  const setReminderStatus = useMutation(
    (r: ReminderRow, next: 'PENDING' | 'COMPLETED' | 'CANCELLED') =>
      api.patch<ReminderRow>(`/service-reminders/${r.id}`, { reminderStatus: next }),
    {
      success: (r) =>
        r.reminderStatus === 'COMPLETED'
          ? 'Reminder marked as completed'
          : r.reminderStatus === 'CANCELLED'
            ? 'Reminder cancelled'
            : 'Reminder reopened',
      onSuccess: () => reload(),
    },
  );
  const remove = useMutation((r: ReminderRow) => api.del<{ id: string }>(`/service-reminders/${r.id}`), {
    success: 'Reminder deleted',
    onSuccess: () => reload(),
  });

  const withBusy = async (id: string, fn: () => Promise<unknown>) => {
    setBusyId(id);
    try {
      await fn();
    } finally {
      setBusyId(null);
    }
  };

  const onSend = async (r: ReminderRow) => {
    const customer = r.vehicle?.customer;
    const ok = await confirm({
      title: r.reminderStatus === 'SENT' ? 'Send this reminder again?' : 'Send this reminder now?',
      message: `${customer?.name ?? 'The customer'} will be notified by SMS${customer?.phone ? ` at ${customer.phone}` : ''} about ${
        r.vehicle?.registrationNumber ?? 'the vehicle'
      }. The message is recorded in the notification log.`,
      confirmLabel: 'Send reminder',
      tone: 'primary',
    });
    if (ok) await withBusy(r.id, () => send.run(r));
  };

  const onCancel = async (r: ReminderRow) => {
    const ok = await confirm({
      title: 'Cancel this reminder?',
      message: 'It will no longer be sent. You can reopen it later.',
      confirmLabel: 'Cancel reminder',
      tone: 'danger',
    });
    if (ok) await withBusy(r.id, () => setReminderStatus.run(r, 'CANCELLED'));
  };

  const onDelete = async (r: ReminderRow) => {
    const ok = await confirm({
      title: 'Delete this reminder?',
      message: `The reminder for ${r.vehicle?.registrationNumber ?? 'this vehicle'} is removed permanently. Messages already sent stay in the notification log.`,
      confirmLabel: 'Delete reminder',
      tone: 'danger',
    });
    if (ok) await withBusy(r.id, () => remove.run(r));
  };

  const columns: Column<ReminderRow>[] = [
    {
      key: 'vehicle',
      header: 'Vehicle',
      render: (r) => (
        <div>
          {r.vehicle ? (
            canOpenVehicle ? (
              <Link to={`/vehicles/${r.vehicleId}`} className="inline-block hover:opacity-80" aria-label={`Open vehicle ${r.vehicle.registrationNumber}`}>
                <PlateBadge value={r.vehicle.registrationNumber} />
              </Link>
            ) : (
              <PlateBadge value={r.vehicle.registrationNumber} />
            )
          ) : (
            '—'
          )}
          {r.vehicle && (
            <p className="mt-1 text-xs text-slate-500">
              {r.vehicle.brand} {r.vehicle.model}
            </p>
          )}
        </div>
      ),
    },
    {
      key: 'customer',
      header: 'Customer',
      render: (r) => {
        const c = r.vehicle?.customer;
        if (!c) return <span className="text-slate-400">—</span>;
        return (
          <div>
            {canOpenCustomer ? (
              <Link to={`/customers/${c.id}`} className="font-medium text-slate-900 hover:text-brand-600">
                {c.name}
              </Link>
            ) : (
              <p className="font-medium text-slate-900">{c.name}</p>
            )}
            <p className="text-xs text-slate-500">{c.phone}</p>
          </div>
        );
      },
    },
    {
      key: 'message',
      header: 'Reminder',
      render: (r) => (
        <div className="max-w-[16rem] sm:max-w-xs">
          <p className="truncate text-slate-800" title={r.reminderMessage}>
            {r.reminderMessage}
          </p>
          {r.relatedServiceOrder && (
            <p className="text-xs text-slate-500">
              After{' '}
              {canOpenJob ? (
                <Link to={`/jobs/${r.relatedServiceOrder.id}`} className="font-medium text-brand-600 hover:text-brand-700">
                  {r.relatedServiceOrder.orderNumber}
                </Link>
              ) : (
                r.relatedServiceOrder.orderNumber
              )}
            </p>
          )}
        </div>
      ),
    },
    {
      key: 'due',
      header: 'Due',
      render: (r) => {
        const state = reminderDueState(r);
        return (
          <div className="space-y-0.5">
            {r.reminderDate && (
              <p className="flex items-center gap-2 text-slate-800">
                {date(r.reminderDate)}
                {state === 'overdue' && <Badge tone="red">Overdue</Badge>}
                {state === 'today' && <Badge tone="amber">Due today</Badge>}
              </p>
            )}
            {r.reminderMileage != null && <p className="text-xs text-slate-500">at {num(r.reminderMileage)} km</p>}
          </div>
        );
      },
    },
    { key: 'status', header: 'Status', render: (r) => <StatusBadge status={r.reminderStatus} /> },
    {
      key: 'sent',
      header: 'Last sent',
      render: (r) =>
        r.notificationSentAt ? (
          <span className="text-slate-600" title={date(r.notificationSentAt)}>
            {relative(r.notificationSentAt)}
          </span>
        ) : (
          <span className="text-slate-400">Never</span>
        ),
    },
  ];

  if (canWrite) {
    columns.push({
      key: 'actions',
      header: '',
      align: 'right',
      render: (r) => {
        const a = reminderActions(r.reminderStatus);
        const busy = busyId === r.id;
        const disabled = busyId !== null;
        const plate = r.vehicle?.registrationNumber ?? 'reminder';
        return (
          <div className="flex items-center justify-end gap-1">
            {a.send && (
              <Button size="sm" variant="outline" icon={Send} loading={busy && send.loading} disabled={disabled} onClick={() => void onSend(r)}>
                {r.reminderStatus === 'SENT' ? 'Resend' : 'Send'}
              </Button>
            )}
            {a.complete && (
              <IconButton
                size="sm"
                icon={CircleCheck}
                label={`Mark ${plate} reminder completed`}
                disabled={disabled}
                onClick={() => void withBusy(r.id, () => setReminderStatus.run(r, 'COMPLETED'))}
              />
            )}
            {a.cancel && (
              <IconButton size="sm" icon={Ban} label={`Cancel ${plate} reminder`} disabled={disabled} onClick={() => void onCancel(r)} />
            )}
            {a.reopen && (
              <IconButton
                size="sm"
                icon={RotateCcw}
                label={`Reopen ${plate} reminder`}
                disabled={disabled}
                onClick={() => void withBusy(r.id, () => setReminderStatus.run(r, 'PENDING'))}
              />
            )}
            {a.edit && (
              <IconButton size="sm" icon={Pencil} label={`Edit ${plate} reminder`} disabled={disabled} onClick={() => setEditing({ mode: 'edit', reminder: r })} />
            )}
            {a.remove && (
              <IconButton
                size="sm"
                icon={Trash2}
                label={`Delete ${plate} reminder`}
                disabled={disabled}
                className="hover:bg-rose-50 hover:text-rose-600"
                onClick={() => void onDelete(r)}
              />
            )}
          </div>
        );
      },
    });
  }

  const filtered = Boolean(status || dueOnly || search);

  return (
    <div className="animate-fade-in space-y-6 p-4 sm:p-6 lg:p-8">
      <PageHeader
        title="Service reminders"
        subtitle="Next-service reminders by date or odometer reading. Delivering a vehicle schedules one automatically."
        icon={BellRing}
        actions={
          canWrite && (
            <Button icon={Plus} onClick={() => setEditing({ mode: 'create' })}>
              New reminder
            </Button>
          )
        }
      />

      <div className="space-y-4">
        <div className="space-y-3">
          <Tabs
            tabs={STATUS_TABS}
            value={status}
            onChange={(id) => {
              setStatus(id);
              setPage(1);
            }}
          />
          <FilterBar>
            <SearchInput
              value={search}
              onChange={(v) => {
                setSearch(v);
                setPage(1);
              }}
              placeholder="Search registration no, customer or message…"
            />
            <Checkbox
              label="Due now"
              description="Dated today or earlier"
              checked={dueOnly}
              onChange={(v) => {
                setDueOnly(v);
                setPage(1);
              }}
            />
          </FilterBar>
        </div>

        <DataTable
          columns={columns}
          rows={rows}
          loading={loading}
          error={error}
          onRetry={reload}
          rowKey={(r) => r.id}
          meta={meta}
          onPageChange={setPage}
          empty={{
            title: filtered ? 'No reminders match' : 'No service reminders yet',
            description: filtered
              ? 'Try another status, clear “Due now” or change the search.'
              : 'Reminders are created when a vehicle is delivered, or you can schedule one yourself.',
            action:
              !filtered && canWrite ? (
                <Button icon={Plus} onClick={() => setEditing({ mode: 'create' })}>
                  New reminder
                </Button>
              ) : undefined,
          }}
        />
      </div>

      {canWrite && (
        <ReminderFormModal
          editing={editing}
          onClose={() => setEditing(null)}
          onSaved={() => {
            setEditing(null);
            reload();
          }}
        />
      )}
    </div>
  );
}

function ReminderFormModal({ editing, onClose, onSaved }: { editing: Editing; onClose: () => void; onSaved: () => void }) {
  const original = editing?.mode === 'edit' ? editing.reminder : null;
  const [vehicle, setVehicle] = useState<PickedVehicle | null>(null);
  const [draft, setDraft] = useState<ReminderDraft>(reminderToDraft(null));
  const [errors, setErrors] = useState<ReminderErrors>({});

  useEffect(() => {
    if (!editing) return;
    const r = editing.mode === 'edit' ? editing.reminder : null;
    setDraft(reminderToDraft(r));
    setVehicle(r?.vehicle ? { id: r.vehicleId, ...r.vehicle } : null);
    setErrors({});
  }, [editing]);

  const save = useMutation(
    (payload: ReminderPayload) =>
      original
        ? api.patch<ReminderRow>(`/service-reminders/${original.id}`, payload)
        : api.post<ReminderRow>('/service-reminders', payload),
    { success: original ? 'Reminder updated' : 'Reminder scheduled', onSuccess: onSaved },
  );

  const set = <K extends keyof ReminderDraft>(key: K, value: ReminderDraft[K]) => {
    setDraft((d) => ({ ...d, [key]: value }));
    setErrors((e) => ({ ...e, [key]: undefined }));
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const found = validateReminder(draft, original);
    setErrors(found);
    if (Object.keys(found).length > 0) return;
    const payload = reminderPayload(draft, original);
    if (original && Object.keys(payload).length === 0) {
      onClose();
      return;
    }
    await save.run(payload);
  };

  const vehicleLocked = Boolean(original?.relatedServiceOrderId);

  return (
    <Modal
      open={editing !== null}
      onClose={onClose}
      title={original ? 'Edit reminder' : 'New service reminder'}
      description="Set a date, an odometer reading or both — whichever comes first."
      size="lg"
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" form="reminder-form" loading={save.loading}>
            {original ? 'Save changes' : 'Schedule reminder'}
          </Button>
        </>
      }
    >
      <form id="reminder-form" onSubmit={submit} className="space-y-5" noValidate>
        <Field label="Vehicle" required error={errors.vehicleId}>
          <VehiclePicker
            value={vehicle}
            locked={vehicleLocked}
            lockedHint={
              original?.relatedServiceOrder
                ? `Linked to job card ${original.relatedServiceOrder.orderNumber}, so the vehicle can’t change.`
                : 'Linked to a job card, so the vehicle can’t change.'
            }
            onChange={(v) => {
              setVehicle(v);
              set('vehicleId', v?.id ?? '');
            }}
          />
        </Field>

        <Textarea
          label="Message"
          required
          rows={3}
          maxLength={REMINDER_MESSAGE_MAX}
          placeholder="e.g. Your periodic service is due. Reply or call us to book a slot."
          value={draft.reminderMessage}
          onChange={(e) => set('reminderMessage', e.target.value)}
          error={errors.reminderMessage}
          hint={`${draft.reminderMessage.trim().length}/${REMINDER_MESSAGE_MAX}`}
        />

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Input
            type="date"
            label="Remind on"
            value={draft.reminderDate}
            onChange={(e) => set('reminderDate', e.target.value)}
            error={errors.reminderDate}
            hint={original?.reminderDate ? 'Can be changed but not removed.' : 'Optional if a mileage is set.'}
          />
          <Input
            type="number"
            inputMode="numeric"
            min={0}
            step={1}
            label="Or at odometer (km)"
            value={draft.reminderMileage}
            onChange={(e) => set('reminderMileage', e.target.value)}
            error={errors.reminderMileage}
            hint={vehicle?.currentMileage != null ? `Last recorded: ${num(vehicle.currentMileage)} km` : 'Optional if a date is set.'}
          />
        </div>
      </form>
    </Modal>
  );
}
