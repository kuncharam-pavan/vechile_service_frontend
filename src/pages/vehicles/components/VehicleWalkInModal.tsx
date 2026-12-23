import { useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { ClipboardList } from 'lucide-react';
import { Button, Input, Modal, Select, Textarea } from '../../../components/ui';
import { useAuth } from '../../../auth/AuthContext';
import { api } from '../../../lib/api';
import { useList, useMutation } from '../../../lib/hooks';
import { fromDateTimeInput, num, titleCase, toDateTimeInput } from '../../../lib/format';
import { PRIORITIES, type Priority } from '../../../lib/types';
import { FUEL_LEVELS } from '../../jobs/utils';
import type { MechanicRow } from '../../staff/types';
import { PlateBadge } from './PlateBadge';

interface WalkInVehicle {
  id: string;
  registrationNumber: string;
  brand: string;
  model: string;
  currentMileage?: number | null;
  customer?: { name: string } | null;
}

interface Props {
  open: boolean;
  onClose: () => void;
  vehicle: WalkInVehicle;
}

/** Opens a job card for this vehicle without a booking (walk-in check-in). */
export function VehicleWalkInModal({ open, onClose, vehicle }: Props) {
  const [busy, setBusy] = useState(false);
  return (
    <Modal
      open={open}
      onClose={onClose}
      size="lg"
      title="Walk-in check-in"
      description="Open a job card for this vehicle now, without a booking."
      footer={
        <>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" form="vehicle-walk-in-form" icon={ClipboardList} loading={busy}>
            Open job card
          </Button>
        </>
      }
    >
      {open && <WalkInForm vehicle={vehicle} onClose={onClose} onBusyChange={setBusy} />}
    </Modal>
  );
}

interface WalkInErrors {
  complaint?: string;
  odometer?: string;
  promisedAt?: string;
}

function WalkInForm({
  vehicle,
  onClose,
  onBusyChange,
}: {
  vehicle: WalkInVehicle;
  onClose: () => void;
  onBusyChange: (busy: boolean) => void;
}) {
  const navigate = useNavigate();
  const { can } = useAuth();
  const canAssign = can('staff.read');
  const [complaint, setComplaint] = useState('');
  const [odometer, setOdometer] = useState(vehicle.currentMileage != null ? String(vehicle.currentMileage) : '');
  const [fuelLevel, setFuelLevel] = useState('');
  const [priority, setPriority] = useState<Priority>('NORMAL');
  const [promisedAt, setPromisedAt] = useState('');
  const [mechanicId, setMechanicId] = useState('');
  const [errors, setErrors] = useState<WalkInErrors>({});
  const mechanics = useList<MechanicRow>(canAssign ? '/mechanics' : null, { isActive: true, isAvailable: true, limit: 100 });

  const create = useMutation((body: Record<string, unknown>) => api.post<{ id: string; orderNumber: string }>('/service-orders', body), {
    success: (j) => `Job card ${j.orderNumber} opened`,
    onSuccess: (j) => {
      onClose();
      navigate(`/jobs/${j.id}`);
    },
  });

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const next: WalkInErrors = {};
    const text = complaint.trim();
    if (text.length < 3) next.complaint = 'Describe the complaint or requested work (at least 3 characters)';
    const odo = odometer.trim() === '' ? undefined : Number(odometer);
    if (odo !== undefined && (!Number.isInteger(odo) || odo < 0)) next.odometer = 'Enter a whole number of km';
    else if (odo !== undefined && vehicle.currentMileage != null && odo < vehicle.currentMileage)
      next.odometer = `Must be at least the recorded ${num(vehicle.currentMileage)} km`;
    if (promisedAt && new Date(promisedAt).getTime() <= Date.now()) next.promisedAt = 'Promised delivery must be in the future';
    setErrors(next);
    if (Object.keys(next).length) return;
    onBusyChange(true);
    await create.run({
      vehicleId: vehicle.id,
      complaint: text,
      priority,
      ...(odo !== undefined && { odometerReading: odo }),
      ...(fuelLevel && { fuelLevel }),
      ...(promisedAt && { promisedAt: fromDateTimeInput(promisedAt) }),
      ...(mechanicId && { mechanicId }),
    });
    onBusyChange(false);
  };

  return (
    <form id="vehicle-walk-in-form" onSubmit={submit} className="grid grid-cols-1 gap-4 md:grid-cols-2" noValidate>
      <div className="flex flex-wrap items-center gap-3 rounded-xl border border-slate-200 bg-slate-50/70 p-3 text-sm md:col-span-2">
        <PlateBadge value={vehicle.registrationNumber} />
        <span className="font-medium text-slate-800">
          {vehicle.brand} {vehicle.model}
        </span>
        {vehicle.customer?.name && <span className="text-slate-500">· {vehicle.customer.name}</span>}
      </div>
      <Textarea
        label="Complaint / requested work"
        required
        rows={3}
        maxLength={1000}
        placeholder="e.g. Brake noise while stopping, periodic 20,000 km service"
        value={complaint}
        error={errors.complaint}
        onChange={(e) => setComplaint(e.target.value)}
        containerClassName="md:col-span-2"
      />
      <Input
        label="Odometer (km)"
        type="number"
        inputMode="numeric"
        min={vehicle.currentMileage ?? 0}
        value={odometer}
        error={errors.odometer}
        hint={vehicle.currentMileage != null ? `Last recorded ${num(vehicle.currentMileage)} km` : undefined}
        onChange={(e) => setOdometer(e.target.value)}
      />
      <Select
        label="Fuel level"
        placeholder="Not recorded"
        options={FUEL_LEVELS.map((f) => ({ value: f, label: f }))}
        value={fuelLevel}
        onChange={(e) => setFuelLevel(e.target.value)}
      />
      <Select
        label="Priority"
        options={PRIORITIES.map((p) => ({ value: p, label: titleCase(p) }))}
        value={priority}
        onChange={(e) => setPriority(e.target.value as Priority)}
      />
      <Input
        label="Promised delivery"
        type="datetime-local"
        min={toDateTimeInput(new Date())}
        value={promisedAt}
        error={errors.promisedAt}
        onChange={(e) => setPromisedAt(e.target.value)}
      />
      {canAssign && (
        <Select
          label="Technician (optional)"
          placeholder={mechanics.loading ? 'Loading technicians…' : mechanics.rows.length ? 'Assign later' : 'No technician is available right now'}
          options={mechanics.rows.map((m) => ({
            value: m.id,
            label: `${m.name}${m.specialization ? ` · ${m.specialization}` : ''} · ${m.activeJobs ?? 0} active`,
          }))}
          value={mechanicId}
          onChange={(e) => setMechanicId(e.target.value)}
          containerClassName="md:col-span-2"
        />
      )}
    </form>
  );
}

export default VehicleWalkInModal;
