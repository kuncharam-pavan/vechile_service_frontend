import { describe, expect, it } from 'vitest';
import {
  channelLabel,
  deliveryOutcome,
  deliveryTone,
  messagePayload,
  notificationTypeLabel,
  recipientFor,
  resendNeedsConfirm,
  validateMessage,
  type MessageDraft,
} from './notificationUtils';

const draft = (over: Partial<MessageDraft> = {}): MessageDraft => ({
  customerId: 'c1',
  channel: 'SMS',
  subject: '',
  message: 'Your car is ready',
  vehicleId: '',
  ...over,
});

describe('labels', () => {
  it('labels channels', () => {
    expect(channelLabel('EMAIL')).toBe('E-mail');
    expect(channelLabel('WHATSAPP')).toBe('WhatsApp');
    expect(channelLabel('IN_APP')).toBe('In-app');
    expect(channelLabel('PIGEON')).toBe('Pigeon');
  });

  it('labels notification types in sentence case', () => {
    expect(notificationTypeLabel('SERVICE_REMINDER')).toBe('Service reminder');
    expect(notificationTypeLabel('READY_FOR_DELIVERY')).toBe('Ready for delivery');
    expect(notificationTypeLabel('CUSTOM')).toBe('Custom message');
  });
});

describe('recipientFor', () => {
  const customer = { email: 'a@b.in', phone: '+91 98480 22338' };
  it('sends e-mail to the address and everything else to the phone', () => {
    expect(recipientFor('EMAIL', customer)).toBe('a@b.in');
    expect(recipientFor('SMS', customer)).toBe('+91 98480 22338');
    expect(recipientFor('WHATSAPP', customer)).toBe('+91 98480 22338');
    expect(recipientFor('IN_APP', customer)).toBe('+91 98480 22338');
  });
});

describe('validateMessage', () => {
  it('accepts a complete draft', () => expect(validateMessage(draft())).toEqual({}));

  it('requires a customer, a channel and a message', () => {
    const e = validateMessage(draft({ customerId: '', channel: '', message: '   ' }));
    expect(Object.keys(e).sort()).toEqual(['channel', 'customerId', 'message']);
  });

  it('enforces the server length limits', () => {
    expect(validateMessage(draft({ subject: 'x'.repeat(121) })).subject).toMatch(/120/);
    expect(validateMessage(draft({ message: 'x'.repeat(1001) })).message).toMatch(/1000/);
    expect(validateMessage(draft({ subject: 'x'.repeat(120), message: 'x'.repeat(1000) }))).toEqual({});
  });
});

describe('messagePayload', () => {
  it('trims and omits empty optional fields', () => {
    expect(messagePayload(draft({ message: '  Hello  ', subject: '  ' }))).toEqual({
      customerId: 'c1',
      channel: 'SMS',
      message: 'Hello',
    });
  });

  it('includes subject and vehicle when given', () => {
    expect(messagePayload(draft({ subject: ' Ready ', vehicleId: 'v1' }))).toEqual({
      customerId: 'c1',
      channel: 'SMS',
      message: 'Your car is ready',
      subject: 'Ready',
      vehicleId: 'v1',
    });
  });
});

describe('deliveryOutcome', () => {
  const base = { recipient: 'a@b.in', channel: 'EMAIL', error: null };
  it('reports the status the server returned', () => {
    expect(deliveryOutcome({ ...base, status: 'SENT' })).toEqual({ kind: 'success', message: 'Message sent (E-mail to a@b.in)' });
    expect(deliveryOutcome({ ...base, status: 'QUEUED' }).kind).toBe('info');
    const noGateway = deliveryOutcome({ ...base, status: 'QUEUED', error: 'Not sent: no SMS or e-mail gateway is configured' });
    expect(noGateway.kind).toBe('info');
    expect(noGateway.message).toContain('not delivered');
    expect(noGateway.message).not.toMatch(/^Message sent/);
    const failed = deliveryOutcome({ ...base, status: 'FAILED', error: 'Gateway timeout' });
    expect(failed.kind).toBe('error');
    expect(failed.message).toContain('Gateway timeout');
  });

  it('asks before re-sending a delivered message only', () => {
    expect(resendNeedsConfirm('SENT')).toBe(true);
    expect(resendNeedsConfirm('FAILED')).toBe(false);
    expect(resendNeedsConfirm('QUEUED')).toBe(false);
  });
});

describe('deliveryTone', () => {
  it('colours each delivery status distinctly', () => {
    expect(deliveryTone('QUEUED')).toBe('amber');
    expect(deliveryTone('SENT')).toBe('green');
    expect(deliveryTone('FAILED')).toBe('red');
    expect(new Set(['QUEUED', 'SENT', 'FAILED'].map(deliveryTone)).size).toBe(3);
  });

  it('falls back to gray for an unknown status', () => {
    expect(deliveryTone('BOUNCED')).toBe('gray');
    expect(deliveryTone('')).toBe('gray');
  });
});
