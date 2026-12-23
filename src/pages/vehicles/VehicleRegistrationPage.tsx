import { useState, type ReactNode } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { ArrowLeft, ArrowRight, Car, Check, ClipboardCheck, FileText, UserPlus, UserRound, Users } from 'lucide-react';
import {
  Button,
  Card,
  DescriptionList,
  EmptyState,
  LoadingBlock,
  PageHeader,
  cx,
} from '../../components/ui';
import { CarIllustration } from '../../components/illustrations';
import { useAuth } from '../../auth/AuthContext';
import { ApiError, api } from '../../lib/api';
import { useMutation, useQuery } from '../../lib/hooks';
import { date, num } from '../../lib/format';
import { CustomerPicker } from '../customers/components/CustomerPicker';
import type { CustomerRow } from '../customers/types';
import { LinkButton } from './components/LinkButton';
import { PlateBadge } from './components/PlateBadge';
import { OwnerFields, RegistrationFields, VehicleDetailsFields } from './components/VehicleFormFields';
import type { SavedVehicle } from './types';
import { conflictField, vehicleSpecLine, vehicleTitle } from './utils';
import {
  buildRegisterPayload,
  emptyOwner,
  emptyRegistration,
  emptyVehicle,
  hasErrors,
  normalisePhone,
  normaliseReg,
  validateOwner,
  validateRegistration,
  validateVehicle,
  type FormErrors,
  type OwnerForm,
  type RegistrationForm,
  type VehicleForm,
} from './validation';
import { vehicleTypeLabel } from './vehicleFields';

type StepId = 'owner' | 'vehicle' | 'registration' | 'review';

const STEPS: { id: StepId; label: string; icon: typeof Users }[] = [
  { id: 'owner', label: 'Owner', icon: Users },
  { id: 'vehicle', label: 'Vehicle', icon: Car },
  { id: 'registration', label: 'Registration', icon: FileText },
  { id: 'review', label: 'Review', icon: ClipboardCheck },
];

export default function VehicleRegistrationPage() {
  const { can } = useAuth();
  const canRegister = can('vehicles.write', 'customers.write');

  return (
    <div className="animate-fade-in space-y-6 p-4 sm:p-6 lg:p-8">
      <PageHeader
        title="Register vehicle"
        subtitle="Add a vehicle with a new or existing customer in one go."
        icon={UserPlus}
        breadcrumbs={[{ label: 'Vehicles', to: '/vehicles' }, { label: 'Register' }]}
      />
      {canRegister ? (
        <RegistrationWizard />
      ) : (
        <Card>
          <EmptyState
            illustration="car"
            title="Registration needs customer access"
            description="Registering creates or links a customer record, which your role cannot change. You can still add a vehicle for an existing customer from the vehicles list."
            action={
              <LinkButton to="/vehicles" icon={Car}>
                Go to vehicles
              </LinkButton>
            }
          />
        </Card>
      )}
    </div>
  );
}

function RegistrationWizard() {
  const navigate = useNavigate();
  const { can } = useAuth();
  const [params] = useSearchParams();
  const canPick = can('customers.read');
  const presetId = canPick ? params.get('customerId') : null;
  const preset = useQuery<CustomerRow>(presetId ? `/customers/${presetId}` : null);

  const [step, setStep] = useState<StepId>('owner');
  const [reached, setReached] = useState(0);
  const [mode, setMode] = useState<'existing' | 'new'>(canPick ? 'existing' : 'new');
  const [picked, setPicked] = useState<CustomerRow | null | undefined>(undefined);
  const [owner, setOwner] = useState<OwnerForm>(emptyOwner);
  const [details, setDetails] = useState<VehicleForm>(emptyVehicle);
  const [registration, setRegistration] = useState<RegistrationForm>(emptyRegistration);
  const [ownerErrors, setOwnerErrors] = useState<FormErrors<OwnerForm>>({});
  const [pickError, setPickError] = useState<string>();
  const [detailErrors, setDetailErrors] = useState<FormErrors<VehicleForm>>({});
  const [regErrors, setRegErrors] = useState<FormErrors<RegistrationForm>>({});

  const existing = picked !== undefined ? picked : (preset.data ?? null);
  const stepIndex = STEPS.findIndex((s) => s.id === step);

  const goTo = (id: StepId) => {
    const index = STEPS.findIndex((s) => s.id === id);
    setStep(id);
    setReached((r) => Math.max(r, index));
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const register = useMutation(
    async (body: ReturnType<typeof buildRegisterPayload>) => {
      try {
        return await api.post<SavedVehicle>('/vehicles/register', body);
      } catch (err) {
        if (err instanceof ApiError && err.status === 409) {
          const field = conflictField(err.message);
          if (field === 'registrationNumber' || field === 'vin') {
            setRegErrors((e) => ({ ...e, [field]: err.message }));
            goTo('registration');
          } else if (field === 'phone' || field === 'email') {
            setOwnerErrors((e) => ({ ...e, [field]: err.message }));
            goTo('owner');
          }
        }
        throw err;
      }
    },
    {
      success: (v) => `${v.registrationNumber} registered${v.customer ? ` for ${v.customer.name}` : ''}`,
      onSuccess: (v) => navigate(`/vehicles/${v.id}`),
    },
  );

  const validateStep = (id: StepId): boolean => {
    if (id === 'owner') {
      if (mode === 'existing') {
        const error = existing ? undefined : 'Choose a customer, or switch to “New customer”';
        setPickError(error);
        return !error;
      }
      const errors = validateOwner(owner);
      setOwnerErrors(errors);
      return !hasErrors(errors);
    }
    if (id === 'vehicle') {
      const errors = validateVehicle(details);
      setDetailErrors(errors);
      return !hasErrors(errors);
    }
    if (id === 'registration') {
      const errors = validateRegistration(registration);
      setRegErrors(errors);
      return !hasErrors(errors);
    }
    return true;
  };

  const next = () => {
    if (!validateStep(step)) return;
    goTo(STEPS[stepIndex + 1].id);
  };

  const submit = async () => {
    for (const s of ['owner', 'vehicle', 'registration'] as const) {
      if (!validateStep(s)) {
        goTo(s);
        return;
      }
    }
    const selection = mode === 'existing' && existing ? { mode: 'existing' as const, customerId: existing.id } : { mode: 'new' as const, data: owner };
    await register.run(buildRegisterPayload(selection, details, registration));
  };

  const setOwnerField = <K extends keyof OwnerForm>(key: K, value: OwnerForm[K]) => setOwner((f) => ({ ...f, [key]: value }));
  const setDetail = <K extends keyof VehicleForm>(key: K, value: VehicleForm[K]) => setDetails((f) => ({ ...f, [key]: value }));
  const setReg = <K extends keyof RegistrationForm>(key: K, value: RegistrationForm[K]) => setRegistration((f) => ({ ...f, [key]: value }));

  const ownerName = mode === 'existing' ? existing?.name : owner.name.trim();

  return (
    <div className="grid grid-cols-1 gap-6 xl:grid-cols-[1fr_320px]">
      <div className="space-y-6">
        <nav aria-label="Registration steps">
          <ol className="grid grid-cols-4 gap-2">
            {STEPS.map((s, index) => {
              const done = index < stepIndex;
              const current = s.id === step;
              const reachable = index <= reached && !register.loading;
              return (
                <li key={s.id}>
                  <button
                    type="button"
                    disabled={!reachable}
                    aria-current={current ? 'step' : undefined}
                    onClick={() => goTo(s.id)}
                    className={cx(
                      'flex w-full flex-col items-center gap-2 rounded-xl px-2 py-3 text-xs font-medium transition sm:flex-row sm:justify-center sm:text-sm',
                      current ? 'bg-brand-50 text-brand-700 ring-1 ring-brand-200' : done ? 'text-slate-700 hover:bg-slate-100' : 'text-slate-400',
                      reachable && !current && 'cursor-pointer',
                    )}
                  >
                    <span
                      className={cx(
                        'flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-semibold',
                        current ? 'bg-brand-500 text-white' : done ? 'bg-emerald-500 text-white' : 'bg-slate-100 text-slate-500',
                      )}
                    >
                      {done ? <Check size={14} aria-hidden /> : index + 1}
                    </span>
                    {s.label}
                  </button>
                </li>
              );
            })}
          </ol>
        </nav>

        <Card>
          {step === 'owner' && (
            <StepSection title="Who owns the vehicle?" description="Pick an existing customer or create a new one with the vehicle.">
              <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label="Owner">
                <ModeButton active={mode === 'existing'} disabled={!canPick} icon={UserRound} onClick={() => setMode('existing')}>
                  Existing customer
                </ModeButton>
                <ModeButton active={mode === 'new'} icon={UserPlus} onClick={() => setMode('new')}>
                  New customer
                </ModeButton>
              </div>
              {mode === 'existing' ? (
                preset.loading && picked === undefined ? (
                  <LoadingBlock label="Loading customer…" />
                ) : (
                  <>
                    {preset.error && picked === undefined && (
                      <p className="text-sm text-amber-700">The linked customer could not be loaded ({preset.error.message}). Search for them below.</p>
                    )}
                    <CustomerPicker
                      value={existing}
                      onChange={(c) => {
                        setPicked(c);
                        setPickError(undefined);
                      }}
                      error={pickError}
                    />
                  </>
                )
              ) : (
                <OwnerFields value={owner} errors={ownerErrors} set={setOwnerField} />
              )}
            </StepSection>
          )}
          {step === 'vehicle' && (
            <StepSection title="Vehicle details" description="Make, model and the odometer reading at registration.">
              <VehicleDetailsFields value={details} errors={detailErrors} set={setDetail} />
            </StepSection>
          )}
          {step === 'registration' && (
            <StepSection title="Registration & insurance" description="The registration number must be unique. Insurance expiry drives renewal alerts.">
              <RegistrationFields value={registration} errors={regErrors} set={setReg} />
            </StepSection>
          )}
          {step === 'review' && (
            <StepSection title="Review and register" description="Check the details below. You can go back to any step to change them.">
              <ReviewBlock title="Owner" onEdit={() => goTo('owner')}>
                <DescriptionList
                  columns={2}
                  items={
                    mode === 'existing' && existing
                      ? [
                          { label: 'Customer', value: `${existing.name} (existing)` },
                          { label: 'Phone', value: existing.phone },
                          { label: 'Email', value: existing.email },
                          { label: 'City', value: existing.city || '—' },
                        ]
                      : [
                          { label: 'Customer', value: `${owner.name.trim()} (new)` },
                          { label: 'Phone', value: normalisePhone(owner.phone) },
                          { label: 'Email', value: owner.email.trim().toLowerCase() },
                          { label: 'City', value: owner.city.trim() || '—' },
                        ]
                  }
                />
              </ReviewBlock>
              <ReviewBlock title="Vehicle" onEdit={() => goTo('vehicle')}>
                <DescriptionList
                  columns={2}
                  items={[
                    { label: 'Type', value: vehicleTypeLabel(details.type) },
                    { label: 'Make & model', value: vehicleTitle({ brand: details.brand.trim(), model: details.model.trim(), variant: details.variant.trim() }) },
                    { label: 'Specs', value: vehicleSpecLine({ manufacturingYear: details.manufacturingYear ? Number(details.manufacturingYear) : null, fuelType: details.fuelType, transmission: details.transmission, color: details.color.trim() }) || '—' },
                    { label: 'Odometer', value: details.currentMileage ? `${num(Number(details.currentMileage))} km` : '—' },
                  ]}
                />
              </ReviewBlock>
              <ReviewBlock title="Registration" onEdit={() => goTo('registration')}>
                <DescriptionList
                  columns={2}
                  items={[
                    { label: 'Registration no.', value: <PlateBadge value={normaliseReg(registration.registrationNumber)} /> },
                    { label: 'VIN', value: registration.vin || '—' },
                    { label: 'Engine no.', value: registration.engineNumber.trim().toUpperCase() || '—' },
                    { label: 'Registered', value: registration.registrationDate ? date(registration.registrationDate) : '—' },
                    { label: 'Insurer', value: registration.insuranceProvider.trim() || '—' },
                    { label: 'Insurance until', value: registration.insuranceExpiry ? date(registration.insuranceExpiry) : '—' },
                  ]}
                />
              </ReviewBlock>
            </StepSection>
          )}

          <div className="mt-6 flex flex-col-reverse gap-2 border-t border-slate-100 pt-4 sm:flex-row sm:justify-between">
            {stepIndex > 0 ? (
              <Button variant="outline" icon={ArrowLeft} onClick={() => goTo(STEPS[stepIndex - 1].id)} disabled={register.loading}>
                Back
              </Button>
            ) : (
              <LinkButton to="/vehicles">Cancel</LinkButton>
            )}
            {step === 'review' ? (
              <Button icon={Check} onClick={submit} loading={register.loading}>
                Register vehicle
              </Button>
            ) : (
              <Button onClick={next}>
                Continue <ArrowRight size={16} aria-hidden />
              </Button>
            )}
          </div>
        </Card>
      </div>

      <aside className="hidden xl:block">
        <Card className="sticky top-6 overflow-hidden" padded={false}>
          <div className="bg-gradient-to-br from-slate-900 to-slate-700 p-6">
            <CarIllustration className="mx-auto h-28 w-auto" paint="brand" />
          </div>
          <div className="space-y-3 p-5 text-sm">
            <div>
              {registration.registrationNumber ? (
                <PlateBadge value={normaliseReg(registration.registrationNumber)} size="lg" />
              ) : (
                <p className="text-slate-400">Registration number</p>
              )}
            </div>
            <p className="font-semibold text-slate-900">
              {vehicleTitle({ brand: details.brand.trim(), model: details.model.trim(), variant: details.variant.trim() }) || 'Make and model'}
            </p>
            <p className="text-slate-500">{vehicleTypeLabel(details.type)}</p>
            <p className="flex items-center gap-2 text-slate-600">
              <UserRound size={14} aria-hidden /> {ownerName || 'Owner not chosen yet'}
            </p>
          </div>
        </Card>
      </aside>
    </div>
  );
}

function StepSection({ title, description, children }: { title: string; description: string; children: ReactNode }) {
  return (
    <section className="space-y-5" aria-label={title}>
      <div>
        <h2 className="text-lg font-semibold text-slate-900">{title}</h2>
        <p className="text-sm text-slate-500">{description}</p>
      </div>
      {children}
    </section>
  );
}

function ModeButton({
  active,
  disabled,
  icon: Icon,
  onClick,
  children,
}: {
  active: boolean;
  disabled?: boolean;
  icon: typeof Users;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      role="radio"
      aria-checked={active}
      disabled={disabled}
      onClick={onClick}
      className={cx(
        'flex items-center justify-center gap-2 rounded-xl border px-3 py-3 text-sm font-medium transition disabled:cursor-not-allowed disabled:opacity-50',
        active ? 'border-brand-300 bg-brand-50 text-brand-700' : 'border-slate-200 text-slate-600 hover:bg-slate-50',
      )}
    >
      <Icon size={16} aria-hidden /> {children}
    </button>
  );
}

function ReviewBlock({ title, onEdit, children }: { title: string; onEdit: () => void; children: ReactNode }) {
  return (
    <div className="rounded-xl border border-slate-200 p-4">
      <div className="mb-3 flex items-center justify-between">
        <h3 className="text-sm font-semibold text-slate-900">{title}</h3>
        <Button variant="ghost" size="sm" onClick={onEdit}>
          Change
        </Button>
      </div>
      {children}
    </div>
  );
}
