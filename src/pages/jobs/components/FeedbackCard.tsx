import { useState } from 'react';
import { MessageSquareHeart, Send } from 'lucide-react';
import { api } from '../../../lib/api';
import { useMutation } from '../../../lib/hooks';
import { date } from '../../../lib/format';
import { Button, Card, Textarea } from '../../../components/ui';
import { StarInput, Stars } from '../../engagement/components/Stars';
import type { FeedbackSummary, JobCard } from '../types';

/** Customer feedback on a delivered job: shows what was recorded, or captures it (POST /feedback). */
export function FeedbackCard({ job, canRecord, onSaved }: { job: JobCard; canRecord: boolean; onSaved: () => void }) {
  const [rating, setRating] = useState(0);
  const [comment, setComment] = useState('');
  const [error, setError] = useState<string | null>(null);
  const save = useMutation(
    (body: { serviceOrderId: string; rating: number; comment?: string }) => api.post<FeedbackSummary>('/feedback', body),
    { success: 'Feedback recorded — thank you!', onSuccess: onSaved },
  );
  const fb = job.feedback;

  return (
    <Card
      title={
        <span className="flex items-center gap-2">
          <MessageSquareHeart className="h-4 w-4 text-slate-400" aria-hidden /> Customer feedback
        </span>
      }
    >
      {fb ? (
        <div className="space-y-2">
          <div className="flex items-center justify-between gap-3">
            <Stars value={fb.rating} />
            {fb.createdAt && <span className="text-xs text-slate-400">{date(fb.createdAt)}</span>}
          </div>
          {fb.comment ? <p className="text-sm text-slate-700">“{fb.comment}”</p> : <p className="text-sm text-slate-400">No comment left.</p>}
          {fb.response && (
            <p className="rounded-xl bg-slate-50 px-3 py-2 text-sm text-slate-600 ring-1 ring-slate-200/70">
              <span className="block text-xs font-medium uppercase tracking-wide text-slate-500">Our response</span>
              {fb.response}
            </p>
          )}
        </div>
      ) : canRecord ? (
        <div className="space-y-3">
          <p className="text-sm text-slate-600">How did the customer rate this visit?</p>
          <StarInput value={rating} onChange={setRating} />
          <Textarea
            aria-label="Customer comment"
            rows={3}
            maxLength={1000}
            value={comment}
            onChange={(e) => setComment(e.target.value)}
            placeholder="What did they say? (optional)"
          />
          {error && (
            <p className="text-sm font-medium text-rose-600" role="alert">
              {error}
            </p>
          )}
          <Button
            icon={Send}
            loading={save.loading}
            onClick={() => {
              if (rating < 1) return setError('Pick a rating from 1 to 5 stars.');
              setError(null);
              void save.run({ serviceOrderId: job.id, rating, ...(comment.trim() ? { comment: comment.trim() } : {}) });
            }}
          >
            Save feedback
          </Button>
        </div>
      ) : (
        <p className="text-sm text-slate-500">No feedback recorded for this visit yet.</p>
      )}
    </Card>
  );
}
