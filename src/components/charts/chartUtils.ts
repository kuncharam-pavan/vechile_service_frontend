/* Pure geometry and formatting helpers for the SVG charts (unit-tested). */

export interface ChartDatum {
  label: string;
  value: number;
}

/**
 * Categorical palette anchored on the brand accent. Validated with the dataviz
 * checks (light surface, adjacent pairs plus the ring wrap-around): every pair
 * clears CVD ΔE 8 and normal-vision ΔE 15, every slot clears 3:1 on white.
 * Assigned by position, never by rank, so an entity keeps its colour.
 */
export const CHART_COLORS = ['#f2602b', '#2563eb', '#16a34a', '#7c3aed', '#d97706', '#0891b2'] as const;
/** Neutral for folded "Other" buckets and inactive marks (slate-400). */
export const CHART_OTHER = '#94a3b8';
/** Single-series accent (brand-500) and its hover step (brand-600). */
export const CHART_ACCENT = '#f2602b';
export const CHART_ACCENT_STRONG = '#dc4716';
/** Chart chrome: slate neutrals. */
export const CHART_INK = { axis: '#64748b', grid: '#e2e8f0', baseline: '#cbd5e1', surface: '#ffffff' } as const;

const compact = new Intl.NumberFormat('en-IN', { notation: 'compact', maximumFractionDigits: 1 });
const full = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 2 });

/** 1,234 below ten thousand, 12K / 1.2L / 3.4Cr above. */
export function compactNumber(n: number): string {
  if (!Number.isFinite(n)) return '—';
  return Math.abs(n) < 10_000 ? full.format(n) : compact.format(n);
}

export function fullNumber(n: number): string {
  return Number.isFinite(n) ? full.format(n) : '—';
}

/** True when there is nothing to draw: no rows, or every value is 0 / not a number. */
export function isEmptySeries(data: { value: number }[]): boolean {
  return data.length === 0 || data.every((d) => !Number.isFinite(d.value) || d.value === 0);
}

function niceStep(raw: number): number {
  const power = 10 ** Math.floor(Math.log10(raw));
  const f = raw / power;
  const nice = f <= 1 ? 1 : f <= 2 ? 2 : f <= 2.5 ? 2.5 : f <= 5 ? 5 : 10;
  return nice * power;
}

/**
 * Round axis ticks covering [min, max] and always including 0 (bars and areas
 * grow from a zero baseline). `integer` keeps steps whole (counts).
 */
export function niceTicks(min: number, max: number, count = 4, integer = false): number[] {
  let lo = Math.min(0, Number.isFinite(min) ? min : 0);
  let hi = Math.max(0, Number.isFinite(max) ? max : 0);
  if (lo === hi) hi = lo + (integer ? Math.max(1, count) : 1);
  let step = niceStep((hi - lo) / Math.max(1, count));
  if (integer) step = Math.max(1, Math.round(step));
  lo = Math.floor(lo / step) * step;
  hi = Math.ceil(hi / step) * step;
  const ticks: number[] = [];
  for (let v = lo; v <= hi + step / 2; v += step) ticks.push(Number(v.toFixed(10)));
  return ticks;
}

/**
 * Up to `max` indices from 0..count-1, always including the first and last.
 * A whole-number step keeps every pair of labels at least `step` points apart;
 * rounding a fractional step could put two labels on neighbouring points, where
 * they overlap ("20 Dec21 Dec").
 */
export function pickTickIndices(count: number, max: number): number[] {
  if (count <= 0) return [];
  const k = Math.max(1, Math.min(count, Math.floor(max)));
  if (k >= count) return Array.from({ length: count }, (_, i) => i);
  if (k === 1) return [count - 1];
  const step = Math.ceil((count - 1) / (k - 1));
  const out: number[] = [];
  for (let i = 0; i < count; i += step) out.push(i);
  const last = count - 1;
  if (out[out.length - 1] !== last) {
    // The last point always gets a label; it replaces the final regular one when they would crowd.
    if (last - out[out.length - 1] < step) out[out.length - 1] = last;
    else out.push(last);
  }
  return out;
}

/** Rough rendered width of a label in px (Inter at `fontSize`). */
export function textWidth(text: string, fontSize = 11): number {
  return text.length * fontSize * 0.6;
}

/** Index of the data point nearest to `x` for points spread evenly over [left, left + width]. */
export function nearestIndex(x: number, left: number, width: number, count: number): number {
  if (count <= 1) return 0;
  const i = Math.round(((x - left) / width) * (count - 1));
  return Math.max(0, Math.min(count - 1, i));
}

/** Annular sector from angle a0 to a1 (radians, 0 = 12 o'clock, clockwise). */
export function arcPath(cx: number, cy: number, rOuter: number, rInner: number, a0: number, a1: number): string {
  const pt = (r: number, a: number) => `${(cx + r * Math.sin(a)).toFixed(2)} ${(cy - r * Math.cos(a)).toFixed(2)}`;
  const large = a1 - a0 > Math.PI ? 1 : 0;
  return [
    `M ${pt(rOuter, a0)}`,
    `A ${rOuter} ${rOuter} 0 ${large} 1 ${pt(rOuter, a1)}`,
    `L ${pt(rInner, a1)}`,
    `A ${rInner} ${rInner} 0 ${large} 0 ${pt(rInner, a0)}`,
    'Z',
  ].join(' ');
}

/** Column path with 4px rounded data end and a square baseline end. */
export function barPath(x: number, width: number, yValue: number, yZero: number, radius = 4): string {
  const h = Math.abs(yZero - yValue);
  if (h < 0.5) return '';
  const r = Math.min(radius, width / 2, h);
  if (yValue <= yZero) {
    // positive: rounded top
    return `M ${x} ${yZero} V ${yValue + r} Q ${x} ${yValue} ${x + r} ${yValue} H ${x + width - r} Q ${x + width} ${yValue} ${x + width} ${yValue + r} V ${yZero} Z`;
  }
  // negative: rounded bottom
  return `M ${x} ${yZero} V ${yValue - r} Q ${x} ${yValue} ${x + r} ${yValue} H ${x + width - r} Q ${x + width} ${yValue} ${x + width} ${yValue - r} V ${yZero} Z`;
}

/** One-sentence description for screen readers: range, total, extremes. */
export function describeSeries(name: string, data: ChartDatum[], format: (n: number) => string): string {
  if (isEmptySeries(data)) return `${name}: no data.`;
  let hi = data[0];
  let lo = data[0];
  let total = 0;
  for (const d of data) {
    if (d.value > hi.value) hi = d;
    if (d.value < lo.value) lo = d;
    total += d.value;
  }
  return `${name}: ${data.length} points from ${data[0].label} to ${data[data.length - 1].label}. Highest ${format(hi.value)} (${hi.label}), lowest ${format(lo.value)} (${lo.label}), total ${format(total)}.`;
}

/** Share of `value` in `total` as a whole-number percentage string. */
export function percent(value: number, total: number): string {
  if (!total) return '0%';
  const p = (value / total) * 100;
  return `${p > 0 && p < 1 ? '<1' : Math.round(p)}%`;
}
