// Pure helpers for the technician pages. Validation mirrors
// backend/src/mechanics/DTO/mechanic.dto.ts; the server remains the authority.

import type { Tone } from '../../lib/format';
import type { MechanicRow } from './types';

export interface MechanicForm {
  name: string;
  phone: string;
  email: string;
  specialization: string;
  skillLevel: string;
  hourlyRate: string;
  joinedAt: string;
  isActive: boolean;
  isAvailable: boolean;
  /** Linked MECHANIC login ('' = none). */
  userId: string;
}

export type MechanicErrors = Partial<Record<keyof MechanicForm, string>>;

export const emptyMechanicForm = (): MechanicForm => ({
  name: '',
  phone: '',
  email: '',
  specialization: '',
  skillLevel: '',
  hourlyRate: '',
  joinedAt: '',
  isActive: true,
  isAvailable: true,
  userId: '',
});

export function mechanicToForm(m: MechanicRow): MechanicForm {
  return {
    name: m.name,
    phone: m.phone,
    email: m.email ?? '',
    specialization: m.specialization ?? '',
    skillLevel: m.skillLevel ?? '',
    hourlyRate: m.hourlyRate ? String(m.hourlyRate) : '',
    joinedAt: m.joinedAt ? m.joinedAt.slice(0, 10) : '',
    isActive: m.isActive,
    isAvailable: m.isAvailable,
    userId: m.userId ?? m.user?.id ?? '',
  };
}

export const normaliseMechanicPhone = (value: string) => value.replace(/[\s-]/g, '');

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export function validateMechanicForm(f: MechanicForm): MechanicErrors {
  const errors: MechanicErrors = {};
  const name = f.name.trim();
  if (name.length < 2 || name.length > 80) errors.name = 'Name must be 2–80 characters.';
  if (!/^[0-9]{10}$/.test(normaliseMechanicPhone(f.phone))) errors.phone = 'Enter a 10-digit mobile number.';
  if (f.email.trim() && !EMAIL.test(f.email.trim())) errors.email = 'Enter a valid email address.';
  if (f.specialization.trim().length > 80) errors.specialization = 'Keep the specialization under 80 characters.';
  if (f.skillLevel.trim().length > 30) errors.skillLevel = 'Keep the skill level under 30 characters.';
  if (f.hourlyRate.trim()) {
    const rate = Number(f.hourlyRate);
    const decimals = (f.hourlyRate.trim().split('.')[1] ?? '').length;
    if (!Number.isFinite(rate) || rate < 0) errors.hourlyRate = 'Enter a rate of ₹0 or more.';
    else if (decimals > 2) errors.hourlyRate = 'Use at most 2 decimal places.';
  }
  if (f.isAvailable && !f.isActive) errors.isAvailable = 'An inactive technician cannot be available for jobs.';
  return errors;
}

/**
 * POST/PATCH /mechanics body. On edit, cleared optional text fields (and an
 * unlinked login) are sent as null so the server clears them; empty numbers and
 * dates are omitted. `includeLogin` is false for users who cannot manage logins.
 */
export function buildMechanicPayload(f: MechanicForm, mode: 'create' | 'edit', includeLogin: boolean): Record<string, unknown> {
  const clear = mode === 'edit' ? null : undefined;
  const text = (v: string) => v.trim() || clear;
  const payload: Record<string, unknown> = {
    name: f.name.trim(),
    phone: normaliseMechanicPhone(f.phone),
    email: f.email.trim() ? f.email.trim().toLowerCase() : clear,
    specialization: text(f.specialization),
    skillLevel: text(f.skillLevel),
    hourlyRate: f.hourlyRate.trim() ? Math.round(Number(f.hourlyRate) * 100) / 100 : undefined,
    joinedAt: f.joinedAt || undefined,
    isActive: f.isActive,
    isAvailable: f.isActive ? f.isAvailable : false,
    userId: includeLogin ? f.userId || clear : undefined,
  };
  return Object.fromEntries(Object.entries(payload).filter(([, v]) => v !== undefined));
}

/** "Free" / "1 active job" / "3 active jobs" */
export function workloadLabel(activeJobs: number | null | undefined): string {
  const n = activeJobs ?? 0;
  if (n === 0) return 'Free';
  return `${n} active ${n === 1 ? 'job' : 'jobs'}`;
}

/** Relative workload (0–100) against the busiest technician in view. */
export function workloadPercent(activeJobs: number | null | undefined, busiest: number): number {
  const n = activeJobs ?? 0;
  if (n <= 0 || busiest <= 0) return 0;
  return Math.min(100, Math.round((n / busiest) * 100));
}

export function workloadTone(activeJobs: number | null | undefined, busiest: number): Tone {
  const n = activeJobs ?? 0;
  if (n === 0) return 'green';
  return n >= busiest && busiest > 1 ? 'amber' : 'blue';
}

export interface TeamSummary {
  total: number;
  available: number;
  busy: number;
  activeJobs: number;
}

/** Head-count summary for active technicians. */
export function summariseTeam(rows: Pick<MechanicRow, 'isActive' | 'isAvailable' | 'activeJobs'>[]): TeamSummary {
  const active = rows.filter((m) => m.isActive);
  return {
    total: active.length,
    available: active.filter((m) => m.isAvailable).length,
    busy: active.filter((m) => (m.activeJobs ?? 0) > 0).length,
    activeJobs: active.reduce((s, m) => s + (m.activeJobs ?? 0), 0),
  };
}
