import { CheckCircle2, CircleAlert, KeyRound } from 'lucide-react';
import { api } from '../../../lib/api';
import { useMutation } from '../../../lib/hooks';
import { Button, Modal } from '../../../components/ui';
import type { InvoiceStatus, JobCard, ServiceStatus } from '../types';
import { deliveryBlockers } from '../utils';

export interface DeliverTarget {
  id: string;
  orderNumber: string;
  status: ServiceStatus;
  invoice?: { status: InvoiceStatus; invoiceNumber?: string } | null;
  vehicle?: { registrationNumber: string; customer?: { name: string } };
}

interface Props {
  job: DeliverTarget | null;
  onClose: () => void;
  onDone: (job: JobCard) => void;
}

/** Hands the vehicle over (POST /service-orders/:id/deliver) once the invoice is fully paid. */
export function DeliverModal({ job, onClose, onDone }: Props) {
  const blockers = job ? deliveryBlockers(job) : [];
  const deliver = useMutation((id: string) => api.post<JobCard>(`/service-orders/${id}/deliver`), {
    success: (j) => `${j.orderNumber} delivered to the customer`,
    onSuccess: (j) => {
      onClose();
      onDone(j);
    },
  });

  return (
    <Modal
      open={Boolean(job)}
      onClose={onClose}
      size="sm"
      title="Deliver vehicle"
      description={job ? `${job.orderNumber}${job.vehicle ? ` · ${job.vehicle.registrationNumber}` : ''}` : undefined}
      footer={
        <>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button
            variant="success"
            icon={KeyRound}
            loading={deliver.loading}
            disabled={blockers.length > 0}
            onClick={() => job && deliver.run(job.id)}
          >
            Confirm delivery
          </Button>
        </>
      }
    >
      {blockers.length > 0 ? (
        <div className="space-y-3">
          <p className="text-sm text-slate-600">The vehicle cannot be handed over yet:</p>
          <ul className="space-y-2">
            {blockers.map((b) => (
              <li key={b} className="flex items-start gap-2 rounded-xl bg-amber-50 px-3 py-2 text-sm text-amber-800 ring-1 ring-amber-200/70">
                <CircleAlert className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
                {b}
              </li>
            ))}
          </ul>
        </div>
      ) : (
        <div className="flex gap-3">
          <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600" aria-hidden />
          <p className="text-sm leading-relaxed text-slate-600">
            Hand the keys to {job?.vehicle?.customer?.name ?? 'the customer'}. Delivery is recorded on the job card, the next
            service reminder is scheduled and the customer is asked for feedback.
          </p>
        </div>
      )}
    </Modal>
  );
}
