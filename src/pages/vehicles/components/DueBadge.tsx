import { Badge } from '../../../components/ui';
import { date } from '../../../lib/format';
import { DUE_TONE, dueLabel, dueStatus } from '../utils';

interface Props {
  value: string | null | undefined;
  /** Word used once the date has passed, e.g. "Expired" for insurance. */
  pastWord?: string;
  soonDays?: number;
  /** Text when no date is recorded. */
  emptyLabel?: string;
  /** Hide the badge completely when there is no date. */
  hideEmpty?: boolean;
}

/** Colour-coded countdown for insurance expiry, next service and similar dates. */
export function DueBadge({ value, pastWord, soonDays, emptyLabel, hideEmpty }: Props) {
  const info = dueStatus(value, new Date(), soonDays);
  if (info.state === 'none') {
    if (hideEmpty) return null;
    return <Badge tone="gray">{emptyLabel ?? 'Not set'}</Badge>;
  }
  return (
    <span title={date(value)} className="inline-flex">
      <Badge tone={DUE_TONE[info.state]} dot>
        {dueLabel(info, pastWord)}
      </Badge>
    </span>
  );
}

export default DueBadge;
