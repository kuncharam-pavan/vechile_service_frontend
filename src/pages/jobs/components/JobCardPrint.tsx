import { dateTime, money, num, titleCase } from '../../../lib/format';
import type { JobCard, WorkshopSettings } from '../types';
import { checklistCounts, CONDITION_LABEL, statusLabel } from '../utils';
import { PrintHeader, PrintSignatures } from './PrintHeader';

/** Print-only job card (hidden on screen; window.print() shows it). */
export function JobCardPrint({ job, settings }: { job: JobCard; settings?: WorkshopSettings }) {
  const v = job.vehicle;
  const c = v?.customer;
  const labour = job.labourLines ?? [];
  const parts = job.partUsages ?? [];
  const flagged = (job.inspection?.checklist ?? []).filter((i) => i.condition === 'ATTENTION' || i.condition === 'CRITICAL');
  const counts = job.inspection ? checklistCounts(job.inspection.checklist) : null;
  const labourTotal = job.totals?.labour ?? labour.reduce((s, l) => s + l.amount, 0);
  const partsTotal = job.totals?.parts ?? parts.reduce((s, p) => s + p.unitPrice * p.quantity, 0);

  const cell = 'border border-slate-300 px-2 py-1.5 text-left align-top';
  return (
    <div className="hidden bg-white text-[12px] leading-snug text-slate-900 print:block">
      <PrintHeader
        settings={settings}
        title="Job card"
        number={job.orderNumber}
        meta={
          <>
            <p>Checked in {dateTime(job.createdAt)}</p>
            <p>Status: {statusLabel(job.status)}</p>
          </>
        }
      />

      <section className="mb-5 grid grid-cols-2 gap-6">
        <div>
          <h2 className="mb-1 text-[11px] font-semibold uppercase tracking-wide text-slate-500">Customer</h2>
          <p className="font-semibold">{c?.name ?? '—'}</p>
          {c?.phone && <p>{c.phone}</p>}
          {c?.email && <p>{c.email}</p>}
          {(c?.address || c?.city) && <p>{[c.address, c.city].filter(Boolean).join(', ')}</p>}
        </div>
        <div>
          <h2 className="mb-1 text-[11px] font-semibold uppercase tracking-wide text-slate-500">Vehicle</h2>
          <p className="font-mono font-semibold">{v?.registrationNumber ?? '—'}</p>
          <p>{[v?.brand, v?.model, v?.variant].filter(Boolean).join(' ')}</p>
          <p>
            {[v?.manufacturingYear, v?.fuelType, v?.transmission].filter(Boolean).join(' · ')}
            {job.odometerReading != null && ` · ${num(job.odometerReading)} km`}
            {job.fuelLevel && ` · Fuel ${job.fuelLevel}`}
          </p>
        </div>
      </section>

      <section className="mb-5 grid grid-cols-3 gap-4">
        <div>
          <h2 className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">Priority</h2>
          <p>{titleCase(job.priority)}</p>
        </div>
        <div>
          <h2 className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">Technician</h2>
          <p>{job.mechanic?.name ?? 'Unassigned'}</p>
        </div>
        <div>
          <h2 className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">Promised delivery</h2>
          <p>{job.promisedAt ? dateTime(job.promisedAt) : '—'}</p>
        </div>
      </section>

      <section className="mb-5 space-y-2">
        {[
          ['Customer complaint', job.complaint],
          ['Diagnosis', job.diagnosis],
          ['Work carried out', job.workDescription],
        ].map(([label, value]) => (
          <div key={label}>
            <h2 className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">{label}</h2>
            <p className="whitespace-pre-line">{value || '—'}</p>
          </div>
        ))}
      </section>

      {job.inspection && counts && (
        <section className="mb-5">
          <h2 className="mb-1 text-[11px] font-semibold uppercase tracking-wide text-slate-500">Inspection</h2>
          <p>
            Overall: <strong>{CONDITION_LABEL[job.inspection.overallCondition]}</strong> · {counts.GOOD} good · {counts.ATTENTION}{' '}
            attention · {counts.CRITICAL} critical · {counts.NOT_APPLICABLE} n/a
          </p>
          {flagged.length > 0 && (
            <ul className="mt-1 list-disc pl-5">
              {flagged.map((f, i) => (
                <li key={`${f.item}-${i}`}>
                  {f.item} ({f.area}) — {CONDITION_LABEL[f.condition]}
                  {f.notes ? `: ${f.notes}` : ''}
                </li>
              ))}
            </ul>
          )}
          {job.inspection.recommendations && <p className="mt-1">Recommendations: {job.inspection.recommendations}</p>}
        </section>
      )}

      <section className="mb-5">
        <h2 className="mb-1 text-[11px] font-semibold uppercase tracking-wide text-slate-500">Labour</h2>
        <table className="w-full border-collapse">
          <thead>
            <tr>
              <th className={cell}>Work</th>
              <th className={cell}>Technician</th>
              <th className={`${cell} text-right`}>Hours</th>
              <th className={`${cell} text-right`}>Rate</th>
              <th className={`${cell} text-right`}>Amount</th>
            </tr>
          </thead>
          <tbody>
            {labour.length === 0 && (
              <tr>
                <td className={cell} colSpan={5}>
                  No labour recorded
                </td>
              </tr>
            )}
            {labour.map((l) => (
              <tr key={l.id}>
                <td className={cell}>{l.description}</td>
                <td className={cell}>{l.mechanic?.name ?? '—'}</td>
                <td className={`${cell} text-right`}>{num(l.hours)}</td>
                <td className={`${cell} text-right`}>{money(l.rate)}</td>
                <td className={`${cell} text-right`}>{money(l.amount)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      <section className="mb-5">
        <h2 className="mb-1 text-[11px] font-semibold uppercase tracking-wide text-slate-500">Parts</h2>
        <table className="w-full border-collapse">
          <thead>
            <tr>
              <th className={cell}>Part</th>
              <th className={cell}>Code</th>
              <th className={`${cell} text-right`}>Qty</th>
              <th className={`${cell} text-right`}>Unit price</th>
              <th className={`${cell} text-right`}>Amount</th>
            </tr>
          </thead>
          <tbody>
            {parts.length === 0 && (
              <tr>
                <td className={cell} colSpan={5}>
                  No parts used
                </td>
              </tr>
            )}
            {parts.map((p) => (
              <tr key={p.id}>
                <td className={cell}>{p.part?.partName ?? '—'}</td>
                <td className={cell}>{p.part?.partCode ?? '—'}</td>
                <td className={`${cell} text-right`}>{num(p.quantity)}</td>
                <td className={`${cell} text-right`}>{money(p.unitPrice)}</td>
                <td className={`${cell} text-right`}>{money(p.unitPrice * p.quantity)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      <section className="ml-auto w-64 space-y-1">
        <p className="flex justify-between">
          <span>Labour</span>
          <span>{money(labourTotal)}</span>
        </p>
        <p className="flex justify-between">
          <span>Parts</span>
          <span>{money(partsTotal)}</span>
        </p>
        <p className="flex justify-between border-t border-slate-400 pt-1 font-semibold">
          <span>Total before tax</span>
          <span>{money(job.totals?.total ?? labourTotal + partsTotal)}</span>
        </p>
        {job.invoice && job.invoice.status !== 'CANCELLED' && (
          <p className="flex justify-between text-slate-600">
            <span>Invoice {job.invoice.invoiceNumber}</span>
            <span>{money(job.invoice.totalAmount)}</span>
          </p>
        )}
      </section>

      {job.qcAt && (
        <p className="mt-4">
          Quality check: <strong>{job.qcPassed ? 'Passed' : 'Failed'}</strong> on {dateTime(job.qcAt)}
          {job.qcNotes ? ` — ${job.qcNotes}` : ''}
        </p>
      )}

      <PrintSignatures left="Customer signature" right="Service advisor" />
    </div>
  );
}
