import { describe, expect, it } from 'vitest';
import {
  buildMechanicPayload,
  emptyMechanicForm,
  mechanicToForm,
  summariseTeam,
  validateMechanicForm,
  workloadLabel,
  workloadPercent,
  workloadTone,
} from './utils';

const valid = { ...emptyMechanicForm(), name: 'Ravi Kumar', phone: '98480 22338' };

describe('validateMechanicForm', () => {
  it('accepts a minimal technician', () => {
    expect(validateMechanicForm(valid)).toEqual({});
  });

  it('mirrors the API rules', () => {
    expect(validateMechanicForm({ ...valid, name: 'R' }).name).toBeDefined();
    expect(validateMechanicForm({ ...valid, phone: '+919848022338' }).phone).toMatch(/10-digit/);
    expect(validateMechanicForm({ ...valid, email: 'not-an-email' }).email).toBeDefined();
    expect(validateMechanicForm({ ...valid, hourlyRate: '-1' }).hourlyRate).toBeDefined();
    expect(validateMechanicForm({ ...valid, hourlyRate: '450.555' }).hourlyRate).toMatch(/2 decimal/);
    expect(validateMechanicForm({ ...valid, isActive: false, isAvailable: true }).isAvailable).toBeDefined();
  });
});

describe('buildMechanicPayload', () => {
  it('omits empty values on create', () => {
    expect(buildMechanicPayload({ ...valid, email: 'RAVI@Example.com ', hourlyRate: '450' }, 'create', true)).toEqual({
      name: 'Ravi Kumar',
      phone: '9848022338',
      email: 'ravi@example.com',
      hourlyRate: 450,
      isActive: true,
      isAvailable: true,
    });
  });

  it('clears emptied fields on edit and respects login permission', () => {
    const edit = buildMechanicPayload(valid, 'edit', true);
    expect(edit).toMatchObject({ email: null, specialization: null, skillLevel: null, userId: null });
    expect('userId' in buildMechanicPayload(valid, 'edit', false)).toBe(false);
  });

  it('never marks an inactive technician available', () => {
    expect(buildMechanicPayload({ ...valid, isActive: false, isAvailable: true }, 'edit', false).isAvailable).toBe(false);
  });

  it('maps an API row into the form', () => {
    const form = mechanicToForm({
      id: 'm1',
      name: 'Asha',
      phone: '9000000001',
      hourlyRate: 0,
      isAvailable: false,
      isActive: true,
      createdAt: '2026-01-01T00:00:00Z',
      joinedAt: '2025-04-01T00:00:00.000Z',
      user: { id: 'u1', email: 'asha@workshop.in' },
    });
    expect(form).toMatchObject({ hourlyRate: '', joinedAt: '2025-04-01', userId: 'u1', isAvailable: false });
  });
});

describe('workload', () => {
  it('labels and scales workload', () => {
    expect(workloadLabel(0)).toBe('Free');
    expect(workloadLabel(1)).toBe('1 active job');
    expect(workloadLabel(3)).toBe('3 active jobs');
    expect(workloadPercent(2, 4)).toBe(50);
    expect(workloadPercent(0, 4)).toBe(0);
    expect(workloadTone(0, 4)).toBe('green');
    expect(workloadTone(4, 4)).toBe('amber');
    expect(workloadTone(1, 1)).toBe('blue');
  });

  it('summarises the active team', () => {
    expect(
      summariseTeam([
        { isActive: true, isAvailable: true, activeJobs: 2 },
        { isActive: true, isAvailable: false, activeJobs: 0 },
        { isActive: false, isAvailable: false, activeJobs: 0 },
      ]),
    ).toEqual({ total: 2, available: 1, busy: 1, activeJobs: 2 });
  });
});
