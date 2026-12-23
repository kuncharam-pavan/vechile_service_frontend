import { useEffect, useMemo, useState, type FormEvent, type ReactNode } from 'react';
import { BellRing, Building2, CalendarClock, Receipt, RotateCcw, Save, Settings } from 'lucide-react';
import { Button, Card, ErrorState, Input, PageHeader, Skeleton, Textarea } from '../../components/ui';
import { api } from '../../lib/api';
import { useMutation, useQuery } from '../../lib/hooks';
import {
  diffSettings,
  NUMBER_LIMITS,
  SETTINGS_LABELS,
  settingsToForm,
  validateSettings,
  type SettingsForm,
  type SettingsKey,
} from './settingsForm';
import type { WorkshopSettings } from './types';

export default function SettingsPage() {
  const { data, loading, error, reload, setData } = useQuery<WorkshopSettings>('/settings');
  const [form, setForm] = useState<SettingsForm | null>(null);
  const [touched, setTouched] = useState<Set<SettingsKey>>(new Set());
  const [submitted, setSubmitted] = useState(false);

  useEffect(() => {
    if (data) setForm(settingsToForm(data));
  }, [data]);

  const changes = useMemo(() => (data && form ? diffSettings(data, form) : {}), [data, form]);
  const changedKeys = Object.keys(changes) as SettingsKey[];
  const dirty = changedKeys.length > 0;
  const errors = useMemo(() => (data && form ? validateSettings(data, form) : {}), [data, form]);

  // Warn before leaving the page (reload, close, external link) with unsaved edits.
  useEffect(() => {
    if (!dirty) return;
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => window.removeEventListener('beforeunload', onBeforeUnload);
  }, [dirty]);

  const save = useMutation((payload: Partial<WorkshopSettings>) => api.put<WorkshopSettings>('/settings', payload), {
    success: 'Settings saved',
    onSuccess: (saved) => {
      setData(saved);
      setForm(settingsToForm(saved));
      setTouched(new Set());
      setSubmitted(false);
    },
  });

  if (error && !data) {
    return (
      <div className="animate-fade-in space-y-6 p-4 sm:p-6 lg:p-8">
        <PageHeader title="Settings" icon={Settings} />
        <Card>
          <ErrorState error={error} onRetry={reload} />
        </Card>
      </div>
    );
  }

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setSubmitted(true);
    if (!dirty || Object.keys(errors).length > 0) return;
    await save.run(changes);
  };

  const discard = () => {
    if (!data) return;
    setForm(settingsToForm(data));
    setTouched(new Set());
    setSubmitted(false);
  };

  const field = (key: SettingsKey) => ({
    value: form?.[key] ?? '',
    onChange: (e: { target: { value: string } }) => setForm((f) => (f ? { ...f, [key]: e.target.value } : f)),
    onBlur: () => setTouched((t) => (t.has(key) ? t : new Set(t).add(key))),
    error: submitted || touched.has(key) ? errors[key] : undefined,
    disabled: save.loading,
  });

  const numberHint = (key: keyof typeof NUMBER_LIMITS, text: string) =>
    `${text} (${NUMBER_LIMITS[key].min.toLocaleString('en-IN')}–${NUMBER_LIMITS[key].max.toLocaleString('en-IN')})`;

  return (
    <div className="animate-fade-in space-y-6 p-4 sm:p-6 lg:p-8">
      <PageHeader
        title="Settings"
        subtitle="Workshop profile, billing, booking hours and reminder defaults used across the system."
        icon={Settings}
      />

      {!form ? (
        <div className="space-y-6" aria-busy={loading}>
          {Array.from({ length: 3 }).map((_, i) => (
            <Skeleton key={i} className="h-56 rounded-2xl" />
          ))}
        </div>
      ) : (
        <form id="settings-form" onSubmit={submit} className="space-y-6" noValidate>
          <Section icon={Building2} title="Workshop profile" subtitle="Shown on invoices, estimates and the sign-in screens.">
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <Input label="Workshop name" required maxLength={120} {...field('workshopName')} />
              <Input label="Tagline" maxLength={160} hint="Optional." {...field('tagline')} />
              <Textarea label="Address" rows={2} maxLength={300} containerClassName="md:col-span-2" {...field('address')} />
              <Input label="Phone" required type="tel" {...field('phone')} />
              <Input label="E-mail" required type="email" {...field('email')} />
              <Input
                label="GSTIN"
                maxLength={15}
                hint="15-character GST number; leave empty if not registered."
                className="font-mono uppercase"
                {...field('gstNumber')}
              />
            </div>
          </Section>

          <Section icon={Receipt} title="Billing" subtitle="Applied to invoices when they are issued.">
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <Input label="Currency" required maxLength={3} hint="3-letter ISO code, e.g. INR." className="uppercase" {...field('currency')} />
              <Input
                label="Invoice due days"
                required
                type="number"
                inputMode="numeric"
                min={NUMBER_LIMITS.invoiceDueDays.min}
                max={NUMBER_LIMITS.invoiceDueDays.max}
                hint={numberHint('invoiceDueDays', 'Days after issue until payment is due')}
                {...field('invoiceDueDays')}
              />
            </div>
          </Section>

          <Section icon={CalendarClock} title="Bookings" subtitle="Working hours and how many bookings fit in each hourly slot.">
            <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
              <Input label="Opening time" required type="time" {...field('openingTime')} />
              <Input label="Closing time" required type="time" {...field('closingTime')} />
              <Input
                label="Bookings per hour"
                required
                type="number"
                inputMode="numeric"
                min={NUMBER_LIMITS.bookingSlotCapacity.min}
                max={NUMBER_LIMITS.bookingSlotCapacity.max}
                hint={numberHint('bookingSlotCapacity', 'Slot capacity')}
                {...field('bookingSlotCapacity')}
              />
            </div>
          </Section>

          <Section icon={BellRing} title="Service reminders" subtitle="Used to schedule the next-service reminder when a vehicle is delivered.">
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <Input
                label="Interval (months)"
                required
                type="number"
                inputMode="numeric"
                min={NUMBER_LIMITS.reminderIntervalMonths.min}
                max={NUMBER_LIMITS.reminderIntervalMonths.max}
                hint={numberHint('reminderIntervalMonths', 'Months after delivery')}
                {...field('reminderIntervalMonths')}
              />
              <Input
                label="Interval (km)"
                required
                type="number"
                inputMode="numeric"
                min={NUMBER_LIMITS.reminderIntervalKm.min}
                max={NUMBER_LIMITS.reminderIntervalKm.max}
                step={500}
                hint={numberHint('reminderIntervalKm', 'Kilometres after the delivery odometer reading')}
                {...field('reminderIntervalKm')}
              />
            </div>
          </Section>
        </form>
      )}

      {form && (
        <div
          className="sticky bottom-4 z-20 rounded-2xl border border-slate-200 bg-white/95 px-4 py-3 shadow-lg shadow-slate-900/10 backdrop-blur sm:px-5"
          role="region"
          aria-label="Save settings"
        >
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-sm" aria-live="polite">
              {dirty ? (
                <>
                  <span className="mr-2 inline-block h-2 w-2 rounded-full bg-amber-500 align-middle" aria-hidden />
                  <span className="font-medium text-slate-900">
                    {changedKeys.length} unsaved change{changedKeys.length === 1 ? '' : 's'}
                  </span>
                  <span className="text-slate-500"> · {changedKeys.map((k) => SETTINGS_LABELS[k]).join(', ')}</span>
                </>
              ) : (
                <span className="text-slate-500">All changes saved</span>
              )}
            </p>
            <div className="flex shrink-0 gap-2">
              <Button variant="ghost" icon={RotateCcw} onClick={discard} disabled={!dirty || save.loading}>
                Discard
              </Button>
              <Button type="submit" form="settings-form" icon={Save} loading={save.loading} disabled={!dirty}>
                Save changes
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function Section({
  icon: Icon,
  title,
  subtitle,
  children,
}: {
  icon: typeof Settings;
  title: string;
  subtitle: string;
  children: ReactNode;
}) {
  return (
    <Card
      title={
        <span className="flex items-center gap-2">
          <Icon size={18} className="text-brand-500" aria-hidden />
          {title}
        </span>
      }
      subtitle={subtitle}
    >
      {children}
    </Card>
  );
}
