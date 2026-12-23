import { useEffect, useState } from 'react';
import { ShieldCheck, ShieldX } from 'lucide-react';
import { api } from '../../../lib/api';
import { useMutation } from '../../../lib/hooks';
import { Button, Modal, Textarea, cx } from '../../../components/ui';
import type { JobCard } from '../types';

interface Props {
  job: Pick<JobCard, 'id' | 'orderNumber'> | null;
  onClose: () => void;
  onDone: (job: JobCard) => void;
}

/** Records the quality check: pass → Completed, fail → back to In progress for rework. */
export function QualityCheckModal({ job, onClose, onDone }: Props) {
  const [passed, setPassed] = useState<boolean | null>(null);
  const [notes, setNotes] = useState('');
  const [error, setError] = useState<string | undefined>();

  useEffect(() => {
    setPassed(null);
    setNotes('');
    setError(undefined);
  }, [job?.id]);

  const record = useMutation(
    (id: string, body: { passed: boolean; notes?: string }) => api.post<JobCard>(`/service-orders/${id}/quality-check`, body),
    {
      success: (j) => (j.status === 'COMPLETED' ? `${j.orderNumber} passed quality check` : `${j.orderNumber} sent back for rework`),
      onSuccess: (j) => {
        onClose();
        onDone(j);
      },
    },
  );

  const submit = () => {
    if (!job || passed === null) return;
    if (!passed && !notes.trim()) {
      setError('Describe what failed so the technician can fix it');
      return;
    }
    setError(undefined);
    void record.run(job.id, { passed, ...(notes.trim() ? { notes: notes.trim() } : {}) });
  };

  const option = (value: boolean, label: string, hint: string, Icon: typeof ShieldCheck) => {
    const active = passed === value;
    return (
      <button
        type="button"
        role="radio"
        aria-checked={active}
        onClick={() => setPassed(value)}
        className={cx(
          'flex flex-1 items-start gap-3 rounded-xl border p-4 text-left transition',
          active
            ? value
              ? 'border-emerald-500 bg-emerald-50/70 ring-4 ring-emerald-500/10'
              : 'border-rose-500 bg-rose-50/70 ring-4 ring-rose-500/10'
            : 'border-slate-200 hover:border-slate-300 hover:bg-slate-50',
        )}
      >
        <Icon className={cx('mt-0.5 h-5 w-5 shrink-0', value ? 'text-emerald-600' : 'text-rose-600')} aria-hidden />
        <span>
          <span className="block text-sm font-semibold text-slate-900">{label}</span>
          <span className="mt-0.5 block text-xs text-slate-500">{hint}</span>
        </span>
      </button>
    );
  };

  return (
    <Modal
      open={Boolean(job)}
      onClose={onClose}
      title="Quality check"
      description={job?.orderNumber}
      footer={
        <>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button
            variant={passed === false ? 'danger' : 'success'}
            loading={record.loading}
            disabled={passed === null}
            onClick={submit}
          >
            {passed === false ? 'Fail and send for rework' : 'Pass quality check'}
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <div className="flex flex-col gap-3 sm:flex-row" role="radiogroup" aria-label="Quality check result">
          {option(true, 'Passed', 'Work verified and road-tested. The job is completed.', ShieldCheck)}
          {option(false, 'Failed', 'Something needs fixing. The job goes back to in progress.', ShieldX)}
        </div>
        <Textarea
          label={passed === false ? 'What failed?' : 'Notes (optional)'}
          required={passed === false}
          rows={3}
          maxLength={500}
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          error={error}
          placeholder={passed === false ? 'e.g. Brake squeal persists on the front left wheel' : 'e.g. Road-tested 5 km, no issues'}
        />
      </div>
    </Modal>
  );
}
