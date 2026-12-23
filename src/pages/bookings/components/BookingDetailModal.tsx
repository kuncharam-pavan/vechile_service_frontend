import { Link } from 'react-router-dom';
import { Ban, CalendarClock, CheckCircle2, ClipboardList, Mail, Phone, UserX } from 'lucide-react';
import { dateTime, money, num, relative } from '../../../lib/format';
import { Badge, Button, DescriptionList, Modal, StatusBadge } from '../../../components/ui';
import { useAuth } from '../../../auth/AuthContext';
import { PlateBadge } from '../../vehicles/components/PlateBadge';
import type { Booking } from '../../jobs/types';
import { STATUS_LABEL } from '../../jobs/utils';
import { bookingActions, isBookingOpen, isPastTime } from '../utils';
import type { ClosingStatus } from './BookingStatusModal';

interface Props {
  booking: Booking;
  confirming: boolean;
  onClose: () => void;
  onConfirm: () => void;
  onEdit: () => void;
  onCheckIn: () => void;
  onCloseBooking: (status: ClosingStatus) => void;
}

/** Read-only booking summary with the actions allowed for its status and the user's permissions. */
export function BookingDetailModal({ booking, confirming, onClose, onConfirm, onEdit, onCheckIn, onCloseBooking }: Props) {
  const { can } = useAuth();
  const actions = bookingActions(booking);
  const canWrite = can('bookings.write');
  const canCheckIn = canWrite && can('jobs.write');
  const late = isBookingOpen(booking.status) && isPastTime(new Date(booking.scheduledAt));
  const customer = booking.customer;
  const vehicle = booking.vehicle;

  const footer =
    canWrite && isBookingOpen(booking.status) ? (
      <div className="flex w-full flex-wrap items-center justify-end gap-2">
        {actions.cancel && (
          <Button variant="ghost" icon={Ban} onClick={() => onCloseBooking('CANCELLED')} className="text-rose-600 hover:bg-rose-50">
            Cancel booking
          </Button>
        )}
        {actions.noShow && (
          <Button variant="ghost" icon={UserX} onClick={() => onCloseBooking('NO_SHOW')}>
            No-show
          </Button>
        )}
        <span className="hidden flex-1 sm:block" />
        {actions.edit && (
          <Button variant="outline" icon={CalendarClock} onClick={onEdit}>
            Edit / reschedule
          </Button>
        )}
        {actions.confirm && (
          <Button variant="secondary" icon={CheckCircle2} loading={confirming} onClick={onConfirm}>
            Confirm
          </Button>
        )}
        {actions.checkIn && canCheckIn && (
          <Button icon={ClipboardList} onClick={onCheckIn}>
            Check in
          </Button>
        )}
      </div>
    ) : (
      <Button variant="outline" onClick={onClose}>
        Close
      </Button>
    );

  return (
    <Modal open onClose={onClose} size="lg" title={`Booking ${booking.bookingNumber}`} description={`Created ${relative(booking.createdAt)}`} footer={footer}>
      <div className="space-y-5">
        <div className="flex flex-wrap items-center gap-2">
          <StatusBadge status={booking.status} />
          {late && <Badge tone="amber">Past its slot</Badge>}
          <span className="text-sm text-slate-600">
            <CalendarClock className="mr-1 inline h-4 w-4 text-slate-400" aria-hidden />
            {dateTime(booking.scheduledAt)} · {relative(booking.scheduledAt)}
          </span>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div className="rounded-xl border border-slate-200 p-3 text-sm">
            <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-500">Customer</p>
            {customer ? (
              <div className="space-y-1">
                {can('customers.read') ? (
                  <Link to={`/customers/${customer.id}`} className="font-medium text-slate-900 hover:text-brand-600">
                    {customer.name}
                  </Link>
                ) : (
                  <p className="font-medium text-slate-900">{customer.name}</p>
                )}
                {customer.phone && (
                  <a href={`tel:${customer.phone}`} className="flex items-center gap-1.5 text-slate-600 hover:text-brand-600">
                    <Phone className="h-3.5 w-3.5" aria-hidden /> {customer.phone}
                  </a>
                )}
                {customer.email && (
                  <a href={`mailto:${customer.email}`} className="flex items-center gap-1.5 text-slate-600 hover:text-brand-600">
                    <Mail className="h-3.5 w-3.5" aria-hidden /> <span className="truncate">{customer.email}</span>
                  </a>
                )}
              </div>
            ) : (
              <p className="text-slate-400">—</p>
            )}
          </div>
          <div className="rounded-xl border border-slate-200 p-3 text-sm">
            <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-500">Vehicle</p>
            {vehicle ? (
              <div className="space-y-1.5">
                {can('vehicles.read') ? (
                  <Link to={`/vehicles/${vehicle.id}`} aria-label={`Open vehicle ${vehicle.registrationNumber}`}>
                    <PlateBadge value={vehicle.registrationNumber} />
                  </Link>
                ) : (
                  <PlateBadge value={vehicle.registrationNumber} />
                )}
                <p className="text-slate-700">
                  {vehicle.brand} {vehicle.model}
                </p>
                {vehicle.currentMileage ? <p className="text-xs text-slate-500">Last recorded {num(vehicle.currentMileage)} km</p> : null}
              </div>
            ) : (
              <p className="text-slate-400">—</p>
            )}
          </div>
        </div>

        <DescriptionList
          columns={1}
          items={[
            { label: 'Complaint / requested work', value: <span className="whitespace-pre-line">{booking.complaint}</span> },
            {
              label: 'Service package',
              value: booking.servicePackage
                ? `${booking.servicePackage.name} · ${money(booking.servicePackage.labourCharge)}${
                    booking.servicePackage.estimatedMinutes ? ` · about ${num(booking.servicePackage.estimatedMinutes)} min` : ''
                  }`
                : 'None',
            },
            ...(booking.notes ? [{ label: 'Notes', value: <span className="whitespace-pre-line">{booking.notes}</span> }] : []),
            ...(booking.serviceOrder
              ? [
                  {
                    label: 'Job card',
                    value: can('jobs.read') ? (
                      <Link to={`/jobs/${booking.serviceOrder.id}`} className="font-mono font-medium text-brand-600 hover:underline">
                        {booking.serviceOrder.orderNumber} · {STATUS_LABEL[booking.serviceOrder.status] ?? booking.serviceOrder.status}
                      </Link>
                    ) : (
                      `${booking.serviceOrder.orderNumber} · ${STATUS_LABEL[booking.serviceOrder.status] ?? booking.serviceOrder.status}`
                    ),
                  },
                ]
              : []),
          ]}
        />
        {late && canWrite && (
          <p className="rounded-xl bg-amber-50 px-3 py-2 text-sm text-amber-800 ring-1 ring-amber-200">
            The booked time has passed. Check the vehicle in if it has arrived, reschedule, or mark the booking as a no-show.
          </p>
        )}
      </div>
    </Modal>
  );
}
