import { useEffect, useMemo, useState, type ReactNode } from 'react';
import {
  AlertTriangle,
  CheckCheck,
  ClipboardCheck,
  Fuel,
  Gauge,
  MessageSquarePlus,
  Pencil,
  Plus,
  Save,
  Trash2,
  UserRound,
} from 'lucide-react';
import { api } from '../../../lib/api';
import { useMutation, useQuery } from '../../../lib/hooks';
import { dateTime, num, relative } from '../../../lib/format';
import {
  Badge,
  Button,
  Card,
  EmptyState,
  ErrorState,
  IconButton,
  Input,
  LoadingBlock,
  Select,
  Textarea,
  cx,
} from '../../../components/ui';
import type { ChecklistTemplateItem, Inspection, InspectionCondition, JobCard } from '../types';
import {
  buildChecklistDraft,
  checklistCounts,
  CONDITION_LABEL,
  CONDITION_OPTIONS,
  FUEL_LEVELS,
  groupByArea,
  INSPECTION_EDITABLE_STATUSES,
  suggestOverall,
  toChecklistPayload,
  validateChecklist,
  type ChecklistDraftItem,
} from '../utils';
import { ConditionBadge } from './badges';

interface Props {
  job: JobCard;
  /** inspections.write, own job and an editable status. */
  editable: boolean;
  onSaved: () => void;
}

const CONDITION_STYLE: Record<InspectionCondition, { active: string; dot: string }> = {
  GOOD: { active: 'bg-emerald-600 text-white border-emerald-600', dot: 'bg-emerald-500' },
  ATTENTION: { active: 'bg-amber-500 text-white border-amber-500', dot: 'bg-amber-500' },
  CRITICAL: { active: 'bg-rose-600 text-white border-rose-600', dot: 'bg-rose-500' },
  NOT_APPLICABLE: { active: 'bg-slate-600 text-white border-slate-600', dot: 'bg-slate-400' },
};

/** Vehicle inspection: summary of the saved sheet, or the checklist editor. */
export function InspectionPanel({ job, editable, onSaved }: Props) {
  const [editing, setEditing] = useState(false);
  const inspection = job.inspection ?? null;

  if (editing && editable) {
    return (
      <InspectionEditor
        job={job}
        onCancel={() => setEditing(false)}
        onSaved={() => {
          setEditing(false);
          onSaved();
        }}
      />
    );
  }

  if (!inspection) {
    return (
      <Card>
        <EmptyState
          illustration="tools"
          title="No inspection recorded yet"
          description={
            editable
              ? 'Walk around the vehicle with the multi-point checklist. Saving it moves a checked-in job to Inspection.'
              : INSPECTION_EDITABLE_STATUSES.includes(job.status)
                ? 'The assigned technician or service advisor records the inspection.'
                : 'This job card has no inspection on record.'
          }
          action={
            editable ? (
              <Button icon={ClipboardCheck} onClick={() => setEditing(true)}>
                Start inspection
              </Button>
            ) : undefined
          }
        />
      </Card>
    );
  }

  return (
    <InspectionView
      inspection={inspection}
      action={
        editable ? (
          <Button size="sm" variant="outline" icon={Pencil} onClick={() => setEditing(true)}>
            Edit inspection
          </Button>
        ) : undefined
      }
    />
  );
}

/* ───────────────────────── read-only view */

export function InspectionView({ inspection, action }: { inspection: Inspection; action?: ReactNode }) {
  const counts = checklistCounts(inspection.checklist);
  const flagged = inspection.checklist.filter((c) => c.condition === 'ATTENTION' || c.condition === 'CRITICAL');
  const groups = groupByArea(inspection.checklist);
  return (
    <div className="space-y-6">
      <Card
        title="Inspection summary"
        subtitle={`Updated ${relative(inspection.updatedAt)}${inspection.inspectedBy ? ` by ${inspection.inspectedBy.name}` : ''}`}
        actions={action}
      >
        <div className="flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex items-center gap-4">
            <div
              className={cx(
                'flex h-14 w-14 items-center justify-center rounded-2xl text-white shadow-sm',
                CONDITION_STYLE[inspection.overallCondition].dot,
              )}
              aria-hidden
            >
              <ClipboardCheck className="h-6 w-6" />
            </div>
            <div>
              <p className="text-xs font-medium uppercase tracking-wide text-slate-500">Overall condition</p>
              <p className="text-lg font-semibold text-slate-900">{CONDITION_LABEL[inspection.overallCondition]}</p>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {CONDITION_OPTIONS.map((c) => (
              <div key={c} className="rounded-xl bg-slate-50 px-3 py-2 ring-1 ring-slate-200/70">
                <p className="flex items-center gap-1.5 text-xs text-slate-500">
                  <span className={cx('h-2 w-2 rounded-full', CONDITION_STYLE[c].dot)} aria-hidden />
                  {CONDITION_LABEL[c]}
                </p>
                <p className="text-lg font-semibold tabular-nums text-slate-900">{counts[c]}</p>
              </div>
            ))}
          </div>
        </div>
        <dl className="mt-5 grid grid-cols-1 gap-4 border-t border-slate-100 pt-4 text-sm sm:grid-cols-3">
          <div className="flex items-center gap-2 text-slate-600">
            <Gauge className="h-4 w-4 text-slate-400" aria-hidden />
            <dt className="sr-only">Odometer</dt>
            <dd>{inspection.odometerReading != null ? `${num(inspection.odometerReading)} km` : 'Odometer not recorded'}</dd>
          </div>
          <div className="flex items-center gap-2 text-slate-600">
            <Fuel className="h-4 w-4 text-slate-400" aria-hidden />
            <dt className="sr-only">Fuel level</dt>
            <dd>{inspection.fuelLevel ? `Fuel ${inspection.fuelLevel}` : 'Fuel not recorded'}</dd>
          </div>
          <div className="flex items-center gap-2 text-slate-600">
            <UserRound className="h-4 w-4 text-slate-400" aria-hidden />
            <dt className="sr-only">Recorded</dt>
            <dd>{dateTime(inspection.createdAt)}</dd>
          </div>
        </dl>
      </Card>

      {flagged.length > 0 && (
        <Card title="Needs attention" subtitle={`${flagged.length} item${flagged.length === 1 ? '' : 's'} flagged during inspection`}>
          <ul className="space-y-2">
            {flagged.map((c, i) => (
              <li
                key={`${c.area}-${c.item}-${i}`}
                className={cx(
                  'flex items-start gap-3 rounded-xl px-3 py-2.5 ring-1',
                  c.condition === 'CRITICAL' ? 'bg-rose-50 ring-rose-200/70' : 'bg-amber-50 ring-amber-200/70',
                )}
              >
                <AlertTriangle
                  className={cx('mt-0.5 h-4 w-4 shrink-0', c.condition === 'CRITICAL' ? 'text-rose-600' : 'text-amber-600')}
                  aria-hidden
                />
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-medium text-slate-900">
                    {c.item} <span className="font-normal text-slate-500">· {c.area}</span>
                  </p>
                  {c.notes && <p className="text-sm text-slate-600">{c.notes}</p>}
                </div>
                <ConditionBadge condition={c.condition} />
              </li>
            ))}
          </ul>
        </Card>
      )}

      <Card title="Checklist" padded={false}>
        <div className="grid grid-cols-1 divide-y divide-slate-100 lg:grid-cols-2 lg:divide-y-0">
          {groups.map((g) => (
            <section key={g.area} className="p-5 lg:border-b lg:border-slate-100 lg:odd:border-r">
              <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-500">{g.area}</h3>
              <ul className="divide-y divide-slate-100">
                {g.items.map((c, i) => (
                  <li key={`${c.item}-${i}`} className="flex items-start justify-between gap-3 py-2">
                    <div className="min-w-0">
                      <p className="text-sm text-slate-800">{c.item}</p>
                      {c.notes && <p className="text-xs text-slate-500">{c.notes}</p>}
                    </div>
                    <ConditionBadge condition={c.condition} />
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      </Card>

      {(inspection.exteriorNotes || inspection.interiorNotes || inspection.recommendations) && (
        <Card title="Inspector notes">
          <dl className="grid grid-cols-1 gap-4 text-sm md:grid-cols-3">
            {[
              ['Exterior', inspection.exteriorNotes],
              ['Interior', inspection.interiorNotes],
              ['Recommendations', inspection.recommendations],
            ].map(([label, value]) => (
              <div key={label} className="min-w-0">
                <dt className="text-xs font-medium uppercase tracking-wide text-slate-500">{label}</dt>
                <dd className="mt-1 whitespace-pre-line text-slate-800">{value || '—'}</dd>
              </div>
            ))}
          </dl>
        </Card>
      )}
    </div>
  );
}

/* ───────────────────────── editor */

function ConditionPicker({
  value,
  onChange,
  label,
}: {
  value: InspectionCondition | null;
  onChange: (c: InspectionCondition) => void;
  label: string;
}) {
  return (
    <div className="inline-flex shrink-0 rounded-lg bg-slate-100 p-0.5" role="radiogroup" aria-label={`Condition of ${label}`}>
      {CONDITION_OPTIONS.map((c) => {
        const active = value === c;
        return (
          <button
            key={c}
            type="button"
            role="radio"
            aria-checked={active}
            onClick={() => onChange(c)}
            className={cx(
              'rounded-md border px-2 py-1 text-xs font-medium transition sm:px-2.5',
              active ? CONDITION_STYLE[c].active : 'border-transparent text-slate-600 hover:bg-white hover:text-slate-900',
            )}
          >
            {CONDITION_LABEL[c]}
          </button>
        );
      })}
    </div>
  );
}

function InspectionEditor({ job, onCancel, onSaved }: { job: JobCard; onCancel: () => void; onSaved: () => void }) {
  const existing = job.inspection ?? null;
  const template = useQuery<ChecklistTemplateItem[]>('/inspections/checklist-template');
  const [items, setItems] = useState<ChecklistDraftItem[] | null>(null);
  const [openNotes, setOpenNotes] = useState<Set<string>>(new Set());
  const [overall, setOverall] = useState<InspectionCondition | null>(existing?.overallCondition ?? null);
  const [odometer, setOdometer] = useState(String(existing?.odometerReading ?? job.odometerReading ?? ''));
  const [fuel, setFuel] = useState(existing?.fuelLevel ?? job.fuelLevel ?? '');
  const [exterior, setExterior] = useState(existing?.exteriorNotes ?? '');
  const [interior, setInterior] = useState(existing?.interiorNotes ?? '');
  const [recommendations, setRecommendations] = useState(existing?.recommendations ?? '');
  const [newArea, setNewArea] = useState('');
  const [newItem, setNewItem] = useState('');
  const [error, setError] = useState<string | null>(null);

  // Build the draft once: from the template, or from the saved sheet alone if the template is unavailable.
  useEffect(() => {
    if (items !== null) return;
    if (template.data) setItems(buildChecklistDraft(template.data, existing?.checklist));
    else if (template.error && existing) setItems(buildChecklistDraft([], existing.checklist));
  }, [template.data, template.error, existing, items]);

  const save = useMutation((body: Record<string, unknown>) => api.put<Inspection>(`/inspections/service-order/${job.id}`, body), {
    success: job.status === 'PENDING' ? 'Inspection saved — the job is now under inspection' : 'Inspection saved',
    onSuccess: onSaved,
  });

  const counts = useMemo(() => checklistCounts(items ?? []), [items]);
  const suggested = useMemo(() => suggestOverall(items ?? []), [items]);
  const effectiveOverall = overall ?? suggested;
  const areas = useMemo(() => groupByArea(items ?? []).map((g) => g.area), [items]);
  const minOdometer = job.vehicle?.currentMileage ?? 0;

  if (items === null) {
    if (template.error) return <Card><ErrorState error={template.error} onRetry={template.reload} /></Card>;
    return <LoadingBlock label="Loading the inspection checklist…" />;
  }

  const setItem = (key: string, patch: Partial<ChecklistDraftItem>) =>
    setItems((all) => (all ?? []).map((it) => (it.key === key ? { ...it, ...patch } : it)));
  const toggleNotes = (key: string) =>
    setOpenNotes((s) => {
      const next = new Set(s);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });

  const addItem = () => {
    const area = newArea.trim();
    const item = newItem.trim();
    if (!area || !item) {
      setError('Enter an area and an item name to add a checklist item.');
      return;
    }
    setError(null);
    setItems((all) => [
      ...(all ?? []),
      { key: `custom-${Date.now().toString(36)}`, item, area, condition: null, notes: '', custom: true },
    ]);
    setNewItem('');
  };

  const submit = () => {
    const problem = validateChecklist(items);
    const odo = odometer.trim() === '' ? undefined : Number(odometer);
    const odoProblem =
      odo !== undefined && (!Number.isInteger(odo) || odo < 0)
        ? 'Enter the odometer reading as a whole number of km.'
        : odo !== undefined && odo < minOdometer
          ? `The odometer cannot be lower than the recorded ${num(minOdometer)} km.`
          : null;
    const message = problem ?? odoProblem;
    setError(message);
    if (message) return;
    void save.run({
      checklist: toChecklistPayload(items),
      overallCondition: effectiveOverall,
      ...(odo !== undefined ? { odometerReading: odo } : {}),
      ...(fuel ? { fuelLevel: fuel } : {}),
      ...(exterior.trim() ? { exteriorNotes: exterior.trim() } : {}),
      ...(interior.trim() ? { interiorNotes: interior.trim() } : {}),
      ...(recommendations.trim() ? { recommendations: recommendations.trim() } : {}),
    });
  };

  const checked = counts.total - counts.unset;
  const progress = counts.total ? Math.round((checked / counts.total) * 100) : 0;

  return (
    <div className="space-y-6">
      <Card
        title={existing ? 'Edit inspection' : 'New inspection'}
        subtitle="Mark every item. Attention and critical findings should carry a short note."
        actions={
          counts.unset > 0 ? (
            <Button
              size="sm"
              variant="outline"
              icon={CheckCheck}
              onClick={() => setItems((all) => (all ?? []).map((it) => (it.condition ? it : { ...it, condition: 'GOOD' })))}
            >
              Mark {counts.unset} unchecked as Good
            </Button>
          ) : undefined
        }
      >
        <div className="flex flex-wrap items-center gap-4">
          <div className="min-w-[200px] flex-1">
            <div className="flex items-baseline justify-between text-sm">
              <span className="font-medium text-slate-700">
                {checked} of {counts.total} checked
              </span>
              <span className="tabular-nums text-slate-500">{progress}%</span>
            </div>
            <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-slate-100" role="progressbar" aria-valuenow={progress} aria-valuemin={0} aria-valuemax={100} aria-label="Checklist progress">
              <div className="h-full rounded-full bg-brand-500 transition-all" style={{ width: `${progress}%` }} />
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            {CONDITION_OPTIONS.map((c) => (
              <Badge key={c} tone={c === 'GOOD' ? 'green' : c === 'ATTENTION' ? 'amber' : c === 'CRITICAL' ? 'red' : 'gray'}>
                {CONDITION_LABEL[c]} {counts[c]}
              </Badge>
            ))}
          </div>
        </div>
      </Card>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {groupByArea(items).map((g) => (
          <section key={g.area} className="rounded-2xl border border-slate-200/70 bg-white shadow-sm" aria-label={g.area}>
            <h3 className="border-b border-slate-100 px-5 py-3 text-sm font-semibold text-slate-900">{g.area}</h3>
            <ul className="divide-y divide-slate-100 px-5">
              {g.items.map((it) => {
                const showNotes = openNotes.has(it.key) || it.notes !== '' || it.condition === 'ATTENTION' || it.condition === 'CRITICAL';
                return (
                  <li key={it.key} className="py-3">
                    <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                      <p className={cx('min-w-0 text-sm', it.condition ? 'text-slate-800' : 'font-medium text-slate-900')}>
                        {it.item}
                        {it.custom && (
                          <Badge tone="violet" className="ml-2">
                            Custom
                          </Badge>
                        )}
                      </p>
                      <div className="flex items-center gap-1">
                        <ConditionPicker value={it.condition} label={it.item} onChange={(c) => setItem(it.key, { condition: c })} />
                        <IconButton size="sm" icon={MessageSquarePlus} label={`Note for ${it.item}`} onClick={() => toggleNotes(it.key)} />
                        {it.custom && (
                          <IconButton
                            size="sm"
                            icon={Trash2}
                            label={`Remove ${it.item}`}
                            onClick={() => setItems((all) => (all ?? []).filter((x) => x.key !== it.key))}
                          />
                        )}
                      </div>
                    </div>
                    {showNotes && (
                      <Input
                        containerClassName="mt-2"
                        aria-label={`Notes for ${it.item}`}
                        className="h-9"
                        maxLength={500}
                        value={it.notes}
                        onChange={(e) => setItem(it.key, { notes: e.target.value })}
                        placeholder="What did you find?"
                      />
                    )}
                  </li>
                );
              })}
            </ul>
          </section>
        ))}
      </div>

      <Card title="Add a checklist item" subtitle="For anything the standard checklist does not cover.">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-[1fr_1.5fr_auto] sm:items-end">
          <Input label="Area" list="inspection-areas" maxLength={60} value={newArea} onChange={(e) => setNewArea(e.target.value)} placeholder="e.g. Underbody" />
          <datalist id="inspection-areas">
            {areas.map((a) => (
              <option key={a} value={a} />
            ))}
          </datalist>
          <Input
            label="Item"
            maxLength={120}
            value={newItem}
            onChange={(e) => setNewItem(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                addItem();
              }
            }}
            placeholder="e.g. CV joint boots"
          />
          <Button variant="outline" icon={Plus} onClick={addItem}>
            Add item
          </Button>
        </div>
      </Card>

      <Card title="Readings & findings">
        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          <div className="space-y-1.5 md:col-span-3">
            <p className="text-sm font-medium text-slate-700">Overall condition</p>
            <div className="flex flex-wrap items-center gap-3">
              <ConditionPicker value={effectiveOverall} label="the vehicle overall" onChange={(c) => setOverall(c)} />
              <span className="text-xs text-slate-500">
                Suggested from the checklist: <strong className="text-slate-700">{CONDITION_LABEL[suggested]}</strong>
                {overall && overall !== suggested && (
                  <button type="button" className="ml-2 font-medium text-brand-600 hover:underline" onClick={() => setOverall(null)}>
                    Use suggestion
                  </button>
                )}
              </span>
            </div>
          </div>
          <Input
            label="Odometer (km)"
            type="number"
            inputMode="numeric"
            min={minOdometer}
            value={odometer}
            onChange={(e) => setOdometer(e.target.value)}
            hint={job.vehicle?.currentMileage ? `Last recorded ${num(job.vehicle.currentMileage)} km` : undefined}
          />
          <Select
            label="Fuel level"
            value={fuel}
            onChange={(e) => setFuel(e.target.value)}
            placeholder="Not recorded"
            options={FUEL_LEVELS.map((f) => ({ value: f, label: f }))}
          />
          <div className="hidden md:block" />
          <Textarea label="Exterior notes" rows={3} maxLength={2000} value={exterior} onChange={(e) => setExterior(e.target.value)} placeholder="Dents, scratches, glass" />
          <Textarea label="Interior notes" rows={3} maxLength={2000} value={interior} onChange={(e) => setInterior(e.target.value)} placeholder="Upholstery, electricals, belongings" />
          <Textarea
            label="Recommendations"
            rows={3}
            maxLength={2000}
            value={recommendations}
            onChange={(e) => setRecommendations(e.target.value)}
            placeholder="Work to quote on the estimate"
          />
        </div>
        {error && (
          <p className="mt-4 rounded-xl bg-rose-50 px-4 py-3 text-sm text-rose-700 ring-1 ring-rose-200" role="alert">
            {error}
          </p>
        )}
        <div className="mt-5 flex flex-wrap justify-end gap-2 border-t border-slate-100 pt-4">
          <Button variant="outline" onClick={onCancel}>
            Cancel
          </Button>
          <Button icon={Save} loading={save.loading} onClick={submit}>
            Save inspection
          </Button>
        </div>
      </Card>
    </div>
  );
}
