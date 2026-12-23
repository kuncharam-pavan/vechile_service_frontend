import { useMemo, useState, type FormEvent } from 'react';
import { IndianRupee } from 'lucide-react';
import { Button, Checkbox, Input, Modal, Select } from '../../../components/ui';
import { useAuth } from '../../../auth/AuthContext';
import { ApiError, api } from '../../../lib/api';
import { useList, useMutation } from '../../../lib/hooks';
import { toDateInput } from '../../../lib/format';
import type { MechanicRow } from '../types';
import {
  buildMechanicPayload,
  emptyMechanicForm,
  mechanicToForm,
  validateMechanicForm,
  type MechanicErrors,
  type MechanicForm,
} from '../utils';

interface MechanicLogin {
  id: string;
  name: string;
  email: string;
  isActive: boolean;
  mechanic?: { id: string; name: string } | null;
}

interface Props {
  open: boolean;
  onClose: () => void;
  /** Present when editing. */
  mechanic?: MechanicRow;
  onSaved: (mechanic: MechanicRow) => void;
}

/** Add or edit a technician, including their workshop login when the user manages accounts. */
export function MechanicFormModal({ open, onClose, mechanic, onSaved }: Props) {
  const [saving, setSaving] = useState(false);
  const formId = mechanic ? 'mechanic-edit-form' : 'mechanic-add-form';
  return (
    <Modal
      open={open}
      onClose={onClose}
      size="lg"
      title={mechanic ? `Edit ${mechanic.name}` : 'Add technician'}
      description={mechanic ? undefined : 'Technicians can be assigned to job cards and log their labour.'}
      footer={
        <>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" form={formId} loading={saving}>
            {mechanic ? 'Save changes' : 'Add technician'}
          </Button>
        </>
      }
    >
      {open && <MechanicFormBody formId={formId} mechanic={mechanic} onSaved={onSaved} onSavingChange={setSaving} />}
    </Modal>
  );
}

function MechanicFormBody({
  formId,
  mechanic,
  onSaved,
  onSavingChange,
}: {
  formId: string;
  mechanic?: MechanicRow;
  onSaved: (m: MechanicRow) => void;
  onSavingChange: (saving: boolean) => void;
}) {
  const { can } = useAuth();
  const canLink = can('users.manage');
  const [form, setForm] = useState<MechanicForm>(() => (mechanic ? mechanicToForm(mechanic) : emptyMechanicForm()));
  const [errors, setErrors] = useState<MechanicErrors>({});
  const logins = useList<MechanicLogin>(canLink ? '/users' : null, { role: 'MECHANIC', limit: 100 });

  const loginOptions = useMemo(
    () =>
      logins.rows
        .filter((u) => !u.mechanic || u.mechanic.id === mechanic?.id)
        .map((u) => ({ value: u.id, label: `${u.name} · ${u.email}${u.isActive ? '' : ' (disabled)'}` })),
    [logins.rows, mechanic?.id],
  );
  const takenCount = logins.rows.length - loginOptions.length;

  const save = useMutation(
    async (body: Record<string, unknown>) => {
      try {
        return mechanic ? await api.patch<MechanicRow>(`/mechanics/${mechanic.id}`, body) : await api.post<MechanicRow>('/mechanics', body);
      } catch (err) {
        if (err instanceof ApiError && err.status === 409) {
          if (/phone/i.test(err.message)) setErrors((e) => ({ ...e, phone: err.message }));
          else if (/user|login|linked/i.test(err.message)) setErrors((e) => ({ ...e, userId: err.message }));
        }
        throw err;
      }
    },
    { success: (m) => `${m.name} saved`, onSuccess: onSaved },
  );

  const set = <K extends keyof MechanicForm>(key: K, value: MechanicForm[K]) => setForm((f) => ({ ...f, [key]: value }));

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const next = validateMechanicForm(form);
    setErrors(next);
    if (Object.keys(next).length) return;
    onSavingChange(true);
    try {
      await save.run(buildMechanicPayload(form, mechanic ? 'edit' : 'create', canLink));
    } finally {
      onSavingChange(false);
    }
  };

  return (
    <form id={formId} onSubmit={submit} className="grid grid-cols-1 gap-4 sm:grid-cols-2" noValidate>
      <Input label="Full name" required maxLength={80} autoComplete="name" value={form.name} error={errors.name} onChange={(e) => set('name', e.target.value)} />
      <Input
        label="Mobile number"
        required
        type="tel"
        inputMode="tel"
        placeholder="9876543210"
        value={form.phone}
        error={errors.phone}
        onChange={(e) => set('phone', e.target.value)}
      />
      <Input label="Email" type="email" value={form.email} error={errors.email} onChange={(e) => set('email', e.target.value)} />
      <Input
        label="Joined on"
        type="date"
        max={toDateInput(new Date())}
        value={form.joinedAt}
        error={errors.joinedAt}
        onChange={(e) => set('joinedAt', e.target.value)}
      />
      <Input
        label="Specialization"
        maxLength={80}
        placeholder="Engine & transmission"
        value={form.specialization}
        error={errors.specialization}
        onChange={(e) => set('specialization', e.target.value)}
      />
      <Input
        label="Skill level"
        maxLength={30}
        placeholder="Senior"
        value={form.skillLevel}
        error={errors.skillLevel}
        onChange={(e) => set('skillLevel', e.target.value)}
      />
      <Input
        label="Hourly rate (₹)"
        type="number"
        inputMode="decimal"
        min={0}
        step={0.01}
        leading={<IndianRupee size={15} />}
        value={form.hourlyRate}
        error={errors.hourlyRate}
        hint="Used as the default rate when this technician logs labour."
        onChange={(e) => set('hourlyRate', e.target.value)}
      />
      {canLink ? (
        <Select
          label="Workshop login"
          placeholder={logins.loading ? 'Loading mechanic accounts…' : 'No login linked'}
          options={loginOptions}
          value={form.userId}
          error={errors.userId ?? (logins.error ? `Accounts could not be loaded: ${logins.error.message}` : undefined)}
          hint={
            loginOptions.length === 0 && !logins.loading
              ? 'Create a user with the Mechanic role to link a login.'
              : takenCount > 0
                ? `${takenCount} mechanic account${takenCount === 1 ? ' is' : 's are'} already linked to other technicians.`
                : 'Lets the technician sign in and see their assigned jobs.'
          }
          onChange={(e) => set('userId', e.target.value)}
        />
      ) : (
        <div className="hidden sm:block" aria-hidden />
      )}
      <div className="space-y-3 rounded-xl bg-slate-50 p-4 ring-1 ring-slate-200/70 sm:col-span-2">
        <Checkbox
          label="Active"
          description="Inactive technicians are hidden from assignment and cannot be available."
          checked={form.isActive}
          onChange={(v) => setForm((f) => ({ ...f, isActive: v, isAvailable: v ? f.isAvailable : false }))}
        />
        <Checkbox
          label="Available for new jobs"
          description="Turn off during leave or when fully booked."
          checked={form.isAvailable}
          disabled={!form.isActive}
          onChange={(v) => set('isAvailable', v)}
        />
        {errors.isAvailable && <p className="text-xs font-medium text-rose-600">{errors.isAvailable}</p>}
      </div>
    </form>
  );
}

export default MechanicFormModal;
