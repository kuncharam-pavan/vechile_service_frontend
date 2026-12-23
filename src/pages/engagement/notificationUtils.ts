import { titleCase, type Tone } from '../../lib/format';
import type { NotificationRow } from './types';

/** Limits from backend/src/notifications/DTO/notification.dto.ts */
export const SUBJECT_MAX = 120;
export const MESSAGE_MAX = 1000;

const CHANNEL_LABELS: Record<string, string> = {
  SMS: 'SMS',
  EMAIL: 'E-mail',
  WHATSAPP: 'WhatsApp',
  IN_APP: 'In-app',
};

export function channelLabel(channel: string): string {
  return CHANNEL_LABELS[channel] ?? titleCase(channel);
}

/** SERVICE_REMINDER → "Service reminder" (CUSTOM → "Custom message"). */
export function notificationTypeLabel(type: string): string {
  if (type === 'CUSTOM') return 'Custom message';
  const label = titleCase(type).toLowerCase();
  return label.charAt(0).toUpperCase() + label.slice(1);
}

/** Mirrors the server: e-mail goes to the customer's e-mail address, every other channel to the phone number. */
export function recipientFor(channel: string, customer: { email: string; phone: string }): string {
  return channel === 'EMAIL' ? customer.email : customer.phone;
}

export interface MessageDraft {
  customerId: string;
  channel: string;
  subject: string;
  message: string;
  vehicleId: string;
}

export type MessageErrors = Partial<Record<'customerId' | 'channel' | 'subject' | 'message', string>>;

export function validateMessage(draft: MessageDraft): MessageErrors {
  const errors: MessageErrors = {};
  if (!draft.customerId) errors.customerId = 'Choose the customer to message';
  if (!draft.channel) errors.channel = 'Choose a channel';
  if (draft.subject.trim().length > SUBJECT_MAX) errors.subject = `Keep the subject under ${SUBJECT_MAX} characters`;
  const message = draft.message.trim();
  if (!message) errors.message = 'Write the message';
  else if (message.length > MESSAGE_MAX) errors.message = `Keep the message under ${MESSAGE_MAX} characters`;
  return errors;
}

export interface MessagePayload {
  customerId: string;
  channel: string;
  message: string;
  subject?: string;
  vehicleId?: string;
}

/** Body for POST /notifications — optional fields are omitted when empty. */
export function messagePayload(draft: MessageDraft): MessagePayload {
  const subject = draft.subject.trim();
  return {
    customerId: draft.customerId,
    channel: draft.channel,
    message: draft.message.trim(),
    ...(subject && { subject }),
    ...(draft.vehicleId && { vehicleId: draft.vehicleId }),
  };
}

/** What to tell the user after the server dispatched (or re-dispatched) a message. */
export function deliveryOutcome(n: Pick<NotificationRow, 'status' | 'error' | 'recipient' | 'channel'>): {
  kind: 'success' | 'error' | 'info';
  message: string;
} {
  const via = `${channelLabel(n.channel)} to ${n.recipient}`;
  if (n.status === 'SENT') return { kind: 'success', message: `Message sent (${via})` };
  if (n.status === 'FAILED') {
    return { kind: 'error', message: `Delivery failed (${via})${n.error ? `: ${n.error}` : ''}` };
  }
  if (n.error) return { kind: 'info', message: `Message saved but not delivered (${via}). ${n.error}.` };
  return { kind: 'info', message: `Message recorded and queued for delivery (${via})` };
}

const DELIVERY_TONES: Record<string, Tone> = { QUEUED: 'amber', SENT: 'green', FAILED: 'red' };

/**
 * Badge colour for a notification's delivery status. The shared status tones colour
 * SENT (an estimate state) amber like QUEUED; here only a delivered message is green.
 */
export function deliveryTone(status: string): Tone {
  return DELIVERY_TONES[status] ?? 'gray';
}

/** The server re-dispatches any notification; a delivered one would reach the customer twice. */
export function resendNeedsConfirm(status: string): boolean {
  return status === 'SENT';
}
