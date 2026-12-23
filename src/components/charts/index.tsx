import { useEffect, useId, useRef, useState, type KeyboardEvent, type PointerEvent, type ReactNode } from 'react';
import { BarChart3 } from 'lucide-react';
import { cx } from '../ui/tones';
import {
  CHART_ACCENT,
  CHART_ACCENT_STRONG,
  CHART_COLORS,
  CHART_INK,
  CHART_OTHER,
  arcPath,
  barPath,
  compactNumber,
  describeSeries,
  fullNumber,
  isEmptySeries,
  nearestIndex,
  niceTicks,
  percent,
  pickTickIndices,
  textWidth,
  type ChartDatum,
} from './chartUtils';

export * from './chartUtils';

/* Pure SVG/HTML charts: responsive (measured width, crisp 11px labels at any
   size), hover + keyboard readouts, a visually hidden data table for screen
   readers, and an empty state when there is nothing to plot. */

export interface SeriesChartProps {
  data: ChartDatum[];
  height?: number;
  /** Formats values in the tooltip and data table (default: plain number). */
  format?: (n: number) => string;
  /** Formats y-axis ticks (default: compact number, e.g. 12K). */
  axisFormat?: (n: number) => string;
  /** Accessible name, e.g. "Revenue, last 14 days". */
  label?: string;
  color?: string;
  emptyText?: string;
  className?: string;
}

const FALLBACK_WIDTH = 640;

function useWidth<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const [width, setWidth] = useState(0);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const measure = () => setWidth(Math.round(el.getBoundingClientRect().width));
    measure();
    if (typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return { ref, width: width || FALLBACK_WIDTH };
}

export function ChartEmpty({ height = 200, text = 'No data for this period' }: { height?: number; text?: ReactNode }) {
  return (
    <div
      className="flex flex-col items-center justify-center gap-2 rounded-xl bg-slate-50/70 text-center text-sm text-slate-500"
      style={{ minHeight: height }}
    >
      <BarChart3 size={22} className="text-slate-300" aria-hidden />
      <span>{text}</span>
    </div>
  );
}

function DataTable({ caption, rows, valueHeader = 'Value' }: { caption: string; rows: { label: string; value: string }[]; valueHeader?: string }) {
  return (
    <table className="sr-only">
      <caption>{caption}</caption>
      <thead>
        <tr>
          <th scope="col">Label</th>
          <th scope="col">{valueHeader}</th>
        </tr>
      </thead>
      <tbody>
        {rows.map((r, i) => (
          <tr key={`${r.label}-${i}`}>
            <th scope="row">{r.label}</th>
            <td>{r.value}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function Tooltip({ x, y, width, value, label }: { x: number; y: number; width: number; value: string; label: string }) {
  const half = Math.max(textWidth(value, 12), textWidth(label, 11)) / 2 + 12;
  const left = Math.min(Math.max(x, half), width - half);
  return (
    <div
      className="pointer-events-none absolute z-10 -translate-x-1/2 -translate-y-full whitespace-nowrap rounded-lg bg-slate-900 px-2.5 py-1.5 text-center shadow-lg shadow-slate-900/20"
      style={{ left, top: Math.max(y - 10, 0) }}
      role="presentation"
    >
      <p className="text-xs font-semibold tabular-nums text-white">{value}</p>
      <p className="text-[11px] text-slate-300">{label}</p>
    </div>
  );
}

interface Frame {
  left: number;
  right: number;
  top: number;
  bottom: number;
  plotW: number;
  plotH: number;
  ticks: number[];
  y(v: number): number;
  xLabels: number[];
}

function frame(data: ChartDatum[], width: number, height: number, axisFormat: (n: number) => string, band: boolean): Frame {
  const values = data.map((d) => (Number.isFinite(d.value) ? d.value : 0));
  const integer = values.every((v) => Number.isInteger(v));
  const ticks = niceTicks(Math.min(...values), Math.max(...values), height < 180 ? 3 : 4, integer);
  const yLabelW = Math.max(...ticks.map((t) => textWidth(axisFormat(t))));
  const left = Math.ceil(yLabelW) + 12;
  const right = 12;
  const top = 12;
  const bottom = 26;
  const plotW = Math.max(width - left - right, 10);
  const plotH = Math.max(height - top - bottom, 10);
  const t0 = ticks[0];
  const tN = ticks[ticks.length - 1];
  const y = (v: number) => top + (1 - (v - t0) / (tN - t0 || 1)) * plotH;
  const widest = Math.max(...data.map((d) => textWidth(d.label)), 20);
  const slots = band ? plotW / Math.max(data.length, 1) : plotW / Math.max(data.length - 1, 1);
  const fit = Math.max(1, Math.floor(plotW / (widest + 14)));
  const xLabels = slots >= widest + 14 ? data.map((_, i) => i) : pickTickIndices(data.length, fit);
  return { left, right, top, bottom, plotW, plotH, ticks, y, xLabels };
}

function Axes({ f, width, axisFormat }: { f: Frame; width: number; axisFormat: (n: number) => string }) {
  return (
    <g aria-hidden>
      {f.ticks.map((t) => (
        <g key={t}>
          <line
            x1={f.left}
            x2={width - f.right}
            y1={f.y(t)}
            y2={f.y(t)}
            stroke={t === 0 ? CHART_INK.baseline : CHART_INK.grid}
            strokeWidth={1}
            shapeRendering="crispEdges"
          />
          <text x={f.left - 8} y={f.y(t)} dy="0.32em" textAnchor="end" fontSize={11} fill={CHART_INK.axis} className="tabular-nums">
            {axisFormat(t)}
          </text>
        </g>
      ))}
    </g>
  );
}

function useActiveIndex(count: number) {
  const [active, setActive] = useState<number | null>(null);
  const onKeyDown = (e: KeyboardEvent) => {
    if (count === 0) return;
    const keys: Record<string, (i: number) => number> = {
      ArrowRight: (i) => Math.min(i + 1, count - 1),
      ArrowLeft: (i) => Math.max(i - 1, 0),
      Home: () => 0,
      End: () => count - 1,
    };
    if (e.key === 'Escape') {
      setActive(null);
      return;
    }
    const move = keys[e.key];
    if (!move) return;
    e.preventDefault();
    setActive((i) => move(i ?? count - 1));
  };
  return { active, setActive, onKeyDown };
}

/** Single-series trend: 2px line over a 10% wash, crosshair + tooltip on hover/arrow keys. */
export function AreaChart({
  data,
  height = 240,
  format = fullNumber,
  axisFormat = compactNumber,
  label = 'Trend',
  color = CHART_ACCENT,
  emptyText,
  className,
}: SeriesChartProps) {
  const { ref, width } = useWidth<HTMLDivElement>();
  const gradientId = `area-${useId().replace(/:/g, '')}`;
  const { active, setActive, onKeyDown } = useActiveIndex(data.length);

  if (isEmptySeries(data)) {
    return (
      <div ref={ref} className={className}>
        <ChartEmpty height={height} text={emptyText} />
      </div>
    );
  }

  const f = frame(data, width, height, axisFormat, false);
  const x = (i: number) => f.left + (data.length === 1 ? f.plotW / 2 : (i * f.plotW) / (data.length - 1));
  const pts = data.map((d, i) => [x(i), f.y(Number.isFinite(d.value) ? d.value : 0)] as const);
  const line = pts.map(([px, py], i) => `${i === 0 ? 'M' : 'L'} ${px.toFixed(2)} ${py.toFixed(2)}`).join(' ');
  const zero = f.y(0);
  const area = `${line} L ${pts[pts.length - 1][0].toFixed(2)} ${zero} L ${pts[0][0].toFixed(2)} ${zero} Z`;
  const last = pts[pts.length - 1];

  const onMove = (e: PointerEvent<SVGSVGElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    setActive(nearestIndex(e.clientX - rect.left, f.left, f.plotW, data.length));
  };

  return (
    <div ref={ref} className={cx('relative', className)}>
      <svg
        width={width}
        height={height}
        role="img"
        aria-label={describeSeries(label, data, format)}
        tabIndex={0}
        onPointerMove={onMove}
        onPointerLeave={() => setActive(null)}
        onKeyDown={onKeyDown}
        onFocus={() => setActive((i) => i ?? data.length - 1)}
        onBlur={() => setActive(null)}
        className="block touch-pan-y overflow-visible rounded-lg focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/40"
      >
        <defs>
          <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor={color} stopOpacity={0.16} />
            <stop offset="1" stopColor={color} stopOpacity={0.02} />
          </linearGradient>
        </defs>
        <Axes f={f} width={width} axisFormat={axisFormat} />
        <path d={area} fill={`url(#${gradientId})`} />
        <path d={line} fill="none" stroke={color} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
        {f.xLabels.map((i) => (
          <text
            key={i}
            x={x(i)}
            y={height - 8}
            fontSize={11}
            fill={CHART_INK.axis}
            textAnchor={data.length > 1 && i === 0 ? 'start' : data.length > 1 && i === data.length - 1 ? 'end' : 'middle'}
            aria-hidden
          >
            {data[i].label}
          </text>
        ))}
        {active === null && <circle cx={last[0]} cy={last[1]} r={4} fill={color} stroke={CHART_INK.surface} strokeWidth={2} />}
        {active !== null && (
          <g aria-hidden>
            <line x1={pts[active][0]} x2={pts[active][0]} y1={f.top} y2={f.top + f.plotH} stroke={CHART_INK.baseline} strokeWidth={1} />
            <circle cx={pts[active][0]} cy={pts[active][1]} r={5} fill={color} stroke={CHART_INK.surface} strokeWidth={2} />
          </g>
        )}
      </svg>
      {active !== null && (
        <Tooltip x={pts[active][0]} y={pts[active][1]} width={width} value={format(data[active].value)} label={data[active].label} />
      )}
      <DataTable caption={label} rows={data.map((d) => ({ label: d.label, value: format(d.value) }))} />
    </div>
  );
}

/** Single-series columns (≤24px, rounded data end, square baseline) with per-bar hover tooltips. */
export function BarChart({
  data,
  height = 240,
  format = fullNumber,
  axisFormat = compactNumber,
  label = 'Bar chart',
  color = CHART_ACCENT,
  emptyText,
  className,
}: SeriesChartProps) {
  const { ref, width } = useWidth<HTMLDivElement>();
  const { active, setActive, onKeyDown } = useActiveIndex(data.length);

  if (isEmptySeries(data)) {
    return (
      <div ref={ref} className={className}>
        <ChartEmpty height={height} text={emptyText} />
      </div>
    );
  }

  const f = frame(data, width, height, axisFormat, true);
  const band = f.plotW / data.length;
  const barW = Math.max(2, Math.min(24, band - Math.max(2, band * 0.35)));
  const cxOf = (i: number) => f.left + band * i + band / 2;
  const zero = f.y(0);

  return (
    <div ref={ref} className={cx('relative', className)}>
      <svg
        width={width}
        height={height}
        role="img"
        aria-label={describeSeries(label, data, format)}
        tabIndex={0}
        onKeyDown={onKeyDown}
        onPointerLeave={() => setActive(null)}
        onFocus={() => setActive((i) => i ?? data.length - 1)}
        onBlur={() => setActive(null)}
        className="block touch-pan-y overflow-visible rounded-lg focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/40"
      >
        <Axes f={f} width={width} axisFormat={axisFormat} />
        {data.map((d, i) => {
          const v = Number.isFinite(d.value) ? d.value : 0;
          const path = barPath(cxOf(i) - barW / 2, barW, f.y(v), zero);
          return (
            <g key={`${d.label}-${i}`} onPointerEnter={() => setActive(i)}>
              {/* Hit target: the whole band, not only the painted bar. */}
              <rect x={f.left + band * i} y={f.top} width={band} height={f.plotH} fill="transparent" />
              {path && (
                <path
                  d={path}
                  fill={active === i ? CHART_ACCENT_STRONG : color}
                  opacity={active === null || active === i ? 1 : 0.55}
                  className="transition-opacity duration-150"
                />
              )}
            </g>
          );
        })}
        {f.xLabels.map((i) => (
          <text key={i} x={cxOf(i)} y={height - 8} fontSize={11} fill={CHART_INK.axis} textAnchor="middle" aria-hidden>
            {data[i].label}
          </text>
        ))}
      </svg>
      {active !== null && (
        <Tooltip
          x={cxOf(active)}
          y={Math.min(f.y(Math.max(data[active].value, 0)), zero)}
          width={width}
          value={format(data[active].value)}
          label={data[active].label}
        />
      )}
      <DataTable caption={label} rows={data.map((d) => ({ label: d.label, value: format(d.value) }))} />
    </div>
  );
}

export interface DonutDatum extends ChartDatum {
  /** Optional fixed colour; defaults to the palette slot of the datum's position. */
  color?: string;
}

export interface DonutChartProps {
  data: DonutDatum[];
  centerLabel?: string;
  centerValue?: ReactNode;
  format?: (n: number) => string;
  /** Ring diameter in px (default 184). */
  size?: number;
  label?: string;
  emptyText?: string;
  className?: string;
}

/** Part-to-whole ring with a legend (name, value, share). Slots follow position, so colours stay put. */
export function DonutChart({
  data,
  centerLabel = 'Total',
  centerValue,
  format = fullNumber,
  size = 184,
  label = 'Breakdown',
  emptyText,
  className,
}: DonutChartProps) {
  const [active, setActive] = useState<number | null>(null);
  const colors = data.map((d, i) => d.color ?? (i < CHART_COLORS.length ? CHART_COLORS[i] : CHART_OTHER));
  const total = data.reduce((s, d) => s + (Number.isFinite(d.value) && d.value > 0 ? d.value : 0), 0);

  if (total === 0) {
    return (
      <div className={className}>
        <ChartEmpty height={size} text={emptyText} />
      </div>
    );
  }

  const r = size / 2;
  const thickness = Math.max(14, size * 0.13);
  const rInner = r - thickness;
  const nonZero = data.filter((d) => d.value > 0).length;
  const pad = nonZero > 1 ? 2 / (r - thickness / 2) : 0; // 2px surface gap at mid-radius
  let angle = 0;
  const arcs = data.map((d, i) => {
    const v = d.value > 0 ? d.value : 0;
    const sweep = (v / total) * Math.PI * 2;
    const a0 = angle;
    angle += sweep;
    if (v === 0) return null;
    if (nonZero === 1) return { i, full: true, d: '' };
    return { i, full: false, d: arcPath(r, r, r, rInner, a0 + pad / 2, a0 + sweep - pad / 2) };
  });

  const shown = active !== null ? data[active] : null;
  const summary = `${label}: ${data.map((d) => `${d.label} ${format(d.value)} (${percent(d.value, total)})`).join(', ')}.`;

  return (
    // Side by side only when the card itself is wide enough; narrow cards stack so legend labels stay readable.
    <div className={cx('@container', className)}>
      <div className="flex flex-col items-center gap-5 @md:flex-row @md:items-center">
        <div className="relative shrink-0" style={{ width: size, height: size }}>
          <svg width={size} height={size} role="img" aria-label={summary} onPointerLeave={() => setActive(null)}>
            {arcs.map((a) =>
              a === null ? null : a.full ? (
                <circle
                  key={a.i}
                  cx={r}
                  cy={r}
                  r={r - thickness / 2}
                  fill="none"
                  stroke={colors[a.i]}
                  strokeWidth={thickness}
                  onPointerEnter={() => setActive(a.i)}
                />
              ) : (
                <path
                  key={a.i}
                  d={a.d}
                  fill={colors[a.i]}
                  opacity={active === null || active === a.i ? 1 : 0.35}
                  onPointerEnter={() => setActive(a.i)}
                  className="transition-opacity duration-150"
                />
              ),
            )}
          </svg>
          <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center px-6 text-center" aria-hidden>
            <span className="text-2xl font-semibold tracking-tight text-slate-900">
              {shown ? format(shown.value) : (centerValue ?? format(total))}
            </span>
            <span className="mt-0.5 line-clamp-2 text-xs text-slate-500">
              {shown ? `${shown.label} · ${percent(shown.value, total)}` : centerLabel}
            </span>
          </div>
        </div>
        <ul className="w-full min-w-0 flex-1 space-y-1" aria-label={`${label} legend`}>
          {data.map((d, i) => (
            <li
              key={`${d.label}-${i}`}
              tabIndex={0}
              onPointerEnter={() => setActive(i)}
              onPointerLeave={() => setActive(null)}
              onFocus={() => setActive(i)}
              onBlur={() => setActive(null)}
              className={cx(
                'flex items-center gap-2.5 rounded-lg px-2 py-1.5 text-sm transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/40',
                active === i ? 'bg-slate-100' : 'hover:bg-slate-50',
                d.value <= 0 && 'text-slate-400',
              )}
            >
              <span className="h-2.5 w-2.5 shrink-0 rounded-[3px]" style={{ background: colors[i] }} aria-hidden />
              <span className={cx('min-w-0 flex-1 truncate', d.value > 0 ? 'text-slate-700' : 'text-slate-400')}>{d.label}</span>
              <span className={cx('font-medium tabular-nums', d.value > 0 ? 'text-slate-900' : 'text-slate-400')}>{format(d.value)}</span>
              <span className="w-10 text-right text-xs tabular-nums text-slate-500">{percent(d.value, total)}</span>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}

export interface HBarDatum {
  label: string;
  value: number;
  sub?: ReactNode;
}

export interface HBarListProps {
  data: HBarDatum[];
  format?: (n: number) => string;
  /** Scale maximum (default: the largest value). */
  max?: number;
  color?: string;
  emptyText?: string;
  className?: string;
}

/** Ranked horizontal bars as an HTML list: label + optional sub-line, value, thin bar. */
export function HBarList({ data, format = fullNumber, max, color = CHART_ACCENT, emptyText, className }: HBarListProps) {
  if (isEmptySeries(data)) {
    return (
      <div className={className}>
        <ChartEmpty height={140} text={emptyText} />
      </div>
    );
  }
  const scale = max ?? Math.max(...data.map((d) => (Number.isFinite(d.value) ? d.value : 0)), 0);
  return (
    <ul className={cx('space-y-3.5', className)}>
      {data.map((d, i) => {
        const pct = scale > 0 ? Math.max(0, Math.min(100, (d.value / scale) * 100)) : 0;
        return (
          <li key={`${d.label}-${i}`} className="min-w-0">
            <div className="flex items-baseline justify-between gap-3">
              <div className="min-w-0">
                <p className="truncate text-sm font-medium text-slate-800">{d.label}</p>
                {d.sub && <p className="truncate text-xs text-slate-500">{d.sub}</p>}
              </div>
              <span className="shrink-0 text-sm font-semibold tabular-nums text-slate-900">{format(d.value)}</span>
            </div>
            <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-slate-100" aria-hidden>
              <div
                className="h-full rounded-full transition-[width] duration-500"
                style={{ width: `${pct > 0 ? Math.max(pct, 2) : 0}%`, background: color }}
              />
            </div>
          </li>
        );
      })}
    </ul>
  );
}
