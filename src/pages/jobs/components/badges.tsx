import { Badge } from '../../../components/ui';
import { titleCase } from '../../../lib/format';
import { priorityTone } from '../utils';

export function PriorityBadge({ priority }: { priority: string }) {
  return <Badge tone={priorityTone(priority)}>{titleCase(priority)}</Badge>;
}

export function ConditionBadge({ condition }: { condition: string }) {
  const tone =
    condition === 'GOOD' ? 'green' : condition === 'ATTENTION' ? 'amber' : condition === 'CRITICAL' ? 'red' : 'gray';
  const label = condition === 'NOT_APPLICABLE' ? 'N/A' : titleCase(condition);
  return <Badge tone={tone}>{label}</Badge>;
}
