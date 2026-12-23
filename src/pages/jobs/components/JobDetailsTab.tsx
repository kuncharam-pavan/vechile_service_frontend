import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { CalendarClock, Pencil, Save } from 'lucide-react';
import { api } from '../../../lib/api';
import { useMutation } from '../../../lib/hooks';
import { dateTime, fromDateTimeInput, num, titleCase, toDateTimeInput } from '../../../lib/format';
import { useAuth } from '../../../auth/AuthContext';
import { Button, Card, DescriptionList, Input, Modal, Select, Textarea } from '../../../components/ui';
import type { JobCard } from '../types';
import { FUEL_LEVELS, overdueLabel, PRIORITIES } from '../utils';
import { PriorityBadge } from './badges';

interface Props {
  job: JobCard;
  /** Complaint + check-in details (jobs.progress + jobs.write). */
  canEditDetails: boolean;
  /** Diagnosis + work notes (jobs.progress on own job). */
  canEditNotes: boolean;
  onSaved: () => void;
}

export function JobDetailsTab({ job, canEditDetails, canEditNotes, onSaved }: Props) {
  return (
    <div className="space-y-6">
      <JobNotesCard job={job} canEditComplaint={canEditDetails} canEditNotes={canEditNotes} onSaved={onSaved} />
      <CheckInCard job={job} canEdit={canEditDetails} onSaved={onSaved} />
    </div>
  );
}

function JobNotesCard({
  job,
  canEditComplaint,
  canEditNotes,
  onSaved,
}: {
  job: JobCard;
  canEditComplaint: boolean;
  canEditNotes: boolean;
  onSaved: () => void;
}) {
  const [editing, setEditing] = useState(false);
  const [complaint, setComplaint] = useState(job.complaint);
  const [diagnosis, setDiagnosis] = useState(job.diagnosis ?? '');
  const [work, setWork] = useState(job.workDescription ?? '');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (editing) return;
    setComplaint(job.complaint);
    setDiagnosis(job.diagnosis ?? '');
    setWork(job.workDescription ?? '');
  }, [job.complaint, job.diagnosis, job.workDescription, editing]);

  const save = useMutation((body: Record<string, string>) => api.patch<JobCard>(`/service-orders/${job.id}`, body), {
    success: 'Job notes saved',
    onSuccess: () => {
      setEditing(false);
      onSaved();
    },
  });

  const submit = () => {
    const body: Record<string, string> = {};
    if (canEditComplaint && complaint.trim() !== job.complaint) body.complaint = complaint.trim();
    if (diagnosis.trim() !== (job.diagnosis ?? '')) body.diagnosis = diagnosis.trim();
    if (work.trim() !== (job.workDescription ?? '')) body.workDescription = work.trim();
    if (body.complaint !== undefined && body.complaint.length < 3) {
      setError('The complaint needs at least 3 characters.');
      return;
    }
    setError(null);
    if (Object.keys(body).length === 0) {
      setEditing(false);
      return;
    }
    void save.run(body);
  };

  const canEdit = canEditNotes || canEditComplaint;

  return (
    <Card
      title="Job notes"
      subtitle="What the customer reported, what was found and what was done"
      actions={
        canEdit && !editing ? (
          <Button size="sm" variant="outline" icon={Pencil} onClick={() => setEditing(true)}>
            Edit
          </Button>
        ) : undefined
      }
    >
      {editing ? (
        <div className="space-y-4">
          {canEditComplaint ? (
            <Textarea label="Customer complaint" required rows={3} maxLength={1000} value={complaint} onChange={(e) => setComplaint(e.target.value)} />
          ) : (
            <NoteBlock label="Customer complaint" value={job.complaint} />
          )}
          <Textarea
            label="Diagnosis"
            rows={4}
            maxLength={2000}
            value={diagnosis}
            onChange={(e) => setDiagnosis(e.target.value)}
            placeholder="Root cause found during inspection or work"
          />
          <Textarea
            label="Work carried out"
            rows={4}
            maxLength={2000}
            value={work}
            onChange={(e) => setWork(e.target.value)}
            placeholder="Repairs and replacements done"
          />
          {error && (
            <p className="text-sm font-medium text-rose-600" role="alert">
              {error}
            </p>
          )}
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setEditing(false)}>
              Cancel
            </Button>
            <Button icon={Save} loading={save.loading} onClick={submit}>
              Save notes
            </Button>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-5 md:grid-cols-3">
          <NoteBlock label="Customer complaint" value={job.complaint} />
          <NoteBlock label="Diagnosis" value={job.diagnosis} empty="Not recorded yet" />
          <NoteBlock label="Work carried out" value={job.workDescription} empty="Not recorded yet" />
        </div>
      )}
    </Card>
  );
}

function NoteBlock({ label, value, empty = '—' }: { label: string; value?: string | null; empty?: string }) {
  return (
    <div className="min-w-0">
      <p className="text-xs font-medium uppercase tracking-wide text-slate-500">{label}</p>
      <p className={`mt-1 whitespace-pre-line text-sm ${value ? 'text-slate-800' : 'italic text-slate-400'}`}>{value || empty}</p>
    </div>
  );
}

function CheckInCard({ job, canEdit, onSaved }: { job: JobCard; canEdit: boolean; onSaved: () => void }) {
  const { can } = useAuth();
  const [open, setOpen] = useState(false);
  const overdue = overdueLabel(job.promisedAt, job.status);
  return (
    <Card
      title="Check-in & timings"
      actions={
        canEdit ? (
          <Button size="sm" variant="outline" icon={Pencil} onClick={() => setOpen(true)}>
            Edit
          </Button>
        ) : undefined
      }
    >
      <DescriptionList
        columns={3}
        items={[
          { label: 'Odometer at check-in', value: job.odometerReading != null ? `${num(job.odometerReading)} km` : '—' },
          { label: 'Fuel level', value: job.fuelLevel || '—' },
          { label: 'Priority', value: <PriorityBadge priority={job.priority} /> },
          {
            label: 'Promised delivery',
            value: job.promisedAt ? (
              <span className={overdue ? 'font-medium text-rose-600' : undefined}>
                {dateTime(job.promisedAt)}
                {overdue && <span className="block text-xs">{overdue}</span>}
              </span>
            ) : (
              '—'
            ),
          },
          { label: 'Checked in', value: dateTime(job.createdAt) },
          { label: 'Work started', value: job.startedAt ? dateTime(job.startedAt) : '—' },
          { label: 'Completed', value: job.actualCompletionAt ? dateTime(job.actualCompletionAt) : '—' },
          { label: 'Delivered', value: job.deliveredAt ? dateTime(job.deliveredAt) : '—' },
          {
            label: 'Source',
            value: job.booking ? (
              <span className="inline-flex items-center gap-1.5">
                <CalendarClock className="h-3.5 w-3.5 text-slate-400" aria-hidden />
                {can('bookings.read') ? (
                  <Link to={`/bookings?search=${encodeURIComponent(job.booking.bookingNumber)}`} className="font-medium text-brand-600 hover:underline">
                    {job.booking.bookingNumber}
                  </Link>
                ) : (
                  job.booking.bookingNumber
                )}
                {job.booking.servicePackage && <span className="text-slate-500">· {job.booking.servicePackage.name}</span>}
              </span>
            ) : (
              'Walk-in'
            ),
          },
        ]}
      />
      <EditCheckInModal job={job} open={open} onClose={() => setOpen(false)} onSaved={onSaved} />
    </Card>
  );
}

function EditCheckInModal({ job, open, onClose, onSaved }: { job: JobCard; open: boolean; onClose: () => void; onSaved: () => void }) {
  const [odometer, setOdometer] = useState('');
  const [fuel, setFuel] = useState('');
  const [priority, setPriority] = useState('NORMAL');
  const [promisedAt, setPromisedAt] = useState('');
  const [error, setError] = useState<string | null>(null);
  const minOdometer = job.vehicle?.currentMileage ?? 0;

  useEffect(() => {
    if (!open) return;
    setOdometer(job.odometerReading != null ? String(job.odometerReading) : '');
    setFuel(job.fuelLevel ?? '');
    setPriority(job.priority);
    setPromisedAt(toDateTimeInput(job.promisedAt));
    setError(null);
  }, [open, job]);

  const save = useMutation((body: Record<string, unknown>) => api.patch<JobCard>(`/service-orders/${job.id}`, body), {
    success: 'Check-in details updated',
    onSuccess: () => {
      onClose();
      onSaved();
    },
  });

  const submit = () => {
    const body: Record<string, unknown> = {};
    const odo = odometer.trim() === '' ? undefined : Number(odometer);
    if (odo !== undefined) {
      if (!Number.isInteger(odo) || odo < 0) return setError('Enter the odometer as a whole number of km.');
      if (odo < minOdometer) return setError(`The odometer cannot be lower than the recorded ${num(minOdometer)} km.`);
      if (odo !== job.odometerReading) body.odometerReading = odo;
    }
    if (fuel && fuel !== (job.fuelLevel ?? '')) body.fuelLevel = fuel;
    if (priority !== job.priority) body.priority = priority;
    if (promisedAt && promisedAt !== toDateTimeInput(job.promisedAt)) body.promisedAt = fromDateTimeInput(promisedAt);
    setError(null);
    if (Object.keys(body).length === 0) return onClose();
    void save.run(body);
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Edit check-in details"
      description={job.orderNumber}
      footer={
        <>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button icon={Save} loading={save.loading} onClick={submit}>
            Save
          </Button>
        </>
      }
    >
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <Input
          label="Odometer (km)"
          type="number"
          min={minOdometer}
          inputMode="numeric"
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
        <Select label="Priority" value={priority} onChange={(e) => setPriority(e.target.value)} options={PRIORITIES.map((p) => ({ value: p, label: titleCase(p) }))} />
        <Input label="Promised delivery" type="datetime-local" value={promisedAt} onChange={(e) => setPromisedAt(e.target.value)} />
        {error && (
          <p className="text-sm font-medium text-rose-600 sm:col-span-2" role="alert">
            {error}
          </p>
        )}
      </div>
    </Modal>
  );
}
