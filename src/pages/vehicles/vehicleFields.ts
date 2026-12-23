import type { FieldDef } from '../../components/resource/ResourcePage';
import { titleCase, toDateInput } from '../../lib/format';
import type { VehicleRecord } from './types';
import { FUEL_TYPES, TRANSMISSIONS, VEHICLE_TYPES } from './validation';

const maxYear = new Date().getFullYear() + 1;

export const vehicleTypeLabel = (t: string) => (t === 'SUV' ? 'SUV' : titleCase(t));
export const vehicleTypeOptions = VEHICLE_TYPES.map((t) => ({ value: t, label: vehicleTypeLabel(t) }));
export const fuelOptions = FUEL_TYPES.map((f) => ({ value: f, label: f }));
export const transmissionOptions = TRANSMISSIONS.map((t) => ({ value: t, label: t }));

/** Vehicle attributes shared by the add/edit forms. */
export const vehicleFields: FieldDef[] = [
  {
    name: 'registrationNumber',
    label: 'Registration number',
    type: 'text',
    required: true,
    placeholder: 'TS09EA1234',
    hint: '4–12 letters and digits; spaces are removed automatically',
  },
  { name: 'type', label: 'Vehicle type', type: 'select', required: true, options: vehicleTypeOptions },
  { name: 'brand', label: 'Brand', type: 'text', required: true, placeholder: 'Hyundai' },
  { name: 'model', label: 'Model', type: 'text', required: true, placeholder: 'Creta' },
  { name: 'variant', label: 'Variant', type: 'text', placeholder: 'SX(O) 1.5 Turbo' },
  { name: 'manufacturingYear', label: 'Manufacturing year', type: 'number', min: 1950, max: maxYear, step: 1 },
  { name: 'fuelType', label: 'Fuel type', type: 'select', options: fuelOptions },
  { name: 'transmission', label: 'Transmission', type: 'select', options: transmissionOptions },
  { name: 'color', label: 'Colour', type: 'text', placeholder: 'Polar White' },
  { name: 'currentMileage', label: 'Odometer (km)', type: 'number', min: 0, step: 1 },
  { name: 'vin', label: 'VIN / chassis number', type: 'text', hint: '17 characters, no I, O or Q' },
  { name: 'engineNumber', label: 'Engine number', type: 'text' },
  { name: 'registrationDate', label: 'Registration date', type: 'date' },
  { name: 'insuranceProvider', label: 'Insurance provider', type: 'text', placeholder: 'ICICI Lombard' },
  { name: 'insuranceExpiry', label: 'Insurance expiry', type: 'date' },
];

/** Owner selector for the generic add/edit vehicle form. */
export const ownerField: FieldDef = {
  name: 'customerId',
  label: 'Owner',
  type: 'async-select',
  required: true,
  span: 2,
  source: {
    path: '/customers',
    label: (row: { name: string; phone: string }) => `${row.name} · ${row.phone}`,
  },
};

export function vehicleToForm(v: VehicleRecord): Record<string, unknown> {
  return {
    customerId: v.customerId,
    registrationNumber: v.registrationNumber,
    type: v.type,
    brand: v.brand,
    model: v.model,
    variant: v.variant ?? '',
    manufacturingYear: v.manufacturingYear ?? '',
    fuelType: v.fuelType ?? '',
    transmission: v.transmission ?? '',
    color: v.color ?? '',
    currentMileage: v.currentMileage ?? '',
    vin: v.vin ?? '',
    engineNumber: v.engineNumber ?? '',
    registrationDate: v.registrationDate ? toDateInput(v.registrationDate) : '',
    insuranceProvider: v.insuranceProvider ?? '',
    insuranceExpiry: v.insuranceExpiry ? toDateInput(v.insuranceExpiry) : '',
  };
}
