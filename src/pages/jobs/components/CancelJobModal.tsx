import { useEffect, useState } from 'react';
import { Ban } from 'lucide-react';
import { api } from '../../../lib/api';
import { useMutation } from '../../../lib/hooks';
import { Button, Modal, Textarea } from '../../../components/ui';
import type { JobCard } from '../types';

interface Props {
  job: Pick<JobCard, 'id' | 'orderNumber' | 'partUsages'> | null;
  onClose: () => void;
  onDone: () => void;
}

export function CancelJobModal({ job, onClose, onDone }: Props) {
  const [reason, setReason] = useState('');
  useEffect(() => setReason(''), [job?.id]);

  const cancel = useMutation(
    (id: string, r: string) => api.post<JobCard>(`/service-orders/${id}/cancel`, { reason: r }),
    {
      success: (j) => `${j.orderNumber} cancelled`,
      onSuccess: () => {
        onClose();
        onDone();
      },
    },
  );

  const partsCount = job?.partUsages?.length ?? 0;

  return (
    <Modal
      open={Boolean(job)}
      onClose={onClose}
      size="sm"
      title="Cancel job card"
      description={job?.orderNumber}
      footer={
        <>
          <Button variant="outline" onClick={onClose}>
            Keep job
          </Button>
          <Button
            variant="danger"
            icon={Ban}
            loading={cancel.loading}
            disabled={reason.trim().length < 3}
            onClick={() => job && cancel.run(job.id, reason.trim())}
          >
            Cancel job
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <p className="text-sm text-slate-600">
          The job card stays on record for history.
          {partsCount > 0 && ` ${partsCount} part line(s) used on this job will be returned to stock.`}
        </p>
        <Textarea
          label="Reason"
          required
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          placeholder="e.g. Customer declined the work"
          maxLength={500}
        />
      </div>
    </Modal>
  );
}
