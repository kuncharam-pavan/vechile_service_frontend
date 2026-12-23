import { useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeftRight, UserRound } from 'lucide-react';
import { Button, Modal } from '../../../components/ui';
import { useAuth } from '../../../auth/AuthContext';
import { ApiError, api } from '../../../lib/api';
import { useMutation } from '../../../lib/hooks';
import { num } from '../../../lib/format';
import { CustomerPicker } from '../../customers/components/CustomerPicker';
import type { CustomerRow } from '../../customers/types';
import type { SavedVehicle, VehicleRecord } from '../types';
import { buildVehicleUpdatePayload, conflictField, formsFromVehicle, validateVehicleEdit } from '../utils';
import {
  buildRegisterPayload,
  emptyRegistration,
  emptyVehicle,
  hasErrors,
  validateRegistration,
  validateVehicle,
  type FormErrors,
  type RegistrationForm,
  type VehicleForm,
} from '../validation';
import { RegistrationFields, VehicleDetailsFields } from './VehicleFormFields';

type OwnerRef = { id: string; name: string; phone: string };

interface Props {
  open: boolean;
  onClose: () => void;
  /** Present when editing an existing vehicle. */
  vehicle?: VehicleRecord & { customer?: OwnerRef | null };
  /** Pre-selected owner when adding a vehicle. */
  initialCustomer?: CustomerRow | null;
  onSaved: (vehicle: SavedVehicle) => void;
}

/** Add a vehicle for an existing customer, or edit a vehicle's details. */
export function VehicleFormModal({ open, onClose, vehicle, initialCustomer, onSaved }: Props) {
  const formId = vehicle ? 'vehicle-edit-form' : 'vehicle-add-form';
  const [saving, setSaving] = useState(false);
  return (
    <Modal
      open={open}
      onClose={onClose}
      size="xl"
      title={vehicle ? `Edit ${vehicle.registrationNumber}` : 'Add vehicle'}
      description={
        vehicle ? 'Update specifications, registration and insurance details.' : 'Add a vehicle for a customer who is already registered.'
      }
      footer={
        <>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" form={formId} loading={saving}>
            {vehicle ? 'Save changes' : 'Add vehicle'}
          </Button>
        </>
      }
    >
      {open && (
        <VehicleForm formId={formId} vehicle={vehicle} initialCustomer={initialCustomer ?? null} onSaved={onSaved} onSavingChange={setSaving} />
      )}
    </Modal>
  );
}

function VehicleForm({
  formId,
  vehicle,
  initialCustomer,
  onSaved,
  onSavingChange,
}: {
  formId: string;
  vehicle?: Props['vehicle'];
  initialCustomer: CustomerRow | null;
  onSaved: (v: SavedVehicle) => void;
  onSavingChange: (saving: boolean) => void;
}) {
  const { can } = useAuth();
  const initial = vehicle ? formsFromVehicle(vehicle) : null;
  const [details, setDetails] = useState<VehicleForm>(initial?.vehicle ?? emptyVehicle());
  const [registration, setRegistration] = useState<RegistrationForm>(initial?.registration ?? emptyRegistration());
  const [owner, setOwner] = useState<CustomerRow | null>(initialCustomer);
  const [transferring, setTransferring] = useState(false);
  const [detailErrors, setDetailErrors] = useState<FormErrors<VehicleForm>>({});
  const [regErrors, setRegErrors] = useState<FormErrors<RegistrationForm>>({});
  const [ownerError, setOwnerError] = useState<string>();

  const save = useMutation(
    async (body: Record<string, unknown>) => {
      try {
        return vehicle ? await api.patch<SavedVehicle>(`/vehicles/${vehicle.id}`, body) : await api.post<SavedVehicle>('/vehicles', body);
      } catch (err) {
        if (err instanceof ApiError && err.status === 409) {
          const field = conflictField(err.message);
          if (field === 'registrationNumber' || field === 'vin') setRegErrors((e) => ({ ...e, [field]: err.message }));
        }
        throw err;
      }
    },
    {
      success: (v) => (vehicle ? `${v.registrationNumber} updated` : `${v.registrationNumber} added`),
      onSuccess: onSaved,
    },
  );

  const setDetail = <K extends keyof VehicleForm>(key: K, value: VehicleForm[K]) => setDetails((f) => ({ ...f, [key]: value }));
  const setReg = <K extends keyof RegistrationForm>(key: K, value: RegistrationForm[K]) => setRegistration((f) => ({ ...f, [key]: value }));

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const edit = vehicle ? validateVehicleEdit(vehicle, details) : {};
    const dErrors: FormErrors<VehicleForm> = { ...validateVehicle(details), ...(edit.currentMileage ? { currentMileage: edit.currentMileage } : {}) };
    const rErrors: FormErrors<RegistrationForm> = validateRegistration(registration);
    const oError = !vehicle && !owner ? 'Choose the customer who owns this vehicle' : undefined;
    setDetailErrors(dErrors);
    setRegErrors(rErrors);
    setOwnerError(oError);
    if (hasErrors(dErrors) || hasErrors(rErrors) || oError) return;

    let body: Record<string, unknown>;
    if (vehicle) {
      // Only changed fields are sent; emptied optional values go out as null to clear them.
      const changes = buildVehicleUpdatePayload(vehicle, details, registration);
      if (owner && owner.id !== vehicle.customerId) changes.customerId = owner.id;
      body = changes;
    } else {
      if (!owner) return;
      const payload = buildRegisterPayload({ mode: 'existing', customerId: owner.id }, details, registration);
      body = { customerId: owner.id, ...payload.vehicle };
    }
    onSavingChange(true);
    try {
      await save.run(body);
    } finally {
      onSavingChange(false);
    }
  };

  const canPickCustomer = can('customers.read');
  const currentOwner = vehicle?.customer ?? null;

  return (
    <form id={formId} onSubmit={submit} className="space-y-6" noValidate>
      <section className="space-y-3">
        <h3 className="text-sm font-semibold text-slate-900">Owner</h3>
        {vehicle && !transferring ? (
          <div className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-slate-50/70 p-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-3">
              <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-white text-brand-600 shadow-sm">
                <UserRound size={16} aria-hidden />
              </span>
              <div className="text-sm">
                <p className="font-medium text-slate-900">{owner?.name ?? currentOwner?.name ?? 'Owner on file'}</p>
                <p className="text-slate-500">{owner?.phone ?? currentOwner?.phone ?? ''}</p>
              </div>
            </div>
            {canPickCustomer && (
              <Button variant="ghost" size="sm" icon={ArrowLeftRight} onClick={() => setTransferring(true)}>
                Transfer to another customer
              </Button>
            )}
          </div>
        ) : canPickCustomer ? (
          <>
            <CustomerPicker
              value={owner}
              onChange={(c) => {
                setOwner(c);
                setOwnerError(undefined);
              }}
              error={ownerError}
            />
            {vehicle && (
              <p className="text-xs text-slate-500">
                The vehicle and its service history move to the selected customer.{' '}
                <button
                  type="button"
                  className="font-medium text-brand-600 hover:underline"
                  onClick={() => {
                    setOwner(null);
                    setTransferring(false);
                  }}
                >
                  Keep current owner
                </button>
              </p>
            )}
            {!vehicle && can('vehicles.write', 'customers.write') && (
              <p className="text-xs text-slate-500">
                New customer?{' '}
                <Link to="/vehicles/register" className="font-medium text-brand-600 hover:underline">
                  Register the customer and vehicle together
                </Link>
                .
              </p>
            )}
          </>
        ) : (
          <p className="text-sm text-amber-700">You need access to customers to choose an owner.</p>
        )}
      </section>

      <section className="space-y-3">
        <h3 className="text-sm font-semibold text-slate-900">Vehicle</h3>
        <VehicleDetailsFields
          value={details}
          errors={detailErrors}
          set={setDetail}
          minMileage={vehicle?.currentMileage ?? undefined}
          mileageHint={vehicle?.currentMileage != null ? `Recorded: ${num(vehicle.currentMileage)} km — cannot be lowered.` : undefined}
        />
      </section>

      <section className="space-y-3">
        <h3 className="text-sm font-semibold text-slate-900">Registration & insurance</h3>
        <RegistrationFields value={registration} errors={regErrors} set={setReg} />
      </section>
    </form>
  );
}

export default VehicleFormModal;
