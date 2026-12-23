import { useEffect, useState } from 'react';
import { AlertTriangle, CheckCircle2, XCircle } from 'lucide-react';
import { api } from '../../../lib/api';
import { useMutation } from '../../../lib/hooks';
import { date, money } from '../../../lib/format';
import { Button, Input, Modal, Select, Textarea } from '../../../components/ui';
import type { ApprovalChannel, Estimate } from '../../jobs/types';
import { CHANNEL_OPTIONS, isExpired } from '../utils';

export type DecisionMode = 'approve' | 'reject';

export interface DecisionTarget {
  id: string;
  estimateNumber: string;
  totalAmount: number;
  validUntil?: string | null;
  /** Pre-fills "approved by". */
  customerName?: string;
}

interface Props {
  target: DecisionTarget | null;
  mode: DecisionMode;
  onClose: () => void;
  onDone: (estimate: Estimate) => void;
}

/** Records the customer's decision on a SENT estimate (POST /estimates/:id/approve | /reject). */
export function EstimateDecisionModal({ target, mode, onClose, onDone }: Props) {
  const [name, setName] = useState('');
  const [channel, setChannel] = useState<ApprovalChannel | ''>('');
  const [note, setNote] = useState('');
  const [errors, setErrors] = useState<{ name?: string; channel?: string }>({});

  useEffect(() => {
    setName(target?.customerName ?? '');
    setChannel('');
    setNote('');
    setErrors({});
  }, [target?.id, target?.customerName, mode]);

  const approving = mode === 'approve';
  const expired = isExpired(target?.validUntil);

  const decide = useMutation(
    (id: string, body: Record<string, unknown>) =>
      api.post<Estimate>(`/estimates/${id}/${approving ? 'approve' : 'reject'}`, body),
    {
      success: (e) =>
        approving ? `${e.estimateNumber} approved — the job is cleared for work` : `${e.estimateNumber} marked as declined`,
      onSuccess: (e) => {
        onClose();
        onDone(e);
      },
    },
  );

  const submit = () => {
    if (!target) return;
    const next: typeof errors = {};
    if (approving && !name.trim()) next.name = 'Who approved the work?';
    if (approving && !channel) next.channel = 'How did the customer approve?';
    setErrors(next);
    if (Object.keys(next).length > 0) return;
    void decide.run(target.id, {
      ...(name.trim() ? { approvedByName: name.trim() } : {}),
      ...(channel ? { channel } : {}),
      ...(note.trim() ? { note: note.trim() } : {}),
    });
  };

  return (
    <Modal
      open={Boolean(target)}
      onClose={onClose}
      size="md"
      title={approving ? 'Record customer approval' : 'Record customer rejection'}
      description={target ? `${target.estimateNumber} · ${money(target.totalAmount)}` : undefined}
      footer={
        <>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button
            variant={approving ? 'success' : 'danger'}
            icon={approving ? CheckCircle2 : XCircle}
            loading={decide.loading}
            disabled={approving && expired}
            onClick={submit}
          >
            {approving ? 'Record approval' : 'Record rejection'}
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        {approving && expired && target?.validUntil && (
          <p className="flex items-start gap-2 rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-800 ring-1 ring-amber-200" role="alert">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
            This estimate expired on {date(target.validUntil)} and can no longer be approved. Prepare a revised estimate
            from the job card instead.
          </p>
        )}
        <p className="text-sm text-slate-600">
          {approving
            ? 'Approving authorises the work: the job moves to Approved and the labour and package lines become job labour.'
            : 'The job returns to inspection so the estimate can be revised, or the job cancelled.'}
        </p>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Input
            label={approving ? 'Approved by' : 'Declined by'}
            required={approving}
            maxLength={120}
            value={name}
            onChange={(e) => setName(e.target.value)}
            error={errors.name}
            placeholder="Customer or authorised person"
          />
          <Select
            label="Channel"
            required={approving}
            value={channel}
            onChange={(e) => setChannel(e.target.value as ApprovalChannel | '')}
            placeholder={approving ? 'Select how they replied' : 'Not recorded'}
            options={CHANNEL_OPTIONS}
            error={errors.channel}
          />
        </div>
        <Textarea
          label={approving ? 'Note (optional)' : 'Reason (optional)'}
          rows={3}
          maxLength={500}
          value={note}
          onChange={(e) => setNote(e.target.value)}
          placeholder={approving ? 'e.g. Approved on call, asked for pickup by 6 PM' : 'e.g. Customer wants to postpone the clutch job'}
        />
      </div>
    </Modal>
  );
}
