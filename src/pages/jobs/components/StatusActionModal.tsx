import { useEffect, useState } from 'react';
import { api } from '../../../lib/api';
import { useMutation } from '../../../lib/hooks';
import { Button, Modal, Textarea } from '../../../components/ui';
import type { JobCard, ServiceStatus } from '../types';
import { STATUS_LABEL, transitionLabel } from '../utils';

interface Props {
  job: Pick<JobCard, 'id' | 'orderNumber' | 'status'> | null;
  target: ServiceStatus | null;
  onClose: () => void;
  onDone: () => void;
}

/** Confirms a manual status move (start, hold, resume, send to QC) with an optional note. */
export function StatusActionModal({ job, target, onClose, onDone }: Props) {
  const [note, setNote] = useState('');
  useEffect(() => setNote(''), [target, job?.id]);

  const move = useMutation(
    (id: string, status: ServiceStatus, n: string) =>
      api.patch<JobCard>(`/service-orders/${id}/status`, { status, ...(n.trim() && { note: n.trim() }) }),
    {
      success: (j) => `${j.orderNumber} moved to ${STATUS_LABEL[j.status] ?? j.status}`,
      onSuccess: () => {
        onClose();
        onDone();
      },
    },
  );

  const open = Boolean(job && target);
  const holding = target === 'ON_HOLD';
  const label = job && target ? transitionLabel(job.status, target) : '';

  return (
    <Modal
      open={open}
      onClose={onClose}
      size="sm"
      title={label}
      description={job && target ? `${job.orderNumber}: ${STATUS_LABEL[job.status]} → ${STATUS_LABEL[target]}` : undefined}
      footer={
        <>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button
            variant={holding ? 'secondary' : 'primary'}
            loading={move.loading}
            disabled={holding && !note.trim()}
            onClick={() => job && target && move.run(job.id, target, note)}
          >
            {label}
          </Button>
        </>
      }
    >
      <Textarea
        label={holding ? 'Reason for hold' : 'Note (optional)'}
        required={holding}
        value={note}
        onChange={(e) => setNote(e.target.value)}
        placeholder={holding ? 'e.g. Waiting for a part from the supplier' : 'Visible in the job timeline'}
        maxLength={500}
        hint={holding ? 'Shown on the job timeline so the team knows why work paused.' : undefined}
      />
    </Modal>
  );
}
