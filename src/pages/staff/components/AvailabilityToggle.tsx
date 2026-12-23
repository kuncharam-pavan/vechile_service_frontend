import { Badge, cx } from '../../../components/ui';
import { useAuth } from '../../../auth/AuthContext';
import { api } from '../../../lib/api';
import { useMutation } from '../../../lib/hooks';
import type { MechanicRow } from '../types';

interface Props {
  mechanic: Pick<MechanicRow, 'id' | 'name' | 'isAvailable' | 'isActive'>;
  onChanged: (updated: MechanicRow) => void;
  /** Show the "Available" / "Unavailable" text next to the switch. */
  showLabel?: boolean;
}

/** Switch that marks a technician available or unavailable for new jobs. */
export function AvailabilityToggle({ mechanic, onChanged, showLabel = true }: Props) {
  const { can } = useAuth();
  const toggle = useMutation(() => api.patch<MechanicRow>(`/mechanics/${mechanic.id}`, { isAvailable: !mechanic.isAvailable }), {
    success: (m) => `${m.name} is now ${m.isAvailable ? 'available' : 'unavailable'} for jobs`,
    onSuccess: onChanged,
  });

  if (!can('staff.write')) {
    return (
      <Badge tone={mechanic.isAvailable ? 'green' : 'gray'} dot>
        {mechanic.isAvailable ? 'Available' : mechanic.isActive ? 'Unavailable' : 'Inactive'}
      </Badge>
    );
  }

  const disabled = !mechanic.isActive || toggle.loading;
  const label = mechanic.isAvailable ? 'Available' : 'Unavailable';
  return (
    <span
      className="inline-flex items-center gap-2"
      onClick={(e) => e.stopPropagation()}
      title={!mechanic.isActive ? 'Inactive technicians cannot take jobs. Reactivate them first.' : undefined}
    >
      <button
        type="button"
        role="switch"
        aria-checked={mechanic.isAvailable}
        aria-label={`${mechanic.name} available for jobs`}
        disabled={disabled}
        onClick={() => void toggle.run()}
        className={cx(
          'relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/40 disabled:cursor-not-allowed disabled:opacity-50',
          mechanic.isAvailable ? 'bg-emerald-500' : 'bg-slate-300',
        )}
      >
        <span
          className={cx(
            'inline-block h-5 w-5 rounded-full bg-white shadow transition-transform',
            mechanic.isAvailable ? 'translate-x-[22px]' : 'translate-x-0.5',
            toggle.loading && 'animate-pulse',
          )}
        />
      </button>
      {showLabel && (
        <span className={cx('text-xs font-medium', mechanic.isAvailable ? 'text-emerald-700' : 'text-slate-500')}>
          {mechanic.isActive ? label : 'Inactive'}
        </span>
      )}
    </span>
  );
}

export default AvailabilityToggle;
