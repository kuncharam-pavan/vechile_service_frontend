import { useState, type FormEvent } from 'react';
import { ClipboardList } from 'lucide-react';
import { api } from '../../../lib/api';
import { dateTime, fromDateTimeInput, num, titleCase } from '../../../lib/format';
import { useMutation } from '../../../lib/hooks';
import { Button, Input, Modal, Select } from '../../../components/ui';
import { useAuth } from '../../../auth/AuthContext';
import { PlateBadge } from '../../vehicles/components/PlateBadge';
import type { Booking, JobCard, MechanicRef } from '../../jobs/types';
import { FUEL_LEVELS, PRIORITIES } from '../../jobs/utils';
import { SearchSelect } from '../../jobs/components/SearchSelect';

/** Vehicle arrived for its booking: record intake details and open the job card (POST /bookings/:id/check-in). */
export function CheckInModal({
  booking,
  onClose,
  onDone,
}: {
  booking: Booking;
  onClose: () => void;
  onDone: (job: JobCard) => void;
}) {
  const { can } = useAuth();
  const [odometer, setOdometer] = useState('');
  const [fuelLevel, setFuelLevel] = useState('');
  const [priority, setPriority] = useState('NORMAL');
  const [promisedAt, setPromisedAt] = useState('');
  const [mechanicId, setMechanicId] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const lastKm = booking.vehicle?.currentMileage ?? null;

  const checkIn = useMutation((body: Record<string, unknown>) => api.post<JobCard>(`/bookings/${booking.id}/check-in`, body), {
    success: (j) => `Checked in — job card ${j.orderNumber} opened`,
    onSuccess: onDone,
  });

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const next: Record<string, string> = {};
    const odo = odometer === '' ? undefined : Number(odometer);
    if (odo !== undefined && (!Number.isInteger(odo) || odo < 0 || odo > 9_999_999)) next.odometer = 'Enter a whole number of km';
    else if (odo !== undefined && lastKm !== null && odo < lastKm) next.odometer = `Must be at least the recorded ${num(lastKm)} km`;
    const promised = promisedAt ? fromDateTimeInput(promisedAt) : '';
    if (promisedAt && !promised) next.promisedAt = 'Enter a valid date and time';
    else if (promised && new Date(promised).getTime() <= Date.now()) next.promisedAt = 'Promised delivery must be in the future';
    setErrors(next);
    if (Object.keys(next).length) return;
    await checkIn.run({
      priority,
      ...(odo !== undefined && { odometerReading: odo }),
      ...(fuelLevel && { fuelLevel }),
      ...(promised && { promisedAt: promised }),
      ...(mechanicId && { mechanicId }),
    });
  };

  return (
    <Modal
      open
      onClose={onClose}
      size="lg"
      title={`Check in ${booking.bookingNumber}`}
      description="Record the vehicle’s condition at arrival. A job card opens with the booking’s complaint."
      footer={
        <>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" form="booking-check-in" icon={ClipboardList} loading={checkIn.loading}>
            Check in & open job card
          </Button>
        </>
      }
    >
      <form id="booking-check-in" onSubmit={submit} className="grid grid-cols-1 gap-4 md:grid-cols-2" noValidate>
        <div className="flex flex-wrap items-center gap-3 rounded-xl border border-slate-200 bg-slate-50/70 p-3 text-sm md:col-span-2">
          {booking.vehicle && <PlateBadge value={booking.vehicle.registrationNumber} />}
          <div className="min-w-0">
            <p className="font-medium text-slate-800">
              {booking.vehicle ? `${booking.vehicle.brand} ${booking.vehicle.model}` : 'Vehicle'} · {booking.customer?.name ?? 'Customer'}
            </p>
            <p className="text-slate-500">
              Booked for {dateTime(booking.scheduledAt)}
              {booking.servicePackage ? ` · ${booking.servicePackage.name}` : ''}
            </p>
          </div>
          <p className="w-full text-slate-600">{booking.complaint}</p>
        </div>
        <Input
          label="Odometer (km)"
          type="number"
          min={lastKm ?? 0}
          inputMode="numeric"
          value={odometer}
          onChange={(e) => setOdometer(e.target.value)}
          error={errors.odometer}
          hint={lastKm !== null ? `Last recorded ${num(lastKm)} km` : undefined}
        />
        <Select
          label="Fuel level"
          value={fuelLevel}
          onChange={(e) => setFuelLevel(e.target.value)}
          placeholder="Not recorded"
          options={FUEL_LEVELS.map((f) => ({ value: f, label: f }))}
        />
        <Select
          label="Priority"
          value={priority}
          onChange={(e) => setPriority(e.target.value)}
          options={PRIORITIES.map((p) => ({ value: p, label: titleCase(p) }))}
        />
        <Input
          label="Promised delivery"
          type="datetime-local"
          value={promisedAt}
          onChange={(e) => setPromisedAt(e.target.value)}
          error={errors.promisedAt}
        />
        {can('staff.read') && (
          <div className="md:col-span-2">
            <SearchSelect<MechanicRef>
              label="Technician (optional)"
              path="/mechanics"
              query={{ isActive: true, isAvailable: true }}
              value={mechanicId}
              onChange={(id) => setMechanicId(id)}
              optionLabel={(m) => m.name}
              optionMeta={(m) => `${m.specialization ?? 'General'} · ${num(m.activeJobs ?? 0)} active job(s)`}
              placeholder="Assign now or later"
            />
          </div>
        )}
      </form>
    </Modal>
  );
}
