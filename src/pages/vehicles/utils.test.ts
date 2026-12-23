import { describe, expect, it } from 'vitest';
import {
  buildVehicleUpdatePayload,
  conflictField,
  dueLabel,
  dueStatus,
  formsFromVehicle,
  nextServiceByVehicle,
  nextServiceReminder,
  openJob,
  serviceHistoryCopy,
  validateVehicleEdit,
  vehicleListQuery,
  vehicleSpecLine,
  vehicleTitle,
} from './utils';
import type { VehicleRecord } from './types';

const now = new Date(2026, 11, 18, 9, 30);

describe('dueStatus', () => {
  it('classifies due dates', () => {
    expect(dueStatus(null, now)).toEqual({ state: 'none', days: null });
    expect(dueStatus('2026-12-10', now)).toEqual({ state: 'overdue', days: -8 });
    expect(dueStatus('2026-12-18', now)).toEqual({ state: 'today', days: 0 });
    expect(dueStatus('2027-01-10', now)).toEqual({ state: 'soon', days: 23 });
    expect(dueStatus('2027-03-01', now)).toEqual({ state: 'ok', days: 73 });
    expect(dueStatus('2026-12-25', now, 5)).toEqual({ state: 'ok', days: 7 });
  });
});

describe('next service reminders', () => {
  const reminders = [
    { vehicleId: 'v1', reminderStatus: 'COMPLETED', reminderDate: '2026-06-01', reminderMileage: null },
    { vehicleId: 'v1', reminderStatus: 'PENDING', reminderDate: '2027-02-01', reminderMileage: 30000 },
    { vehicleId: 'v1', reminderStatus: 'SENT', reminderDate: '2027-01-05', reminderMileage: null },
    { vehicleId: 'v2', reminderStatus: 'PENDING', reminderDate: null, reminderMileage: 45000 },
    { vehicleId: 'v3', reminderStatus: 'CANCELLED', reminderDate: '2027-01-01', reminderMileage: null },
  ];

  it('picks the earliest open reminder', () => {
    expect(nextServiceReminder(reminders.filter((r) => r.vehicleId === 'v1'))?.reminderDate).toBe('2027-01-05');
    expect(nextServiceReminder(reminders.filter((r) => r.vehicleId === 'v2'))?.reminderMileage).toBe(45000);
    expect(nextServiceReminder(reminders.filter((r) => r.vehicleId === 'v3'))).toBeNull();
    expect(nextServiceReminder(undefined)).toBeNull();
  });

  it('groups by vehicle', () => {
    const map = nextServiceByVehicle(reminders);
    expect([...map.keys()].sort()).toEqual(['v1', 'v2']);
    expect(map.get('v1')?.reminderStatus).toBe('SENT');
  });
});

describe('list helpers', () => {
  it('sends the fuel filter to the server with the other filters', () => {
    expect(vehicleListQuery({ search: ' creta ', type: 'SUV', fuel: 'Diesel', page: 3 }, 20)).toEqual({
      search: 'creta',
      type: 'SUV',
      fuelType: 'Diesel',
      page: 3,
      limit: 20,
    });
  });

  it('drops blank filters from the list query', () => {
    expect(vehicleListQuery({ search: '  ', type: '', fuel: '', page: 1 }, 20)).toEqual({
      search: undefined,
      type: undefined,
      fuelType: undefined,
      page: 1,
      limit: 20,
    });
  });

  it('finds the open job card', () => {
    expect(openJob([{ id: '1', orderNumber: 'JC-1', status: 'DELIVERED' }, { id: '2', orderNumber: 'JC-2', status: 'IN_PROGRESS' }])?.id).toBe('2');
    expect(openJob([{ id: '1', orderNumber: 'JC-1', status: 'CANCELLED' }])).toBeNull();
  });
});

describe('conflictField', () => {
  it('maps 409 messages to fields', () => {
    expect(conflictField('A vehicle with this registration number already exists')).toBe('registrationNumber');
    expect(conflictField('A vehicle with this VIN already exists')).toBe('vin');
    expect(conflictField('A customer with this phone number already exists. Select the existing customer instead.')).toBe('phone');
    expect(conflictField('A customer with this email already exists.')).toBe('email');
    expect(conflictField('Something else')).toBeNull();
  });
});

describe('vehicle forms', () => {
  const vehicle: VehicleRecord = {
    id: 'v1',
    registrationNumber: 'TS09EA1234',
    type: 'CAR',
    brand: 'Hyundai',
    model: 'Creta',
    variant: 'SX',
    manufacturingYear: 2022,
    color: null,
    fuelType: 'Petrol',
    transmission: null,
    currentMileage: 18000,
    vin: null,
    engineNumber: null,
    registrationDate: '2022-03-04T00:00:00.000Z',
    insuranceProvider: 'ICICI Lombard',
    insuranceExpiry: '2027-03-03T00:00:00.000Z',
    customerId: 'c1',
    createdAt: '2026-01-01T00:00:00.000Z',
  };

  it('describes a vehicle', () => {
    expect(vehicleTitle(vehicle)).toBe('Hyundai Creta SX');
    expect(vehicleSpecLine(vehicle)).toBe('2022 · Petrol');
  });

  it('turns a saved vehicle into form state with YYYY-MM-DD dates', () => {
    const { vehicle: v, registration: r } = formsFromVehicle(vehicle);
    expect(v).toMatchObject({ variant: 'SX', manufacturingYear: '2022', color: '', currentMileage: '18000' });
    expect(r).toMatchObject({ registrationDate: '2022-03-04', insuranceExpiry: '2027-03-03', vin: '' });
  });
});

describe('buildVehicleUpdatePayload', () => {
  const vehicle: VehicleRecord = {
    id: 'v1',
    registrationNumber: 'TS09EA1234',
    type: 'CAR',
    brand: 'Hyundai',
    model: 'Creta',
    variant: 'SX',
    manufacturingYear: 2022,
    color: 'Polar White',
    fuelType: 'Petrol',
    transmission: 'Manual',
    currentMileage: 18000,
    vin: 'MA3EWDE1S00123456',
    engineNumber: 'K12MN1234567',
    registrationDate: '2022-03-04T00:00:00.000Z',
    insuranceProvider: 'ICICI Lombard',
    insuranceExpiry: '2027-03-03T00:00:00.000Z',
    customerId: 'c1',
    createdAt: '2026-01-01T00:00:00.000Z',
  };
  const saved = formsFromVehicle(vehicle);

  it('sends nothing when nothing changed', () => {
    expect(buildVehicleUpdatePayload(vehicle, saved.vehicle, saved.registration)).toEqual({});
  });

  it('ignores whitespace and letter-case differences the server normalises', () => {
    const payload = buildVehicleUpdatePayload(
      vehicle,
      { ...saved.vehicle, brand: ' Hyundai ', variant: 'SX  ' },
      { ...saved.registration, registrationNumber: 'ts 09 ea-1234', vin: 'ma3ewde1s00123456', engineNumber: 'k12mn1234567' },
    );
    expect(payload).toEqual({});
  });

  it('sends null for every optional value that was emptied, including saved dates', () => {
    const payload = buildVehicleUpdatePayload(
      vehicle,
      { ...saved.vehicle, variant: ' ', manufacturingYear: '', color: '', fuelType: '', transmission: '' },
      { ...saved.registration, vin: '', engineNumber: '', registrationDate: '', insuranceProvider: '', insuranceExpiry: '' },
    );
    expect(payload).toEqual({
      variant: null,
      manufacturingYear: null,
      color: null,
      fuelType: null,
      transmission: null,
      vin: null,
      engineNumber: null,
      registrationDate: null,
      insuranceProvider: null,
      insuranceExpiry: null,
    });
  });

  it('sends only the edited values, normalised, with dates as YYYY-MM-DD', () => {
    const payload = buildVehicleUpdatePayload(
      vehicle,
      { ...saved.vehicle, model: ' Creta N Line ', manufacturingYear: '2023', currentMileage: '21500', color: 'Abyss Black' },
      { ...saved.registration, registrationNumber: 'ts09eb 0001', engineNumber: 'g4fg9876', insuranceExpiry: '2028-03-03' },
    );
    expect(payload).toEqual({
      registrationNumber: 'TS09EB0001',
      model: 'Creta N Line',
      manufacturingYear: 2023,
      color: 'Abyss Black',
      currentMileage: 21500,
      engineNumber: 'G4FG9876',
      insuranceExpiry: '2028-03-03',
    });
  });

  it('fills in values that were never recorded and leaves still-empty ones out', () => {
    const bare: VehicleRecord = { ...vehicle, variant: null, color: null, currentMileage: null, registrationDate: null, insuranceExpiry: null };
    const forms = formsFromVehicle(bare);
    expect(buildVehicleUpdatePayload(bare, forms.vehicle, forms.registration)).toEqual({});
    expect(
      buildVehicleUpdatePayload(bare, { ...forms.vehicle, currentMileage: '5200' }, { ...forms.registration, registrationDate: '2021-07-15' }),
    ).toEqual({ currentMileage: 5200, registrationDate: '2021-07-15' });
  });
});

describe('dueLabel', () => {
  it('describes each state', () => {
    expect(dueLabel({ state: 'none', days: null })).toBe('Not set');
    expect(dueLabel({ state: 'overdue', days: -3 }, 'Expired')).toBe('Expired 3 days ago');
    expect(dueLabel({ state: 'overdue', days: -1 })).toBe('Overdue 1 day ago');
    expect(dueLabel({ state: 'today', days: 0 })).toBe('Due today');
    expect(dueLabel({ state: 'soon', days: 12 })).toBe('Due in 12 days');
    expect(dueLabel({ state: 'ok', days: 90 })).toBe('In 90 days');
  });
});

describe('validateVehicleEdit', () => {
  it('blocks lowering or removing a recorded odometer', () => {
    const original = { currentMileage: 42000 };
    expect(validateVehicleEdit(original, { currentMileage: '41000' }).currentMileage).toMatch(/lower/);
    expect(validateVehicleEdit(original, { currentMileage: '' }).currentMileage).toMatch(/cannot be removed/);
    expect(validateVehicleEdit(original, { currentMileage: '42000' })).toEqual({});
    expect(validateVehicleEdit(original, { currentMileage: '43000' })).toEqual({});
  });

  it('accepts anything when no odometer was recorded', () => {
    expect(validateVehicleEdit({ currentMileage: null }, { currentMileage: '' })).toEqual({});
    expect(validateVehicleEdit({ currentMileage: null }, { currentMileage: '10' })).toEqual({});
  });
});

describe('serviceHistoryCopy', () => {
  it('tells technicians they only see their own job cards', () => {
    expect(serviceHistoryCopy('MECHANIC')).toMatchObject({
      subtitle: 'Job cards assigned to you, newest first.',
      emptyTitle: 'No job cards assigned to you',
    });
  });

  it('keeps the full-history wording for every other role', () => {
    for (const role of ['ADMIN', 'SERVICE_ADVISOR', 'ACCOUNTANT', undefined]) {
      expect(serviceHistoryCopy(role)).toMatchObject({
        subtitle: 'Every job card for this vehicle, newest first.',
        emptyTitle: 'No service history yet',
      });
    }
  });
});
