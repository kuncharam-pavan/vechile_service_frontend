import { useState, type FormEvent } from 'react';
import { Ban, UserX } from 'lucide-react';
import { api } from '../../../lib/api';
import { dateTime } from '../../../lib/format';
import { useMutation } from '../../../lib/hooks';
import { Button, Modal, Textarea } from '../../../components/ui';
import type { Booking } from '../../jobs/types';

export type ClosingStatus = 'CANCELLED' | 'NO_SHOW';

const COPY: Record<ClosingStatus, { title: string; action: string; description: string; placeholder: string }> = {
  CANCELLED: {
    title: 'Cancel booking',
    action: 'Cancel booking',
    description: 'The slot is released for other customers. This cannot be undone.',
    placeholder: 'e.g. Customer called to cancel, will rebook next month',
  },
  NO_SHOW: {
    title: 'Mark as no-show',
    action: 'Mark no-show',
    description: 'The customer did not arrive for the booked slot. This cannot be undone.',
    placeholder: 'e.g. Not reachable on phone',
  },
};

/** Closes an open booking as cancelled or no-show, with an optional reason (PATCH /bookings/:id/status). */
export function BookingStatusModal({
  booking,
  status,
  onClose,
  onDone,
}: {
  booking: Booking;
  status: ClosingStatus;
  onClose: () => void;
  onDone: (booking: Booking) => void;
}) {
  const [note, setNote] = useState('');
  const copy = COPY[status];

  const change = useMutation(
    (body: { status: ClosingStatus; note?: string }) => api.patch<Booking>(`/bookings/${booking.id}/status`, body),
    {
      success: (b) => `${b.bookingNumber} ${status === 'CANCELLED' ? 'cancelled' : 'marked as no-show'}`,
      onSuccess: onDone,
    },
  );

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    await change.run({ status, ...(note.trim() && { note: note.trim() }) });
  };

  return (
    <Modal
      open
      onClose={onClose}
      size="sm"
      title={`${copy.title} ${booking.bookingNumber}?`}
      description={copy.description}
      footer={
        <>
          <Button variant="outline" onClick={onClose}>
            Keep booking
          </Button>
          <Button
            type="submit"
            form="booking-status-form"
            variant="danger"
            icon={status === 'CANCELLED' ? Ban : UserX}
            loading={change.loading}
          >
            {copy.action}
          </Button>
        </>
      }
    >
      <form id="booking-status-form" onSubmit={submit} className="space-y-3">
        <p className="text-sm text-slate-600">
          {booking.customer?.name ?? 'Customer'} · {booking.vehicle?.registrationNumber ?? 'vehicle'} · {dateTime(booking.scheduledAt)}
        </p>
        <Textarea
          label="Reason (optional)"
          value={note}
          onChange={(e) => setNote(e.target.value)}
          maxLength={300}
          rows={3}
          placeholder={copy.placeholder}
          hint={`${note.length}/300`}
        />
      </form>
    </Modal>
  );
}
