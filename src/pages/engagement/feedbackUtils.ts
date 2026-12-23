import type { FeedbackSummary } from './types';

/** Limit from backend/src/feedback/DTO/feedback.dto.ts */
export const RESPONSE_MAX = 1000;

export interface DistributionRow {
  rating: number;
  count: number;
  /** Share of all reviews, 0–100 (whole numbers). */
  percent: number;
}

/** Rows for the 5★ → 1★ distribution bars of GET /feedback/summary. */
export function distributionRows(summary: Pick<FeedbackSummary, 'distribution'>): DistributionRow[] {
  const counts = [5, 4, 3, 2, 1].map((rating) => ({ rating, count: Number(summary.distribution[String(rating)] ?? 0) }));
  const total = counts.reduce((s, r) => s + r.count, 0);
  return counts.map((r) => ({ ...r, percent: total ? Math.round((r.count / total) * 100) : 0 }));
}

/** Rating filter values: an exact rating ("4") or a minimum ("4+"). */
export const RATING_FILTERS: { value: string; label: string }[] = [
  { value: '5', label: '5 stars' },
  { value: '4', label: '4 stars' },
  { value: '3', label: '3 stars' },
  { value: '2', label: '2 stars' },
  { value: '1', label: '1 star' },
  { value: '4+', label: '4 stars & up' },
  { value: '3+', label: '3 stars & up' },
];

/** Maps a filter value to the `rating` / `minRating` query of GET /feedback. */
export function ratingQuery(filter: string): { rating?: number; minRating?: number } {
  const m = /^([1-5])(\+)?$/.exec(filter);
  if (!m) return {};
  const value = Number(m[1]);
  return m[2] ? { minRating: value } : { rating: value };
}

export function validateResponse(text: string): string | undefined {
  const value = text.trim();
  if (!value) return 'Write a response';
  if (value.length > RESPONSE_MAX) return `Keep the response under ${RESPONSE_MAX} characters`;
  return undefined;
}
