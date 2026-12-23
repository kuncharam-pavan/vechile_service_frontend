import { useEffect, useState, type FormEvent } from 'react';
import { Info, Send } from 'lucide-react';
import { Button, Field, Input, Modal, Select, Textarea, cx, useToast } from '../../../components/ui';
import { api } from '../../../lib/api';
import { useMutation } from '../../../lib/hooks';
import { CustomerPicker } from '../../customers/components/CustomerPicker';
import type { CustomerRow } from '../../customers/types';
import {
  channelLabel,
  deliveryOutcome,
  MESSAGE_MAX,
  messagePayload,
  recipientFor,
  SUBJECT_MAX,
  validateMessage,
  type MessageErrors,
  type MessagePayload,
} from '../notificationUtils';
import { NOTIFICATION_CHANNELS, type NotificationRow } from '../types';

interface Props {
  open: boolean;
  onClose: () => void;
  onSent: (n: NotificationRow) => void;
}

/** Compose a one-off (CUSTOM) message to a customer: POST /notifications. */
export function SendMessageModal({ open, onClose, onSent }: Props) {
  const toast = useToast();
  const [customer, setCustomer] = useState<CustomerRow | null>(null);
  const [channel, setChannel] = useState<string>('SMS');
  const [vehicleId, setVehicleId] = useState('');
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [errors, setErrors] = useState<MessageErrors>({});

  useEffect(() => {
    if (!open) return;
    setCustomer(null);
    setChannel('SMS');
    setVehicleId('');
    setSubject('');
    setMessage('');
    setErrors({});
  }, [open]);

  const send = useMutation((payload: MessagePayload) => api.post<NotificationRow>('/notifications', payload), {
    onSuccess: (n) => {
      const outcome = deliveryOutcome(n);
      toast[outcome.kind](outcome.message);
      onSent(n);
    },
  });

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const draft = { customerId: customer?.id ?? '', channel, subject, message, vehicleId };
    const found = validateMessage(draft);
    setErrors(found);
    if (Object.keys(found).length > 0) return;
    await send.run(messagePayload(draft));
  };

  const vehicles = customer?.vehicles ?? [];

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Send a message"
      description="A one-off message to a customer, recorded in the notification log."
      size="lg"
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" form="send-message-form" icon={Send} loading={send.loading}>
            Send message
          </Button>
        </>
      }
    >
      <form id="send-message-form" onSubmit={submit} className="space-y-5" noValidate>
        <Field label="Customer" required error={errors.customerId}>
          <CustomerPicker
            value={customer}
            onChange={(c) => {
              setCustomer(c);
              setVehicleId('');
              setErrors((prev) => ({ ...prev, customerId: undefined }));
            }}
          />
        </Field>

        <Field
          label="Channel"
          required
          error={errors.channel}
          hint={customer ? `Goes to ${recipientFor(channel, customer)}` : 'E-mail goes to the customer’s e-mail address, other channels to their phone.'}
        >
          <div role="radiogroup" aria-label="Channel" className="flex flex-wrap gap-2">
            {NOTIFICATION_CHANNELS.map((c) => {
              const active = c === channel;
              return (
                <button
                  key={c}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  onClick={() => setChannel(c)}
                  className={cx(
                    'h-9 rounded-xl border px-3.5 text-sm font-medium transition focus:outline-none focus-visible:ring-4 focus-visible:ring-brand-500/20',
                    active
                      ? 'border-brand-300 bg-brand-50 text-brand-700'
                      : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300 hover:text-slate-900',
                  )}
                >
                  {channelLabel(c)}
                </button>
              );
            })}
          </div>
        </Field>

        {customer && vehicles.length > 0 && (
          <Select
            label="About vehicle"
            hint="Optional — links the message to one of this customer’s vehicles."
            placeholder="No specific vehicle"
            options={vehicles.map((v) => ({ value: v.id, label: `${v.registrationNumber} · ${v.brand} ${v.model}` }))}
            value={vehicleId}
            onChange={(e) => setVehicleId(e.target.value)}
          />
        )}

        <Input
          label="Subject"
          placeholder={channel === 'EMAIL' ? 'e.g. Your vehicle is ready for pickup' : 'Optional'}
          value={subject}
          maxLength={SUBJECT_MAX}
          onChange={(e) => setSubject(e.target.value)}
          error={errors.subject}
          hint={`${subject.trim().length}/${SUBJECT_MAX}`}
        />

        <Textarea
          label="Message"
          required
          rows={5}
          value={message}
          maxLength={MESSAGE_MAX}
          onChange={(e) => setMessage(e.target.value)}
          error={errors.message}
          hint={`${message.trim().length}/${MESSAGE_MAX}`}
        />

        <p className="flex items-start gap-2 rounded-xl bg-slate-50 p-3 text-xs leading-relaxed text-slate-500 ring-1 ring-slate-200/70">
          <Info size={14} className="mt-0.5 shrink-0 text-slate-400" aria-hidden />
          The server hands the message to its delivery provider and records the result. Until an SMS or e-mail gateway
          is connected, the message is recorded as Queued and the customer is not contacted.
        </p>
      </form>
    </Modal>
  );
}
