/** Registration number rendered like an Indian number plate. */
export function PlateBadge({ value, size = 'sm' }: { value: string; size?: 'sm' | 'lg' }) {
  const sizing = size === 'lg' ? 'px-3 py-1.5 text-base tracking-[0.18em]' : 'px-2 py-0.5 text-xs tracking-[0.12em]';
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white font-mono font-semibold text-slate-900 shadow-[inset_0_-1px_0_rgba(15,23,42,0.08)] ${sizing}`}
    >
      <span className="h-3 w-1 rounded-sm bg-gradient-to-b from-orange-500 via-white to-green-600" aria-hidden />
      {value}
    </span>
  );
}

export default PlateBadge;
