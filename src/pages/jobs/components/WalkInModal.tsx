import { useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { Car, ClipboardList } from 'lucide-react';
import { api } from '../../../lib/api';
import { fromDateTimeInput, num } from '../../../lib/format';
import { useMutation } from '../../../lib/hooks';
import { Button, Input, Modal, Select, Textarea } from '../../../components/ui';
import type { JobCard, MechanicRef, VehicleRef } from '../types';
import { FUEL_LEVELS, PRIORITIES } from '../utils';
import { SearchSelect } from './SearchSelect';

/** Walk-in check-in: opens a job card for a vehicle that arrived without a booking. */
export function WalkInModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const navigate = useNavigate();
  const [vehicleId, setVehicleId] = useState('');
  const [vehicle, setVehicle] = useState<VehicleRef | undefined>();
  const [complaint, setComplaint] = useState('');
  const [odometer, setOdometer] = useState('');
  const [fuelLevel, setFuelLevel] = useState('');
  const [priority, setPriority] = useState('NORMAL');
  const [promisedAt, setPromisedAt] = useState('');
  const [mechanicId, setMechanicId] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});

  const reset = () => {
    setVehicleId('');
    setVehicle(undefined);
    setComplaint('');
    setOdometer('');
    setFuelLevel('');
    setPriority('NORMAL');
    setPromisedAt('');
    setMechanicId('');
    setErrors({});
  };

  const create = useMutation(
    (body: Record<string, unknown>) => api.post<JobCard>('/service-orders', body),
    {
      success: (j) => `Job card ${j.orderNumber} opened`,
      onSuccess: (j) => {
        reset();
        onClose();
        navigate(`/jobs/${j.id}`);
      },
    },
  );

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const next: Record<string, string> = {};
    if (!vehicleId) next.vehicle = 'Select the vehicle';
    if (complaint.trim().length < 3) next.complaint = 'Describe the customer’s complaint';
    const odo = odometer === '' ? undefined : Number(odometer);
    if (odo !== undefined && (!Number.isInteger(odo) || odo < 0)) next.odometer = 'Enter a whole number of km';
    if (vehicle?.currentMileage && odo !== undefined && odo < vehicle.currentMileage) {
      next.odometer = `Must be at least the recorded ${num(vehicle.currentMileage)} km`;
    }
    setErrors(next);
    if (Object.keys(next).length) return;
    await create.run({
      vehicleId,
      complaint: complaint.trim(),
      priority,
      ...(odo !== undefined && { odometerReading: odo }),
      ...(fuelLevel && { fuelLevel }),
      ...(promisedAt && { promisedAt: fromDateTimeInput(promisedAt) }),
      ...(mechanicId && { mechanicId }),
    });
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      size="lg"
      title="Walk-in check-in"
      description="Open a job card for a vehicle that arrived without a booking."
      footer={
        <>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" form="walk-in-form" icon={ClipboardList} loading={create.loading}>
            Open job card
          </Button>
        </>
      }
    >
      <form id="walk-in-form" onSubmit={submit} className="grid grid-cols-1 gap-4 md:grid-cols-2" noValidate>
        <div className="md:col-span-2">
          <SearchSelect<VehicleRef>
            label="Vehicle"
            required
            path="/vehicles"
            value={vehicleId}
            onChange={(id, row) => {
              setVehicleId(id);
              setVehicle(row);
            }}
            optionLabel={(v) => `${v.registrationNumber} · ${v.brand} ${v.model}`}
            optionMeta={(v) => (v.customer ? `${v.customer.name}${v.customer.phone ? ` · ${v.customer.phone}` : ''}` : '')}
            placeholder="Search by registration number, model or owner"
            error={errors.vehicle}
            hint="Vehicle not registered yet? Register it first from Vehicle Registration."
          />
        </div>
        {vehicle && (
          <div className="flex items-center gap-3 rounded-xl border border-slate-200 bg-slate-50/70 p-3 text-sm md:col-span-2">
            <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-white text-brand-600 shadow-sm">
              <Car className="h-4 w-4" />
            </span>
            <div className="min-w-0">
              <p className="font-medium text-slate-800">
                {vehicle.brand} {vehicle.model} {vehicle.variant ?? ''}
              </p>
              <p className="text-slate-500">
                {vehicle.customer?.name ?? 'Owner on file'}
                {vehicle.currentMileage ? ` · last recorded ${num(vehicle.currentMileage)} km` : ''}
              </p>
            </div>
          </div>
        )}
        <div className="md:col-span-2">
          <Textarea
            label="Complaint / requested work"
            required
            value={complaint}
            onChange={(e) => setComplaint(e.target.value)}
            placeholder="e.g. Brake noise while stopping, periodic 20,000 km service"
            error={errors.complaint}
            maxLength={1000}
          />
        </div>
        <Input
          label="Odometer (km)"
          type="number"
          min={0}
          inputMode="numeric"
          value={odometer}
          onChange={(e) => setOdometer(e.target.value)}
          error={errors.odometer}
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
          options={PRIORITIES.map((p) => ({ value: p, label: p.charAt(0) + p.slice(1).toLowerCase() }))}
        />
        <Input
          label="Promised delivery"
          type="datetime-local"
          value={promisedAt}
          onChange={(e) => setPromisedAt(e.target.value)}
        />
        <div className="md:col-span-2">
          <SearchSelect<MechanicRef>
            label="Technician (optional)"
            path="/mechanics"
            query={{ isActive: true, isAvailable: true }}
            value={mechanicId}
            onChange={(id) => setMechanicId(id)}
            optionLabel={(m) => m.name}
            optionMeta={(m) => `${m.specialization ?? 'General'} · ${m.activeJobs ?? 0} active job(s)`}
            placeholder="Assign now or later"
          />
        </div>
      </form>
    </Modal>
  );
}
