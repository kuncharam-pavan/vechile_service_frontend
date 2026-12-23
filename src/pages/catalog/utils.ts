/** Query-string options for an isActive filter (the API parses 'true' / 'false'). */
export const ACTIVE_OPTIONS = [
  { value: 'true', label: 'Active' },
  { value: 'false', label: 'Inactive' },
];

export const RATE_TYPE_OPTIONS = [
  { value: 'FLAT', label: 'Flat charge' },
  { value: 'HOURLY', label: 'Per hour' },
];

/** 90 → "1h 30m", 45 → "45m", 120 → "2h". */
export function formatMinutes(minutes: number | null | undefined): string {
  if (minutes === null || minutes === undefined || !Number.isFinite(minutes) || minutes <= 0) return '—';
  const h = Math.floor(minutes / 60);
  const m = Math.round(minutes % 60);
  if (h === 0) return `${m}m`;
  return m === 0 ? `${h}h` : `${h}h ${m}m`;
}

/** 10000 → "10,000 km"; empty → "—". */
export function formatKm(km: number | null | undefined): string {
  if (km === null || km === undefined || !Number.isFinite(km) || km <= 0) return '—';
  return `${new Intl.NumberFormat('en-IN').format(km)} km`;
}

/** Codes are stored upper-case without surrounding spaces. */
export function normaliseCode(value: unknown): string | undefined {
  if (typeof value !== 'string') return undefined;
  const v = value.trim().toUpperCase().replace(/\s+/g, '-');
  return v === '' ? undefined : v;
}
