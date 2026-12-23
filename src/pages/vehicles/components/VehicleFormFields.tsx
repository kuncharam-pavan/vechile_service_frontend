import { Input, Select, Textarea } from '../../../components/ui';
import { toDateInput } from '../../../lib/format';
import { fuelOptions, transmissionOptions, vehicleTypeOptions } from '../vehicleFields';
import {
  normaliseVin,
  type FormErrors,
  type OwnerForm,
  type RegistrationForm,
  type VehicleForm,
} from '../validation';

export type FieldSetter<T> = <K extends keyof T>(key: K, value: T[K]) => void;

interface FieldsProps<T> {
  value: T;
  errors: FormErrors<T>;
  set: FieldSetter<T>;
}

/** Keeps a saved value selectable even when it is not one of the standard options. */
function withCurrent(options: { value: string; label: string }[], current: string) {
  return current && !options.some((o) => o.value === current) ? [...options, { value: current, label: current }] : options;
}

export function OwnerFields({ value, errors, set }: FieldsProps<OwnerForm>) {
  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
      <Input
        label="Full name"
        required
        autoComplete="name"
        maxLength={80}
        value={value.name}
        error={errors.name}
        onChange={(e) => set('name', e.target.value)}
        containerClassName="sm:col-span-2"
      />
      <Input
        label="Mobile number"
        required
        type="tel"
        inputMode="tel"
        autoComplete="tel"
        placeholder="9876543210"
        value={value.phone}
        error={errors.phone}
        onChange={(e) => set('phone', e.target.value)}
      />
      <Input
        label="Email"
        required
        type="email"
        autoComplete="email"
        value={value.email}
        error={errors.email}
        hint="Invoices and service reminders are sent here."
        onChange={(e) => set('email', e.target.value)}
      />
      <Input
        label="City"
        autoComplete="address-level2"
        maxLength={60}
        value={value.city}
        error={errors.city}
        onChange={(e) => set('city', e.target.value)}
      />
      <Textarea
        label="Address"
        rows={2}
        maxLength={200}
        value={value.address}
        error={errors.address}
        onChange={(e) => set('address', e.target.value)}
        containerClassName="sm:col-span-2"
      />
    </div>
  );
}

interface VehicleDetailsProps extends FieldsProps<VehicleForm> {
  mileageHint?: string;
  minMileage?: number;
}

export function VehicleDetailsFields({ value, errors, set, mileageHint, minMileage }: VehicleDetailsProps) {
  const maxYear = new Date().getFullYear() + 1;
  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
      <Select
        label="Vehicle type"
        required
        options={vehicleTypeOptions}
        value={value.type}
        error={errors.type}
        onChange={(e) => set('type', e.target.value)}
      />
      <Input label="Brand" required maxLength={50} placeholder="Maruti Suzuki" value={value.brand} error={errors.brand} onChange={(e) => set('brand', e.target.value)} />
      <Input label="Model" required maxLength={50} placeholder="Swift" value={value.model} error={errors.model} onChange={(e) => set('model', e.target.value)} />
      <Input label="Variant" maxLength={50} placeholder="ZXi AMT" value={value.variant} error={errors.variant} onChange={(e) => set('variant', e.target.value)} />
      <Input
        label="Manufacturing year"
        type="number"
        inputMode="numeric"
        min={1950}
        max={maxYear}
        value={value.manufacturingYear}
        error={errors.manufacturingYear}
        onChange={(e) => set('manufacturingYear', e.target.value)}
      />
      <Input label="Colour" maxLength={30} value={value.color} error={errors.color} onChange={(e) => set('color', e.target.value)} />
      <Select
        label="Fuel"
        placeholder="Not specified"
        options={withCurrent(fuelOptions, value.fuelType)}
        value={value.fuelType}
        error={errors.fuelType}
        onChange={(e) => set('fuelType', e.target.value)}
      />
      <Select
        label="Transmission"
        placeholder="Not specified"
        options={withCurrent(transmissionOptions, value.transmission)}
        value={value.transmission}
        error={errors.transmission}
        onChange={(e) => set('transmission', e.target.value)}
      />
      <Input
        label="Odometer (km)"
        type="number"
        inputMode="numeric"
        min={minMileage ?? 0}
        step={1}
        value={value.currentMileage}
        error={errors.currentMileage}
        hint={mileageHint}
        onChange={(e) => set('currentMileage', e.target.value)}
      />
    </div>
  );
}

export function RegistrationFields({ value, errors, set }: FieldsProps<RegistrationForm>) {
  const today = toDateInput(new Date());
  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
      <Input
        label="Registration number"
        required
        autoCapitalize="characters"
        placeholder="TS09EA1234"
        className="font-mono uppercase tracking-wider"
        maxLength={16}
        value={value.registrationNumber}
        error={errors.registrationNumber}
        hint="Spaces and dashes are removed automatically."
        onChange={(e) => set('registrationNumber', e.target.value.toUpperCase())}
      />
      <Input
        label="VIN / chassis number"
        autoCapitalize="characters"
        className="font-mono uppercase"
        maxLength={17}
        value={value.vin}
        error={errors.vin}
        hint="17 characters; optional."
        onChange={(e) => set('vin', normaliseVin(e.target.value))}
      />
      <Input
        label="Engine number"
        autoCapitalize="characters"
        className="font-mono uppercase"
        maxLength={30}
        value={value.engineNumber}
        error={errors.engineNumber}
        onChange={(e) => set('engineNumber', e.target.value.toUpperCase())}
      />
      <Input
        label="Registration date"
        type="date"
        max={today}
        value={value.registrationDate}
        error={errors.registrationDate}
        onChange={(e) => set('registrationDate', e.target.value)}
      />
      <Input
        label="Insurance provider"
        maxLength={60}
        value={value.insuranceProvider}
        error={errors.insuranceProvider}
        onChange={(e) => set('insuranceProvider', e.target.value)}
      />
      <Input
        label="Insurance valid until"
        type="date"
        min={value.registrationDate || undefined}
        value={value.insuranceExpiry}
        error={errors.insuranceExpiry}
        onChange={(e) => set('insuranceExpiry', e.target.value)}
      />
    </div>
  );
}
