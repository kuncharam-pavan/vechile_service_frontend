import { useEffect, useState } from 'react';
import { Input, Select } from '../../../components/ui';
import { presetForRange, RANGE_PRESETS, rangeForPreset, type RangePreset } from '../utils';

interface Props {
  from: string;
  to: string;
  onChange: (from: string, to: string) => void;
  /** What the dates filter on, for screen readers ("Payment date"). */
  label: string;
}

/** Period picker: quick presets plus an inclusive custom from/to range. */
export function DateRangeFilter({ from, to, onChange, label }: Props) {
  const [preset, setPreset] = useState<RangePreset>(() => presetForRange(from, to));

  // Follow external changes (e.g. "Clear filters" or a deep link).
  useEffect(() => {
    // While a custom range is being edited keep the date inputs open.
    setPreset((current) => (current === 'custom' && (from || to) ? current : presetForRange(from, to)));
  }, [from, to]);

  return (
    <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
      <Select
        aria-label={`${label}: period`}
        className="sm:w-44"
        options={RANGE_PRESETS}
        value={preset}
        onChange={(e) => {
          const next = e.target.value as RangePreset;
          setPreset(next);
          if (next !== 'custom') {
            const r = rangeForPreset(next);
            onChange(r.from, r.to);
          }
        }}
      />
      {preset === 'custom' && (
        <div className="flex items-center gap-2">
          <Input
            type="date"
            aria-label={`${label}: from`}
            value={from}
            max={to || undefined}
            onChange={(e) => onChange(e.target.value, to)}
            className="sm:w-40"
          />
          <span className="text-sm text-slate-400" aria-hidden>
            to
          </span>
          <Input
            type="date"
            aria-label={`${label}: to`}
            value={to}
            min={from || undefined}
            onChange={(e) => onChange(from, e.target.value)}
            className="sm:w-40"
          />
        </div>
      )}
    </div>
  );
}
