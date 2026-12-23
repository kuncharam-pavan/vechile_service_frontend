import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { CalendarCheck, Car } from 'lucide-react';
import { api } from '../../../lib/api';
import { money, num } from '../../../lib/format';
import { useList, useMutation } from '../../../lib/hooks';
import { Button, Field, Input, Modal, Select, Textarea, cx } from '../../../components/ui';
import { useAuth } from '../../../auth/AuthContext';
import type { Booking, CustomerRef, ServicePackageRef, VehicleRef, WorkshopSettings } from '../../jobs/types';
import { useAllPages } from '../../jobs/hooks';
import { SearchSelect } from '../../jobs/components/SearchSelect';
import {
  atLocalTime,
  dayKey,
  dayRange,
  isPastTime,
  isWithinOpeningHours,
  minutesLabel,
  openingHours,
  parseTimeOfDay,
  slotOccupancy,
  timeOptions,
} from '../utils';

export interface BookingFormInitial {
  customerId?: string;
  customerName?: string;
  vehicleId?: string;
  day?: string;
  minutes?: number;
}

interface Props {
  /** Existing booking to reschedule / edit; omit to create a new one. */
  booking?: Booking;
  initial?: BookingFormInitial;
  settings?: WorkshopSettings;
  onClose: () => void;
  onSaved: (booking: Booking) => void;
}

function timeInputValue(minutes: number | null): string {
  if (minutes === null) return '';
  return `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`;
}

/** Create a booking or edit an open one (vehicle, time, package, complaint, notes). Mounted only while open. */
export function BookingFormModal({ booking, initial, settings, onClose, onSaved }: Props) {
  const { can } = useAuth();
  const editing = !!booking;
  const scheduled = booking ? new Date(booking.scheduledAt) : null;

  const [customerId, setCustomerId] = useState(booking?.customerId ?? initial?.customerId ?? '');
  const [customerName, setCustomerName] = useState(booking?.customer?.name ?? initial?.customerName ?? '');
  const [vehicleId, setVehicleId] = useState(booking?.vehicleId ?? initial?.vehicleId ?? '');
  const [packageId, setPackageId] = useState(booking?.servicePackageId ?? '');
  const [day, setDay] = useState(scheduled ? dayKey(scheduled) : (initial?.day ?? dayKey(new Date())));
  const [minutes, setMinutes] = useState<number | null>(
    scheduled ? scheduled.getHours() * 60 + scheduled.getMinutes() : (initial?.minutes ?? null),
  );
  const [complaint, setComplaint] = useState(booking?.complaint ?? '');
  const [notes, setNotes] = useState(booking?.notes ?? '');
  const [errors, setErrors] = useState<Record<string, string>>({});

  const hours = useMemo(() => openingHours(settings?.openingTime, settings?.closingTime), [settings?.openingTime, settings?.closingTime]);
  const capacity = settings?.bookingSlotCapacity;

  const vehicles = useList<VehicleRef>(customerId ? '/vehicles' : null, { customerId, limit: 100 });
  const packages = useList<ServicePackageRef>(can('catalog.read') ? '/service-packages' : null, { isActive: true, limit: 100 });

  const range = useMemo(() => (day ? dayRange(atLocalTime(day, 0)) : null), [day]);
  const dayBookings = useAllPages<Booking>(
    range ? '/bookings' : null,
    range ? { from: range.from.toISOString(), to: range.to.toISOString() } : undefined,
    3,
  );
  const occupancy = useMemo(() => slotOccupancy(dayBookings.rows, booking?.id), [dayBookings.rows, booking?.id]);

  // A customer with a single vehicle: pick it for them.
  useEffect(() => {
    if (!vehicleId && !vehicles.loading && vehicles.rows.length === 1) setVehicleId(vehicles.rows[0].id);
  }, [vehicleId, vehicles.loading, vehicles.rows]);

  const slots = useMemo(() => {
    const base = timeOptions(hours, 30);
    if (minutes !== null && !base.includes(minutes)) return [...base, minutes].sort((a, b) => a - b);
    return base;
  }, [hours, minutes]);

  const selectedVehicle = vehicles.rows.find((v) => v.id === vehicleId) ?? (booking?.vehicleId === vehicleId ? booking?.vehicle : undefined);
  const selectedPackage = packages.rows.find((p) => p.id === packageId);
  const packageOptions = useMemo(() => {
    const opts = packages.rows.map((p) => ({ value: p.id, label: `${p.name} · ${money(p.labourCharge)}` }));
    if (booking?.servicePackage && !packages.rows.some((p) => p.id === booking.servicePackage?.id)) {
      opts.push({ value: booking.servicePackage.id, label: `${booking.servicePackage.name} (no longer offered)` });
    }
    return opts;
  }, [packages.rows, booking?.servicePackage]);

  const slotState = (m: number) => {
    const at = atLocalTime(day, m);
    const used = occupancy.get(Math.floor(m / 60)) ?? 0;
    const past = isPastTime(at);
    const full = capacity !== undefined && used >= capacity;
    const outside = !isWithinOpeningHours(at, hours);
    return { used, past, full, outside, disabled: past || full || outside };
  };

  const save = useMutation(
    (body: Record<string, unknown>) =>
      booking ? api.patch<Booking>(`/bookings/${booking.id}`, body) : api.post<Booking>('/bookings', body),
    {
      success: (b) => (editing ? `Booking ${b.bookingNumber} updated` : `Booking ${b.bookingNumber} created`),
      onSuccess: onSaved,
    },
  );

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const next: Record<string, string> = {};
    if (!customerId) next.customer = 'Select the customer';
    if (!vehicleId) next.vehicle = 'Select the vehicle';
    if (!day) next.day = 'Pick a date';
    if (minutes === null) next.time = 'Pick a time slot';
    let when: Date | null = null;
    if (day && minutes !== null) {
      when = atLocalTime(day, minutes);
      const unchangedTime = scheduled && when.getTime() === scheduled.getTime();
      if (!unchangedTime) {
        if (isPastTime(when)) next.time = 'This time has already passed';
        else if (!isWithinOpeningHours(when, hours)) {
          next.time = `The workshop is open ${minutesLabel(hours.open)} – ${minutesLabel(hours.close)}`;
        } else if (capacity !== undefined && (occupancy.get(when.getHours()) ?? 0) >= capacity) {
          next.time = 'This hour is fully booked — choose another slot';
        }
      }
    }
    const text = complaint.trim();
    if (text.length < 3) next.complaint = 'Describe the work or complaint (at least 3 characters)';
    if (text.length > 1000) next.complaint = 'Keep the complaint under 1000 characters';
    if (notes.trim().length > 1000) next.notes = 'Keep notes under 1000 characters';
    setErrors(next);
    if (Object.keys(next).length || !when) return;

    if (!booking) {
      await save.run({
        customerId,
        vehicleId,
        scheduledAt: when.toISOString(),
        complaint: text,
        ...(packageId && { servicePackageId: packageId }),
        ...(notes.trim() && { notes: notes.trim() }),
      });
      return;
    }

    const body: Record<string, unknown> = {};
    if (vehicleId !== booking.vehicleId) body.vehicleId = vehicleId;
    if (!scheduled || when.getTime() !== scheduled.getTime()) body.scheduledAt = when.toISOString();
    if (text !== booking.complaint) body.complaint = text;
    if ((packageId || null) !== (booking.servicePackageId ?? null)) body.servicePackageId = packageId || null;
    if ((notes.trim() || null) !== (booking.notes?.trim() || null)) body.notes = notes.trim() || null;
    if (Object.keys(body).length === 0) {
      setErrors({ form: 'Nothing has changed yet.' });
      return;
    }
    await save.run(body);
  };

  const pickedSlot = minutes !== null && day ? slotState(minutes) : null;

  return (
    <Modal
      open
      onClose={onClose}
      size="lg"
      title={editing ? `Edit booking ${booking.bookingNumber}` : 'New booking'}
      description={
        editing
          ? 'Reschedule the visit or update what the customer asked for.'
          : 'Reserve a workshop slot for a customer’s vehicle.'
      }
      footer={
        <>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" form="booking-form" icon={CalendarCheck} loading={save.loading}>
            {editing ? 'Save changes' : 'Create booking'}
          </Button>
        </>
      }
    >
      <form id="booking-form" onSubmit={submit} className="grid grid-cols-1 gap-4 md:grid-cols-2" noValidate>
        <div className="md:col-span-2">
          {editing ? (
            <Field label="Customer">
              <p className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm text-slate-800">
                {booking.customer?.name ?? customerName}
                {booking.customer?.phone ? <span className="text-slate-500"> · {booking.customer.phone}</span> : null}
              </p>
            </Field>
          ) : (
            <SearchSelect<CustomerRef>
              label="Customer"
              required
              path="/customers"
              value={customerId}
              selectedLabel={customerName}
              onChange={(id, row) => {
                setCustomerId(id);
                setCustomerName(row?.name ?? '');
                setVehicleId('');
              }}
              optionLabel={(c) => c.name}
              optionMeta={(c) => [c.phone, c.email].filter(Boolean).join(' · ')}
              placeholder="Search by name, phone or email"
              error={errors.customer}
            />
          )}
        </div>

        <div className="md:col-span-2">
          <Select
            label="Vehicle"
            required
            value={vehicleId}
            onChange={(e) => setVehicleId(e.target.value)}
            disabled={!customerId || vehicles.loading}
            placeholder={!customerId ? 'Select the customer first' : vehicles.loading ? 'Loading vehicles…' : 'Select a vehicle'}
            options={vehicles.rows.map((v) => ({ value: v.id, label: `${v.registrationNumber} · ${v.brand} ${v.model}` }))}
            error={errors.vehicle ?? (vehicles.error ? 'Could not load this customer’s vehicles' : undefined)}
          />
          {customerId && !vehicles.loading && !vehicles.error && vehicles.rows.length === 0 && (
            <p className="mt-1.5 text-xs text-amber-700">
              No vehicles on file for this customer.{' '}
              {can('customers.read') && (
                <Link to={`/customers/${customerId}`} className="font-medium underline">
                  Register one from the customer’s profile
                </Link>
              )}
            </p>
          )}
          {selectedVehicle && (
            <p className="mt-1.5 flex items-center gap-1.5 text-xs text-slate-500">
              <Car className="h-3.5 w-3.5" aria-hidden />
              {selectedVehicle.type ? `${selectedVehicle.type.charAt(0)}${selectedVehicle.type.slice(1).toLowerCase()}` : 'Vehicle'}
              {selectedVehicle.currentMileage ? ` · last recorded ${num(selectedVehicle.currentMileage)} km` : ''}
            </p>
          )}
        </div>

        <Input
          label="Date"
          type="date"
          required
          value={day}
          min={editing ? undefined : dayKey(new Date())}
          onChange={(e) => setDay(e.target.value)}
          error={errors.day}
        />
        {!hours.valid ? (
          <Input
            label="Time"
            type="time"
            required
            value={timeInputValue(minutes)}
            onChange={(e) => setMinutes(parseTimeOfDay(e.target.value))}
            error={errors.time}
          />
        ) : (
          <Field label="Opening hours">
            <p className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm text-slate-700">
              {minutesLabel(hours.open)} – {minutesLabel(hours.close)}
              {capacity !== undefined && <span className="text-slate-500"> · {capacity} vehicles per hour</span>}
            </p>
          </Field>
        )}

        {hours.valid && day && (
          <div className="md:col-span-2">
            <fieldset>
              <legend className="mb-1.5 text-sm font-medium text-slate-700">
                Time slot <span className="text-rose-500">*</span>
              </legend>
              {dayBookings.loading && dayBookings.rows.length === 0 ? (
                <p className="text-sm text-slate-500">Checking availability…</p>
              ) : (
                <div className="grid grid-cols-3 gap-2 sm:grid-cols-5" role="radiogroup" aria-label="Time slot">
                  {slots.map((m) => {
                    const s = slotState(m);
                    const selected = m === minutes;
                    const left = capacity !== undefined ? Math.max(0, capacity - s.used) : null;
                    return (
                      <button
                        key={m}
                        type="button"
                        role="radio"
                        aria-checked={selected}
                        disabled={s.disabled && !selected}
                        onClick={() => setMinutes(m)}
                        className={cx(
                          'rounded-xl border px-2 py-2 text-center text-sm transition focus-visible:outline-2 focus-visible:outline-brand-500',
                          selected
                            ? 'border-brand-500 bg-brand-50 font-semibold text-brand-700'
                            : s.disabled
                              ? 'cursor-not-allowed border-slate-100 bg-slate-50 text-slate-300'
                              : 'border-slate-200 bg-white text-slate-700 hover:border-brand-300 hover:bg-brand-50/40',
                        )}
                      >
                        <span className="block">{minutesLabel(m)}</span>
                        <span className="block text-[11px] font-normal">
                          {s.past ? 'Passed' : s.full ? 'Full' : left !== null ? `${left} left` : 'Open'}
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}
              {dayBookings.error && <p className="mt-1.5 text-xs text-amber-700">Availability could not be loaded; the server still checks capacity.</p>}
              {errors.time && <p className="mt-1.5 text-xs text-rose-600">{errors.time}</p>}
              {pickedSlot && !errors.time && pickedSlot.disabled && minutes !== null && scheduled && (
                <p className="mt-1.5 text-xs text-slate-500">Currently booked for {minutesLabel(minutes)}.</p>
              )}
            </fieldset>
          </div>
        )}

        {can('catalog.read') && (
          <div className="md:col-span-2">
            <Select
              label="Service package (optional)"
              value={packageId}
              onChange={(e) => setPackageId(e.target.value)}
              placeholder={packages.loading ? 'Loading packages…' : 'No package — diagnose on arrival'}
              options={packageOptions}
              hint={
                selectedPackage
                  ? [
                      selectedPackage.estimatedMinutes ? `About ${num(selectedPackage.estimatedMinutes)} min` : '',
                      selectedPackage.inclusions?.length ? selectedPackage.inclusions.slice(0, 4).join(', ') : '',
                    ]
                      .filter(Boolean)
                      .join(' · ') || undefined
                  : undefined
              }
            />
          </div>
        )}

        <div className="md:col-span-2">
          <Textarea
            label="Complaint / requested work"
            required
            value={complaint}
            onChange={(e) => setComplaint(e.target.value)}
            placeholder="e.g. Periodic service, clutch feels hard, AC not cooling"
            maxLength={1000}
            error={errors.complaint}
          />
        </div>
        <div className="md:col-span-2">
          <Textarea
            label="Internal notes (optional)"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Pickup request, preferred contact time…"
            maxLength={1000}
            rows={2}
            error={errors.notes}
          />
        </div>
        {errors.form && (
          <p className="text-sm text-amber-700 md:col-span-2" role="alert">
            {errors.form}
          </p>
        )}
      </form>
    </Modal>
  );
}
