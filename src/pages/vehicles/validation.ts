// Client-side validation for vehicle registration. Mirrors the backend DTO rules
// (backend/src/vechicles/DTO/vehicle.dto.ts, customers/DTO/customer.dto.ts) so
// users see problems before submitting; the server remains the authority.

export const VEHICLE_TYPES = ['CAR', 'SUV', 'BIKE', 'SCOOTER', 'VAN', 'TRUCK', 'OTHER'] as const;
export const FUEL_TYPES = ['Petrol', 'Diesel', 'CNG', 'Electric', 'Hybrid'] as const;
export const TRANSMISSIONS = ['Manual', 'Automatic'] as const;

export const REG_PATTERN = /^[A-Z0-9]{4,12}$/;
export const VIN_PATTERN = /^[A-HJ-NPR-Z0-9]{17}$/;
export const PHONE_PATTERN = /^\+?[0-9]{10,13}$/;
export const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export const normaliseReg = (value: string) => value.replace(/[\s-]/g, '').toUpperCase();
export const normalisePhone = (value: string) => value.replace(/[\s-]/g, '');
export const normaliseVin = (value: string) => value.trim().toUpperCase();

export function validateRegistrationNumber(value: string): string | undefined {
  const reg = normaliseReg(value);
  if (!reg) return 'Registration number is required';
  if (!REG_PATTERN.test(reg)) return 'Use 4–12 letters and digits, e.g. TS09EA1234';
  return undefined;
}

/** VIN is optional; when present it must be 17 characters without I, O or Q. */
export function validateVin(value: string): string | undefined {
  const vin = normaliseVin(value);
  if (!vin) return undefined;
  if (vin.length !== 17) return 'VIN must be exactly 17 characters';
  if (/[IOQ]/.test(vin)) return 'VIN cannot contain the letters I, O or Q';
  if (!VIN_PATTERN.test(vin)) return 'VIN may only contain letters and digits';
  return undefined;
}

export function validatePhone(value: string): string | undefined {
  const phone = normalisePhone(value);
  if (!phone) return 'Phone number is required';
  if (!PHONE_PATTERN.test(phone)) return 'Enter a 10–13 digit phone number';
  return undefined;
}

export function validateEmail(value: string): string | undefined {
  const email = value.trim();
  if (!email) return 'Email is required';
  if (!EMAIL_PATTERN.test(email)) return 'Enter a valid email address';
  return undefined;
}

export function validateYear(value: string, now: Date = new Date()): string | undefined {
  if (!value.trim()) return undefined;
  const year = Number(value);
  const max = now.getFullYear() + 1;
  if (!Number.isInteger(year) || year < 1950 || year > max) return `Year must be between 1950 and ${max}`;
  return undefined;
}

export function validateMileage(value: string): string | undefined {
  if (!value.trim()) return undefined;
  const km = Number(value);
  if (!Number.isInteger(km) || km < 0) return 'Mileage must be a whole number of kilometres';
  return undefined;
}

export interface OwnerForm {
  name: string;
  email: string;
  phone: string;
  city: string;
  address: string;
}

export interface VehicleForm {
  type: string;
  brand: string;
  model: string;
  variant: string;
  manufacturingYear: string;
  fuelType: string;
  transmission: string;
  color: string;
  currentMileage: string;
}

export interface RegistrationForm {
  registrationNumber: string;
  vin: string;
  engineNumber: string;
  registrationDate: string;
  insuranceProvider: string;
  insuranceExpiry: string;
}

export type FormErrors<T> = Partial<Record<keyof T, string>>;

export const emptyOwner = (): OwnerForm => ({ name: '', email: '', phone: '', city: '', address: '' });
export const emptyVehicle = (): VehicleForm => ({
  type: 'CAR',
  brand: '',
  model: '',
  variant: '',
  manufacturingYear: '',
  fuelType: '',
  transmission: '',
  color: '',
  currentMileage: '',
});
export const emptyRegistration = (): RegistrationForm => ({
  registrationNumber: '',
  vin: '',
  engineNumber: '',
  registrationDate: '',
  insuranceProvider: '',
  insuranceExpiry: '',
});

function clean<T extends object>(errors: FormErrors<T>): FormErrors<T> {
  const out: FormErrors<T> = {};
  for (const [k, v] of Object.entries(errors) as [keyof T, string | undefined][]) if (v) out[k] = v;
  return out;
}

export function hasErrors(errors: object): boolean {
  return Object.values(errors).some(Boolean);
}

export function validateOwner(o: OwnerForm): FormErrors<OwnerForm> {
  const name = o.name.trim();
  return clean<OwnerForm>({
    name: !name ? 'Name is required' : name.length < 2 || name.length > 80 ? 'Name must be 2–80 characters' : undefined,
    email: validateEmail(o.email),
    phone: validatePhone(o.phone),
    city: o.city.trim().length > 60 ? 'City must be at most 60 characters' : undefined,
    address: o.address.trim().length > 200 ? 'Address must be at most 200 characters' : undefined,
  });
}

export function validateVehicle(v: VehicleForm, now: Date = new Date()): FormErrors<VehicleForm> {
  return clean<VehicleForm>({
    type: (VEHICLE_TYPES as readonly string[]).includes(v.type) ? undefined : 'Choose a vehicle type',
    brand: !v.brand.trim() ? 'Brand is required' : v.brand.trim().length > 50 ? 'Brand is too long' : undefined,
    model: !v.model.trim() ? 'Model is required' : v.model.trim().length > 50 ? 'Model is too long' : undefined,
    variant: v.variant.trim().length > 50 ? 'Variant is too long' : undefined,
    manufacturingYear: validateYear(v.manufacturingYear, now),
    currentMileage: validateMileage(v.currentMileage),
    color: v.color.trim().length > 30 ? 'Colour is too long' : undefined,
  });
}

export function validateRegistration(r: RegistrationForm, today: Date = new Date()): FormErrors<RegistrationForm> {
  const regDate = r.registrationDate ? new Date(r.registrationDate) : null;
  const expiry = r.insuranceExpiry ? new Date(r.insuranceExpiry) : null;
  return clean<RegistrationForm>({
    registrationNumber: validateRegistrationNumber(r.registrationNumber),
    vin: validateVin(r.vin),
    engineNumber: r.engineNumber.trim().length > 30 ? 'Engine number is too long' : undefined,
    registrationDate:
      regDate && regDate.getTime() > today.getTime() ? 'Registration date cannot be in the future' : undefined,
    insuranceExpiry:
      regDate && expiry && expiry.getTime() < regDate.getTime()
        ? 'Insurance expiry cannot be before the registration date'
        : undefined,
    insuranceProvider: r.insuranceProvider.trim().length > 60 ? 'Insurer name is too long' : undefined,
  });
}

export type OwnerSelection = { mode: 'existing'; customerId: string } | { mode: 'new'; data: OwnerForm };

const opt = (value: string) => {
  const t = value.trim();
  return t ? t : undefined;
};
const optNum = (value: string) => (value.trim() ? Number(value) : undefined);

/** Payload for POST /vehicles/register. Empty optional values are omitted. */
export function buildRegisterPayload(owner: OwnerSelection, v: VehicleForm, r: RegistrationForm) {
  const vehicle = {
    registrationNumber: normaliseReg(r.registrationNumber),
    type: v.type,
    brand: v.brand.trim(),
    model: v.model.trim(),
    variant: opt(v.variant),
    manufacturingYear: optNum(v.manufacturingYear),
    fuelType: opt(v.fuelType),
    transmission: opt(v.transmission),
    color: opt(v.color),
    currentMileage: optNum(v.currentMileage),
    vin: r.vin.trim() ? normaliseVin(r.vin) : undefined,
    engineNumber: r.engineNumber.trim() ? r.engineNumber.trim().toUpperCase() : undefined,
    registrationDate: opt(r.registrationDate),
    insuranceProvider: opt(r.insuranceProvider),
    insuranceExpiry: opt(r.insuranceExpiry),
  };
  const stripped = Object.fromEntries(Object.entries(vehicle).filter(([, val]) => val !== undefined));

  if (owner.mode === 'existing') return { customerId: owner.customerId, vehicle: stripped };
  const customer = Object.fromEntries(
    Object.entries({
      name: owner.data.name.trim(),
      email: owner.data.email.trim().toLowerCase(),
      phone: normalisePhone(owner.data.phone),
      city: opt(owner.data.city),
      address: opt(owner.data.address),
    }).filter(([, val]) => val !== undefined),
  );
  return { customer, vehicle: stripped };
}

/** Days until a date (negative when in the past); null when no date. */
export function daysUntil(value: string | null | undefined, now: Date = new Date()): number | null {
  if (!value) return null;
  const target = new Date(value);
  if (Number.isNaN(target.getTime())) return null;
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const startOfTarget = new Date(target.getFullYear(), target.getMonth(), target.getDate()).getTime();
  return Math.round((startOfTarget - startOfToday) / 86_400_000);
}
