import { useEffect, useState } from 'react';
import { UserCheck } from 'lucide-react';
import { api } from '../../../lib/api';
import { useList, useMutation } from '../../../lib/hooks';
import { Badge, Button, EmptyState, LoadingBlock, Modal } from '../../../components/ui';
import type { JobCard, MechanicRef } from '../types';

interface Props {
  job: Pick<JobCard, 'id' | 'orderNumber' | 'mechanicId'> | null;
  onClose: () => void;
  onDone: () => void;
}

/** Pick an active, available technician for a job card (PATCH /service-orders/:id/assign). */
export function AssignTechnicianModal({ job, onClose, onDone }: Props) {
  const [selected, setSelected] = useState('');
  useEffect(() => setSelected(job?.mechanicId ?? ''), [job]);

  const { rows, loading } = useList<MechanicRef>(job ? '/mechanics' : null, { isActive: true, limit: 100 });

  const assign = useMutation(
    (id: string, mechanicId: string) => api.patch<JobCard>(`/service-orders/${id}/assign`, { mechanicId }),
    {
      success: 'Technician assigned',
      onSuccess: () => {
        onClose();
        onDone();
      },
    },
  );

  return (
    <Modal
      open={Boolean(job)}
      onClose={onClose}
      title={job?.mechanicId ? 'Reassign technician' : 'Assign technician'}
      description={job ? `Job card ${job.orderNumber}` : undefined}
      footer={
        <>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button
            icon={UserCheck}
            loading={assign.loading}
            disabled={!selected || selected === job?.mechanicId}
            onClick={() => job && assign.run(job.id, selected)}
          >
            Assign
          </Button>
        </>
      }
    >
      {loading && rows.length === 0 ? (
        <LoadingBlock label="Loading technicians…" />
      ) : rows.length === 0 ? (
        <EmptyState title="No active technicians" description="Add technicians under Mechanics first." illustration="tools" />
      ) : (
        <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2" role="radiogroup" aria-label="Technicians">
          {rows.map((m) => {
            const unavailable = m.isAvailable === false;
            const active = selected === m.id;
            return (
              <li key={m.id}>
                <button
                  type="button"
                  role="radio"
                  aria-checked={active}
                  disabled={unavailable}
                  onClick={() => setSelected(m.id)}
                  className={`flex w-full items-start gap-3 rounded-xl border p-3 text-left transition ${
                    active
                      ? 'border-brand-500 bg-brand-50/60 ring-4 ring-brand-500/10'
                      : 'border-slate-200 hover:border-slate-300 hover:bg-slate-50'
                  } ${unavailable ? 'cursor-not-allowed opacity-50' : ''}`}
                >
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-slate-900 text-xs font-semibold text-white">
                    {m.name
                      .split(' ')
                      .map((p) => p[0])
                      .slice(0, 2)
                      .join('')}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium text-slate-900">{m.name}</span>
                    <span className="block truncate text-xs text-slate-500">
                      {m.specialization ?? 'General technician'}
                      {m.skillLevel ? ` · ${m.skillLevel}` : ''}
                    </span>
                    <span className="mt-1.5 flex flex-wrap gap-1.5">
                      <Badge tone={unavailable ? 'gray' : 'green'} dot>
                        {unavailable ? 'Unavailable' : 'Available'}
                      </Badge>
                      <Badge tone={(m.activeJobs ?? 0) >= 3 ? 'amber' : 'blue'}>{m.activeJobs ?? 0} active</Badge>
                    </span>
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </Modal>
  );
}
