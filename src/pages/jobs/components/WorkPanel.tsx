import { useEffect, useState } from 'react';
import { Boxes, Info, PackageCheck, Plus, Save, Trash2, Wrench } from 'lucide-react';
import { api, ApiError } from '../../../lib/api';
import { useList, useMutation } from '../../../lib/hooks';
import { money, num } from '../../../lib/format';
import { Badge, Button, Card, IconButton, Input, Select, useConfirm, cx } from '../../../components/ui';
import type { JobCard, LabourRateRef, MechanicRef, PartRef, PartUsage } from '../types';
import {
  labourAmountPreview,
  labourFormProblem,
  labourRequestBody,
  quotedParts,
  statusLabel,
  type LabourDraft,
  type LabourRequestBody,
} from '../utils';
import { SearchSelect } from './SearchSelect';
import { useActor } from './useActor';

interface Props {
  job: JobCard;
  /** jobs.progress on an approved / in-progress / on-hold job the user may act on. */
  editable: boolean;
  onChanged: () => void;
}

/** Labour lines and parts fitted on the job card. */
export function WorkPanel({ job, editable, onChanged }: Props) {
  const labour = job.labourLines ?? [];
  const parts = job.partUsages ?? [];
  const labourTotal = job.totals?.labour ?? labour.reduce((s, l) => s + l.amount, 0);
  const partsTotal = job.totals?.parts ?? parts.reduce((s, p) => s + p.unitPrice * p.quantity, 0);

  return (
    <div className="space-y-6">
      {!editable && (
        <p className="flex items-start gap-2 rounded-xl bg-slate-100 px-4 py-3 text-sm text-slate-600">
          <Info className="mt-0.5 h-4 w-4 shrink-0 text-slate-500" aria-hidden />
          {['APPROVED', 'IN_PROGRESS', 'ON_HOLD'].includes(job.status)
            ? 'Only the assigned technician or the workshop team can log labour and parts on this job.'
            : `Labour and parts can be changed while the job is approved, in progress or on hold (it is ${statusLabel(job.status).toLowerCase()}).`}
        </p>
      )}
      <LabourCard job={job} editable={editable} onChanged={onChanged} />
      <PartsCard job={job} editable={editable} onChanged={onChanged} />
      <div className="flex flex-wrap justify-end gap-x-8 gap-y-2 rounded-2xl bg-slate-900 px-5 py-4 text-sm text-slate-300">
        <span>
          Labour <strong className="ml-1 tabular-nums text-white">{money(labourTotal)}</strong>
        </span>
        <span>
          Parts <strong className="ml-1 tabular-nums text-white">{money(partsTotal)}</strong>
        </span>
        <span>
          Job total (before tax) <strong className="ml-1 tabular-nums text-white">{money(job.totals?.total ?? labourTotal + partsTotal)}</strong>
        </span>
      </div>
    </div>
  );
}

/* ───────────────────────── labour */

function LabourCard({ job, editable, onChanged }: Props) {
  const { can, isMechanic } = useActor();
  const confirm = useConfirm();
  const lines = job.labourLines ?? [];
  const [adding, setAdding] = useState(false);
  const [rateId, setRateId] = useState('');
  const [description, setDescription] = useState('');
  const [hours, setHours] = useState('1');
  const [rate, setRate] = useState('');
  const [mechanicId, setMechanicId] = useState('');
  const [error, setError] = useState<string | null>(null);
  const pickTechnician = editable && !isMechanic && can('staff.read');
  // Without jobs.write (technicians) the price always comes from the rate card; the server rejects anything else.
  const rateCardOnly = !can('jobs.write');
  const { rows: mechanics } = useList<MechanicRef>(adding && pickTechnician ? '/mechanics' : null, { isActive: true, limit: 100 });

  const reset = () => {
    setRateId('');
    setDescription('');
    setHours('1');
    setRate('');
    setMechanicId('');
    setError(null);
  };

  const add = useMutation((body: LabourRequestBody) => api.post<JobCard>(`/service-orders/${job.id}/labour`, body), {
    success: 'Labour added',
    onSuccess: () => {
      reset();
      setAdding(false);
      onChanged();
    },
  });
  const remove = useMutation((lineId: string) => api.del<JobCard>(`/service-orders/${job.id}/labour/${lineId}`), {
    success: 'Labour line removed',
    onSuccess: onChanged,
  });

  const draft: LabourDraft = { rateId, description, hours, rate, mechanicId };
  const submit = () => {
    const problem = labourFormProblem(draft, rateCardOnly);
    setError(problem);
    if (problem) return;
    void add.run(labourRequestBody(draft, rateCardOnly));
  };

  return (
    <Card
      title={
        <span className="flex items-center gap-2">
          <Wrench className="h-4 w-4 text-slate-400" aria-hidden /> Labour
        </span>
      }
      subtitle={lines.length ? `${lines.length} line${lines.length === 1 ? '' : 's'} · ${num(lines.reduce((s, l) => s + l.hours, 0))} h` : undefined}
      padded={false}
      actions={
        editable && !adding ? (
          <Button size="sm" icon={Plus} onClick={() => setAdding(true)}>
            Add labour
          </Button>
        ) : undefined
      }
    >
      {lines.length === 0 ? (
        <p className="px-5 py-6 text-sm text-slate-500">
          No labour logged yet. Approved estimate labour appears here automatically.
        </p>
      ) : (
        <div className="scrollbar-thin overflow-x-auto">
          <table className="min-w-full divide-y divide-slate-100 text-sm">
            <thead className="bg-slate-50/80 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
              <tr>
                <th scope="col" className="px-5 py-2.5">Work</th>
                <th scope="col" className="px-4 py-2.5">Technician</th>
                <th scope="col" className="px-4 py-2.5 text-right">Hours</th>
                <th scope="col" className="px-4 py-2.5 text-right">Rate</th>
                <th scope="col" className="px-4 py-2.5 text-right">Amount</th>
                {editable && <th scope="col" className="px-4 py-2.5"><span className="sr-only">Actions</span></th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {lines.map((l) => (
                <tr key={l.id}>
                  <td className="px-5 py-3">
                    <p className="min-w-[180px] text-slate-800">{l.description}</p>
                    {l.labourRate && <p className="text-xs text-slate-500">{l.labourRate.code}</p>}
                  </td>
                  <td className="whitespace-nowrap px-4 py-3 text-slate-600">{l.mechanic?.name ?? '—'}</td>
                  <td className="whitespace-nowrap px-4 py-3 text-right tabular-nums">{num(l.hours)}</td>
                  <td className="whitespace-nowrap px-4 py-3 text-right tabular-nums">{money(l.rate)}</td>
                  <td className="whitespace-nowrap px-4 py-3 text-right font-medium tabular-nums text-slate-900">{money(l.amount)}</td>
                  {editable && (
                    <td className="px-4 py-3 text-right">
                      <IconButton
                        size="sm"
                        icon={Trash2}
                        label={`Remove ${l.description}`}
                        disabled={remove.loading}
                        onClick={async () => {
                          const ok = await confirm({
                            title: 'Remove labour line?',
                            message: `"${l.description}" (${money(l.amount)}) will be removed from the job card.`,
                            confirmLabel: 'Remove',
                          });
                          if (ok) await remove.run(l.id);
                        }}
                      />
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {editable && adding && (
        <div className="space-y-4 border-t border-slate-100 bg-slate-50/50 p-5">
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            <SearchSelect<LabourRateRef>
              label={rateCardOnly ? 'Labour rate' : 'Labour rate (optional)'}
              required={rateCardOnly}
              hint={rateCardOnly ? 'Prices come from the rate card.' : undefined}
              path="/labour-rates"
              query={{ isActive: true }}
              value={rateId}
              onChange={(id, row) => {
                setRateId(id);
                if (row) {
                  setDescription(row.name);
                  setRate(String(row.amount));
                } else if (rateCardOnly) {
                  setRate('');
                }
              }}
              optionLabel={(x) => `${x.name} (${x.code})`}
              optionMeta={(x) => `${money(x.amount)} ${x.rateType === 'HOURLY' ? 'per hour' : 'flat'}`}
              placeholder="Pick from the rate card"
            />
            <Input label="Description" required maxLength={200} value={description} onChange={(e) => setDescription(e.target.value)} placeholder="e.g. Replace front brake pads" />
            <div className="grid grid-cols-2 gap-3">
              <Input label="Hours / qty" type="number" min={0.01} max={999} step={0.25} inputMode="decimal" value={hours} onChange={(e) => setHours(e.target.value)} />
              <Input
                label="Rate (₹)"
                type="number"
                min={0}
                step={0.01}
                inputMode="decimal"
                value={rate}
                readOnly={rateCardOnly}
                className={rateCardOnly ? 'bg-slate-50 text-slate-600' : undefined}
                title={rateCardOnly ? 'Set by the rate card' : undefined}
                onChange={(e) => setRate(e.target.value)}
              />
            </div>
            {pickTechnician ? (
              <Select
                label="Technician"
                value={mechanicId}
                onChange={(e) => setMechanicId(e.target.value)}
                placeholder={job.mechanic ? `Assigned: ${job.mechanic.name}` : 'Unassigned'}
                options={mechanics.map((m) => ({ value: m.id, label: m.name }))}
              />
            ) : (
              <div className="hidden md:block" />
            )}
          </div>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-sm text-slate-600">
              Amount <strong className="tabular-nums text-slate-900">{money(labourAmountPreview(draft))}</strong>
            </p>
            <div className="flex gap-2">
              <Button
                variant="outline"
                onClick={() => {
                  reset();
                  setAdding(false);
                }}
              >
                Cancel
              </Button>
              <Button icon={Plus} loading={add.loading} onClick={submit}>
                Add labour
              </Button>
            </div>
          </div>
          {error && <p className="text-sm font-medium text-rose-600" role="alert">{error}</p>}
        </div>
      )}
    </Card>
  );
}

/* ───────────────────────── parts */

function stockMessage(e: ApiError | null): string | null {
  return e && e.status === 409 ? e.message : null;
}

function PartsCard({ job, editable, onChanged }: Props) {
  const confirm = useConfirm();
  const usages = job.partUsages ?? [];
  const quoted = quotedParts(job.estimates, usages).filter((q) => q.remaining > 0);
  const [partId, setPartId] = useState('');
  const [part, setPart] = useState<PartRef | undefined>();
  const [qty, setQty] = useState('1');
  const [error, setError] = useState<string | null>(null);

  const add = useMutation(
    (body: { serviceOrderId: string; partId: string; quantity: number }) => api.post<PartUsage>('/part-usage', body),
    {
      success: 'Part added — stock updated',
      onSuccess: () => {
        setPartId('');
        setPart(undefined);
        setQty('1');
        setError(null);
        onChanged();
      },
    },
  );
  const fitQuoted = useMutation(
    async (q: { partId: string; remaining: number }) => {
      const existing = usages.find((u) => u.partId === q.partId);
      return existing
        ? api.patch<PartUsage>(`/part-usage/${existing.id}`, { quantity: existing.quantity + q.remaining })
        : api.post<PartUsage>('/part-usage', { serviceOrderId: job.id, partId: q.partId, quantity: q.remaining });
    },
    { success: 'Quoted part fitted — stock updated', onSuccess: onChanged },
  );
  const remove = useMutation((id: string) => api.del<{ id: string }>(`/part-usage/${id}`), {
    success: 'Part removed and returned to stock',
    onSuccess: onChanged,
  });

  const alreadyOnJob = part ? usages.some((u) => u.partId === part.id) : false;
  const quantity = Number(qty);
  const submit = () => {
    const problem = !part
      ? 'Choose a part.'
      : alreadyOnJob
        ? `${part.partName} is already on this job — change its quantity in the table.`
        : !Number.isInteger(quantity) || quantity < 1
          ? 'Quantity must be a whole number of at least 1.'
          : quantity > part.availableStock
            ? `Only ${num(part.availableStock)} in stock.`
            : null;
    setError(problem);
    if (problem || !part) return;
    void add.run({ serviceOrderId: job.id, partId: part.id, quantity });
  };

  const inlineError = error ?? stockMessage(add.error) ?? stockMessage(fitQuoted.error);

  return (
    <Card
      title={
        <span className="flex items-center gap-2">
          <Boxes className="h-4 w-4 text-slate-400" aria-hidden /> Parts used
        </span>
      }
      subtitle={usages.length ? `${usages.length} part${usages.length === 1 ? '' : 's'} fitted` : undefined}
      padded={false}
    >
      {editable && quoted.length > 0 && (
        <div className="border-b border-slate-100 bg-sky-50/60 px-5 py-4">
          <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-sky-800">Quoted on the approved estimate</p>
          <ul className="space-y-2">
            {quoted.map((q) => (
              <li key={q.partId} className="flex flex-wrap items-center justify-between gap-2 text-sm">
                <span className="text-slate-800">
                  {q.description}
                  <span className="ml-2 text-xs text-slate-500">
                    {num(q.fitted)} of {num(q.quoted)} fitted
                  </span>
                </span>
                <Button size="sm" variant="outline" icon={PackageCheck} loading={fitQuoted.loading} onClick={() => fitQuoted.run(q)}>
                  Fit {num(q.remaining)}
                </Button>
              </li>
            ))}
          </ul>
        </div>
      )}

      {usages.length === 0 ? (
        <p className="px-5 py-6 text-sm text-slate-500">No parts fitted yet. Adding a part takes it out of stock.</p>
      ) : (
        <div className="scrollbar-thin overflow-x-auto">
          <table className="min-w-full divide-y divide-slate-100 text-sm">
            <thead className="bg-slate-50/80 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
              <tr>
                <th scope="col" className="px-5 py-2.5">Part</th>
                <th scope="col" className="px-4 py-2.5 text-right">In stock</th>
                <th scope="col" className="px-4 py-2.5 text-right">Qty</th>
                <th scope="col" className="px-4 py-2.5 text-right">Unit price</th>
                <th scope="col" className="px-4 py-2.5 text-right">Amount</th>
                {editable && <th scope="col" className="px-4 py-2.5"><span className="sr-only">Actions</span></th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {usages.map((u) => (
                <UsageRow
                  key={u.id}
                  usage={u}
                  editable={editable}
                  removing={remove.loading}
                  onChanged={onChanged}
                  onRemove={async () => {
                    const ok = await confirm({
                      title: 'Remove part from the job?',
                      message: `${num(u.quantity)} × ${u.part?.partName ?? 'part'} will be returned to stock.`,
                      confirmLabel: 'Return to stock',
                    });
                    if (ok) await remove.run(u.id);
                  }}
                />
              ))}
            </tbody>
          </table>
        </div>
      )}

      {editable && (
        <div className="space-y-3 border-t border-slate-100 bg-slate-50/50 p-5">
          <div className="grid grid-cols-1 gap-3 md:grid-cols-[1fr_120px_auto] md:items-end">
            <SearchSelect<PartRef>
              label="Add a part"
              path="/parts"
              query={{ isAvailable: true }}
              value={partId}
              onChange={(id, row) => {
                setPartId(id);
                setPart(row);
                setError(null);
              }}
              optionLabel={(p) => `${p.partName} (${p.partCode})`}
              optionMeta={(p) => `${money(p.partPrice)} · ${p.availableStock > 0 ? `${num(p.availableStock)} in stock` : 'Out of stock'}`}
              optionDisabled={(p) => p.availableStock < 1}
              placeholder="Search by part name, code or brand"
              hint={part ? `${num(part.availableStock)} in stock · ${money(part.partPrice)} each` : undefined}
            />
            <Input label="Qty" type="number" min={1} step={1} inputMode="numeric" value={qty} onChange={(e) => setQty(e.target.value)} />
            <Button icon={Plus} loading={add.loading} disabled={!part} onClick={submit}>
              Add part
            </Button>
          </div>
          {inlineError && (
            <p className="text-sm font-medium text-rose-600" role="alert">
              {inlineError}
            </p>
          )}
        </div>
      )}
    </Card>
  );
}

function UsageRow({
  usage,
  editable,
  removing,
  onChanged,
  onRemove,
}: {
  usage: PartUsage;
  editable: boolean;
  removing: boolean;
  onChanged: () => void;
  onRemove: () => void;
}) {
  const [qty, setQty] = useState(String(usage.quantity));
  useEffect(() => setQty(String(usage.quantity)), [usage.quantity]);
  const update = useMutation((quantity: number) => api.patch<PartUsage>(`/part-usage/${usage.id}`, { quantity }), {
    success: 'Quantity updated — stock adjusted',
    onSuccess: onChanged,
  });
  const n = Number(qty);
  const dirty = qty !== String(usage.quantity);
  const valid = Number.isInteger(n) && n >= 1 && n <= 10_000;
  const stock = usage.part?.availableStock;
  const conflict = stockMessage(update.error);

  return (
    <tr className={cx(conflict && 'bg-rose-50/50')}>
      <td className="px-5 py-3">
        <p className="min-w-[180px] font-medium text-slate-800">{usage.part?.partName ?? 'Part'}</p>
        <p className="font-mono text-xs text-slate-500">{usage.part?.partCode}</p>
        {conflict && <p className="text-xs font-medium text-rose-600">{conflict}</p>}
      </td>
      <td className="whitespace-nowrap px-4 py-3 text-right">
        {stock === undefined ? '—' : stock > 0 ? <span className="tabular-nums text-slate-700">{num(stock)}</span> : <Badge tone="red">Out</Badge>}
      </td>
      <td className="whitespace-nowrap px-4 py-3 text-right">
        {editable ? (
          <div className="flex items-center justify-end gap-1.5">
            <Input
              aria-label={`Quantity of ${usage.part?.partName ?? 'part'}`}
              type="number"
              min={1}
              step={1}
              inputMode="numeric"
              className="h-8 w-20 text-right"
              value={qty}
              onChange={(e) => setQty(e.target.value)}
            />
            {dirty && (
              <IconButton size="sm" variant="primary" icon={Save} label="Save quantity" disabled={!valid || update.loading} onClick={() => update.run(n)} />
            )}
          </div>
        ) : (
          <span className="tabular-nums">{num(usage.quantity)}</span>
        )}
      </td>
      <td className="whitespace-nowrap px-4 py-3 text-right tabular-nums">{money(usage.unitPrice)}</td>
      <td className="whitespace-nowrap px-4 py-3 text-right font-medium tabular-nums text-slate-900">{money(usage.unitPrice * usage.quantity)}</td>
      {editable && (
        <td className="px-4 py-3 text-right">
          <IconButton size="sm" icon={Trash2} label={`Remove ${usage.part?.partName ?? 'part'}`} disabled={removing} onClick={onRemove} />
        </td>
      )}
    </tr>
  );
}
