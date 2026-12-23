import { useEffect, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { MessageSquareHeart, MessageSquareReply, Pencil, Star, Trash2 } from 'lucide-react';
import {
  Button,
  Card,
  EmptyState,
  ErrorState,
  FilterBar,
  IconButton,
  Modal,
  PageHeader,
  Pagination,
  SearchInput,
  Select,
  Skeleton,
  Textarea,
  cx,
  useConfirm,
} from '../../components/ui';
import { useAuth } from '../../auth/AuthContext';
import { api } from '../../lib/api';
import { useList, useMutation, useQuery } from '../../lib/hooks';
import { date, dateTime, num } from '../../lib/format';
import { PlateBadge } from '../vehicles/components/PlateBadge';
import { Stars } from './components/Stars';
import { distributionRows, RATING_FILTERS, RESPONSE_MAX, ratingQuery, validateResponse } from './feedbackUtils';
import type { FeedbackRow, FeedbackSummary } from './types';

export default function FeedbackPage() {
  const { can } = useAuth();
  const confirm = useConfirm();
  const canWrite = can('feedback.write');
  const canOpenCustomer = can('customers.read');
  const canOpenJob = can('jobs.read');

  const [rating, setRating] = useState('');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [responding, setResponding] = useState<FeedbackRow | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const summary = useQuery<FeedbackSummary>('/feedback/summary');
  const list = useList<FeedbackRow>('/feedback', {
    page,
    limit: 10,
    ...ratingQuery(rating),
    search: search || undefined,
  });

  const refresh = () => {
    list.reload();
    summary.reload();
  };

  const remove = useMutation((f: FeedbackRow) => api.del<{ id: string }>(`/feedback/${f.id}`), {
    success: 'Feedback deleted',
    onSuccess: refresh,
  });

  const onDelete = async (f: FeedbackRow) => {
    const ok = await confirm({
      title: 'Delete this feedback?',
      message: `The ${f.rating}-star review from ${f.customer?.name ?? 'this customer'} is removed permanently and no longer counts towards the average rating.`,
      confirmLabel: 'Delete feedback',
      tone: 'danger',
    });
    if (!ok) return;
    setDeletingId(f.id);
    await remove.run(f);
    setDeletingId(null);
  };

  const filterBy = (value: string) => {
    setRating(value);
    setPage(1);
  };

  const filtered = Boolean(rating || search);

  return (
    <div className="animate-fade-in space-y-6 p-4 sm:p-6 lg:p-8">
      <PageHeader
        title="Feedback & reviews"
        subtitle="Ratings customers gave after their vehicle was delivered, and the workshop’s replies."
        icon={MessageSquareHeart}
      />

      <SummaryCard summary={summary.data} loading={summary.loading} error={summary.error} onRetry={summary.reload} active={rating} onPick={filterBy} />

      <div className="space-y-4">
        <FilterBar>
          <SearchInput
            value={search}
            onChange={(v) => {
              setSearch(v);
              setPage(1);
            }}
            placeholder="Search comment, customer, job or registration…"
          />
          <Select
            aria-label="Filter by rating"
            placeholder="All ratings"
            options={RATING_FILTERS}
            value={rating}
            onChange={(e) => filterBy(e.target.value)}
            containerClassName="sm:w-48"
          />
        </FilterBar>

        <Card padded={false}>
          {list.error && list.rows.length === 0 ? (
            <ErrorState error={list.error} onRetry={list.reload} />
          ) : list.loading && list.rows.length === 0 ? (
            <ul className="divide-y divide-slate-100" aria-busy>
              {Array.from({ length: 4 }).map((_, i) => (
                <li key={i} className="space-y-2 p-5">
                  <Skeleton className="h-4 w-28" />
                  <Skeleton className="h-3 w-64" />
                  <Skeleton className="h-3 w-full max-w-lg" />
                </li>
              ))}
            </ul>
          ) : list.rows.length === 0 ? (
            <EmptyState
              title={filtered ? 'No feedback matches' : 'No feedback yet'}
              description={
                filtered
                  ? 'Try another rating or search term.'
                  : 'Feedback is recorded after a vehicle is delivered. Reviews will appear here.'
              }
            />
          ) : (
            <ul className={cx('divide-y divide-slate-100', list.loading && 'opacity-60 transition-opacity')}>
              {list.rows.map((f) => (
                <li key={f.id} className="p-5">
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                    <div className="min-w-0 space-y-1.5">
                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                        <Stars value={f.rating} />
                        <span className="text-sm font-semibold text-slate-900">
                          {f.customer?.id && canOpenCustomer ? (
                            <Link to={`/customers/${f.customer.id}`} className="hover:text-brand-600">
                              {f.customer.name}
                            </Link>
                          ) : (
                            f.customer?.name ?? 'Customer'
                          )}
                        </span>
                        <span className="text-xs text-slate-500">{date(f.createdAt)}</span>
                      </div>
                      {f.serviceOrder && (
                        <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                          {f.serviceOrder.id && canOpenJob ? (
                            <Link to={`/jobs/${f.serviceOrder.id}`} className="font-medium text-brand-600 hover:text-brand-700">
                              {f.serviceOrder.orderNumber}
                            </Link>
                          ) : (
                            <span className="font-medium text-slate-700">{f.serviceOrder.orderNumber}</span>
                          )}
                          {f.serviceOrder.vehicle && (
                            <>
                              <PlateBadge value={f.serviceOrder.vehicle.registrationNumber} />
                              <span>
                                {f.serviceOrder.vehicle.brand} {f.serviceOrder.vehicle.model}
                              </span>
                            </>
                          )}
                        </div>
                      )}
                      {f.comment ? (
                        <p className="whitespace-pre-wrap pt-1 text-sm leading-relaxed text-slate-700">“{f.comment}”</p>
                      ) : (
                        <p className="pt-1 text-sm italic text-slate-400">No comment left.</p>
                      )}
                    </div>
                    {canWrite && (
                      <div className="flex shrink-0 items-center gap-1">
                        <Button
                          size="sm"
                          variant="outline"
                          icon={f.response ? Pencil : MessageSquareReply}
                          onClick={() => setResponding(f)}
                        >
                          {f.response ? 'Edit reply' : 'Reply'}
                        </Button>
                        <IconButton
                          size="sm"
                          icon={Trash2}
                          label={`Delete feedback from ${f.customer?.name ?? 'customer'}`}
                          disabled={deletingId !== null}
                          className="hover:bg-rose-50 hover:text-rose-600"
                          onClick={() => void onDelete(f)}
                        />
                      </div>
                    )}
                  </div>
                  {f.response && (
                    <div className="mt-3 rounded-xl border-l-4 border-brand-400 bg-slate-50 p-3 sm:ml-6">
                      <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                        Workshop reply{f.respondedAt ? ` · ${dateTime(f.respondedAt)}` : ''}
                      </p>
                      <p className="mt-1 whitespace-pre-wrap text-sm text-slate-700">{f.response}</p>
                    </div>
                  )}
                </li>
              ))}
            </ul>
          )}
          {list.meta && list.meta.total > 0 && <Pagination meta={list.meta} onPageChange={setPage} />}
        </Card>
      </div>

      {canWrite && (
        <RespondModal
          feedback={responding}
          onClose={() => setResponding(null)}
          onSaved={() => {
            setResponding(null);
            list.reload();
          }}
        />
      )}
    </div>
  );
}

function SummaryCard({
  summary,
  loading,
  error,
  onRetry,
  active,
  onPick,
}: {
  summary: FeedbackSummary | undefined;
  loading: boolean;
  error: Error | null;
  onRetry: () => void;
  active: string;
  onPick: (value: string) => void;
}) {
  if (error && !summary) {
    return (
      <Card>
        <ErrorState error={error} onRetry={onRetry} />
      </Card>
    );
  }
  if (!summary) {
    return (
      <Card>
        <div className="grid grid-cols-1 gap-6 md:grid-cols-[220px_1fr]" aria-busy={loading}>
          <div className="space-y-3">
            <Skeleton className="h-10 w-24" />
            <Skeleton className="h-4 w-32" />
          </div>
          <div className="space-y-3">
            {Array.from({ length: 5 }).map((_, i) => (
              <Skeleton key={i} className="h-3 w-full" />
            ))}
          </div>
        </div>
      </Card>
    );
  }

  const rows = distributionRows(summary);
  return (
    <Card>
      <div className="grid grid-cols-1 gap-6 md:grid-cols-[220px_1fr] md:items-center">
        <div className="flex items-center gap-4 md:flex-col md:items-start md:gap-2">
          <p className="text-5xl font-semibold tracking-tight text-slate-900">{summary.count ? summary.average.toFixed(1) : '—'}</p>
          <div className="space-y-1">
            <Stars value={summary.count ? summary.average : 0} size={18} />
            <p className="text-sm text-slate-500">
              {summary.count ? `Average of ${num(summary.count)} review${summary.count === 1 ? '' : 's'}` : 'No reviews yet'}
            </p>
          </div>
        </div>
        <ul className="space-y-2" aria-label="Rating distribution">
          {rows.map((r) => {
            const value = String(r.rating);
            const selected = active === value;
            return (
              <li key={r.rating}>
                <button
                  type="button"
                  onClick={() => onPick(selected ? '' : value)}
                  aria-pressed={selected}
                  aria-label={`${r.rating} star: ${r.count} review${r.count === 1 ? '' : 's'} (${r.percent}%). ${selected ? 'Clear filter' : 'Show only these'}`}
                  className={cx(
                    'grid w-full grid-cols-[3rem_1fr_5.5rem] items-center gap-3 rounded-lg px-2 py-1 text-left text-sm transition hover:bg-slate-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-500',
                    selected && 'bg-brand-50/70',
                  )}
                >
                  <span className="flex items-center gap-1 font-medium text-slate-700">
                    {r.rating}
                    <Star size={13} className="fill-amber-400 text-amber-400" aria-hidden />
                  </span>
                  <span className="h-2 overflow-hidden rounded-full bg-slate-100" aria-hidden>
                    <span className="block h-full rounded-full bg-amber-400" style={{ width: `${r.percent}%` }} />
                  </span>
                  <span className="text-right tabular-nums text-slate-500">
                    {num(r.count)} <span className="text-slate-400">· {r.percent}%</span>
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      </div>
    </Card>
  );
}

function RespondModal({ feedback, onClose, onSaved }: { feedback: FeedbackRow | null; onClose: () => void; onSaved: () => void }) {
  const [text, setText] = useState('');
  const [error, setError] = useState<string | undefined>();

  useEffect(() => {
    setText(feedback?.response ?? '');
    setError(undefined);
  }, [feedback]);

  const save = useMutation(
    (id: string, response: string) => api.patch<FeedbackRow>(`/feedback/${id}/respond`, { response }),
    { success: 'Reply saved', onSuccess: onSaved },
  );

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!feedback) return;
    const message = validateResponse(text);
    setError(message);
    if (message) return;
    await save.run(feedback.id, text.trim());
  };

  return (
    <Modal
      open={feedback !== null}
      onClose={onClose}
      title={feedback?.response ? 'Edit reply' : 'Reply to feedback'}
      description={feedback ? `${feedback.customer?.name ?? 'Customer'} · ${feedback.serviceOrder?.orderNumber ?? ''}` : undefined}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" form="respond-form" loading={save.loading}>
            Save reply
          </Button>
        </>
      }
    >
      {feedback && (
        <form id="respond-form" onSubmit={submit} className="space-y-4" noValidate>
          <div className="rounded-xl bg-slate-50 p-4 ring-1 ring-slate-200/70">
            <Stars value={feedback.rating} size={14} />
            <p className="mt-2 whitespace-pre-wrap text-sm text-slate-700">{feedback.comment ? `“${feedback.comment}”` : 'No comment left.'}</p>
          </div>
          <Textarea
            label="Your reply"
            required
            rows={5}
            maxLength={RESPONSE_MAX}
            value={text}
            onChange={(e) => {
              setText(e.target.value);
              setError(undefined);
            }}
            error={error}
            hint={`${text.trim().length}/${RESPONSE_MAX} · Saved with the feedback record; it is not sent to the customer.`}
          />
        </form>
      )}
    </Modal>
  );
}
