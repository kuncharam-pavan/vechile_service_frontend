import { useMemo, useState, type FormEvent } from 'react';
import { useSearchParams } from 'react-router-dom';
import { BadgePercent, IndianRupee, Pencil, Percent, Plus, Power, Star, Trash2 } from 'lucide-react';
import {
  Badge,
  Button,
  Card,
  Checkbox,
  DataTable,
  FilterBar,
  IconButton,
  Input,
  Modal,
  PageHeader,
  SearchInput,
  Select,
  Tabs,
  cx,
  useConfirm,
  type Column,
} from '../../components/ui';
import { useAuth } from '../../auth/AuthContext';
import { api } from '../../lib/api';
import { useList, useMutation } from '../../lib/hooks';
import { date, money, num } from '../../lib/format';
import type { DiscountRow, DiscountType, TaxRate } from './types';
import {
  DISCOUNT_STATE_META,
  discountAmount,
  discountLabel,
  discountPayload,
  discountState,
  discountToForm,
  emptyDiscountForm,
  emptyTaxRateForm,
  parseAmount,
  percent,
  taxRatePayload,
  validateDiscountForm,
  validateTaxRateForm,
  type DiscountForm,
  type FormErrors,
  type TaxRateForm,
} from './utils';

type Tab = 'tax' | 'discounts';

export default function PricingPage() {
  const { can } = useAuth();
  const [params, setParams] = useSearchParams();
  const tab: Tab = params.get('tab') === 'discounts' ? 'discounts' : 'tax';
  const canWrite = can('pricing.write');

  return (
    <div className="animate-fade-in space-y-6 p-4 sm:p-6 lg:p-8">
      <PageHeader
        title="Taxes & discounts"
        subtitle="Tax rates applied to invoices and the discount codes staff can offer."
        icon={BadgePercent}
      />
      <Tabs
        tabs={[
          { id: 'tax', label: 'Tax rates' },
          { id: 'discounts', label: 'Discount codes' },
        ]}
        value={tab}
        onChange={(id) => setParams(id === 'discounts' ? { tab: 'discounts' } : {}, { replace: true })}
      />
      {tab === 'tax' ? <TaxRatesPanel canWrite={canWrite} /> : <DiscountsPanel canWrite={canWrite} />}
    </div>
  );
}

/* ───────────────────────── tax rates */

function TaxRatesPanel({ canWrite }: { canWrite: boolean }) {
  const confirm = useConfirm();
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [editing, setEditing] = useState<TaxRate | 'new' | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const { rows, meta, loading, error, reload } = useList<TaxRate>('/tax-rates', { page, limit: 20, search: search || undefined });

  const patch = useMutation((id: string, body: Partial<TaxRate>) => api.patch<TaxRate>(`/tax-rates/${id}`, body), {
    success: (t) => `${t.name} updated`,
    onSuccess: reload,
  });
  const remove = useMutation((id: string) => api.del<{ id: string }>(`/tax-rates/${id}`), {
    success: 'Tax rate deleted',
    onSuccess: reload,
  });

  const run = async (id: string, action: () => Promise<unknown>) => {
    setBusyId(id);
    try {
      await action();
    } finally {
      setBusyId(null);
    }
  };

  const columns: Column<TaxRate>[] = [
    {
      key: 'name',
      header: 'Tax rate',
      render: (t) => (
        <div className="flex items-center gap-2">
          <span className="font-medium text-slate-900">{t.name}</span>
          {t.isDefault && (
            <Badge tone="orange">
              <Star size={11} aria-hidden /> Default
            </Badge>
          )}
        </div>
      ),
    },
    { key: 'rate', header: 'Rate', align: 'right', render: (t) => <span className="font-semibold tabular-nums">{percent(t.rate)}</span> },
    {
      key: 'example',
      header: 'Tax on ₹1,000',
      align: 'right',
      render: (t) => <span className="tabular-nums text-slate-500">{money((1000 * t.rate) / 100)}</span>,
    },
    {
      key: 'isActive',
      header: 'Status',
      render: (t) => <Badge tone={t.isActive ? 'green' : 'gray'}>{t.isActive ? 'Active' : 'Inactive'}</Badge>,
    },
    ...(canWrite
      ? [
          {
            key: 'actions',
            header: '',
            align: 'right' as const,
            render: (t: TaxRate) => (
              <div className="flex items-center justify-end gap-1">
                {t.isActive && !t.isDefault && (
                  <Button
                    size="sm"
                    variant="ghost"
                    icon={Star}
                    loading={busyId === t.id && patch.loading}
                    onClick={() => void run(t.id, () => patch.run(t.id, { isDefault: true }))}
                  >
                    Make default
                  </Button>
                )}
                <IconButton
                  size="sm"
                  icon={Power}
                  label={t.isActive ? `Deactivate ${t.name}` : `Activate ${t.name}`}
                  disabled={busyId === t.id}
                  onClick={async () => {
                    if (t.isActive && t.isDefault) {
                      const ok = await confirm({
                        title: `Deactivate ${t.name}?`,
                        message: 'This is the default rate. New invoices will be generated without tax until another default is chosen.',
                        confirmLabel: 'Deactivate',
                      });
                      if (!ok) return;
                    }
                    await run(t.id, () => patch.run(t.id, { isActive: !t.isActive }));
                  }}
                />
                <IconButton size="sm" icon={Pencil} label={`Edit ${t.name}`} onClick={() => setEditing(t)} />
                <IconButton
                  size="sm"
                  icon={Trash2}
                  label={`Delete ${t.name}`}
                  disabled={busyId === t.id}
                  onClick={async () => {
                    const ok = await confirm({
                      title: `Delete ${t.name}?`,
                      message: 'Existing invoices keep the rate they were billed at. This cannot be undone.',
                      confirmLabel: 'Delete tax rate',
                    });
                    if (ok) await run(t.id, () => remove.run(t.id));
                  }}
                />
              </div>
            ),
          },
        ]
      : []),
  ];

  return (
    <>
      <Card padded={false}>
        <div className="flex flex-col gap-3 border-b border-slate-100 p-4 sm:flex-row sm:items-center sm:justify-between">
          <SearchInput
            value={search}
            onChange={(v) => {
              setSearch(v);
              setPage(1);
            }}
            placeholder="Search tax rates…"
          />
          {canWrite && (
            <Button icon={Plus} onClick={() => setEditing('new')}>
              New tax rate
            </Button>
          )}
        </div>
        <DataTable
          columns={columns}
          rows={rows}
          loading={loading}
          error={error}
          onRetry={reload}
          rowKey={(t) => t.id}
          meta={meta}
          onPageChange={setPage}
          empty={{
            title: search ? 'No tax rates match' : 'No tax rates yet',
            description: search ? 'Try another name.' : 'Add the GST rates you bill at and mark one as the default for new invoices.',
          }}
        />
      </Card>
      <p className="text-xs text-slate-500">
        Only one rate can be the default; it is applied to new invoices unless another rate is chosen. Invoices store the
        percentage itself, so changing or deleting a rate never alters past invoices.
      </p>
      {editing && (
        <TaxRateModal
          rate={editing === 'new' ? null : editing}
          onClose={() => setEditing(null)}
          onSaved={() => {
            setEditing(null);
            reload();
          }}
        />
      )}
    </>
  );
}

function TaxRateModal({ rate, onClose, onSaved }: { rate: TaxRate | null; onClose: () => void; onSaved: () => void }) {
  const [form, setForm] = useState<TaxRateForm>(() =>
    rate ? { name: rate.name, rate: String(rate.rate), isDefault: rate.isDefault, isActive: rate.isActive } : emptyTaxRateForm(),
  );
  const [errors, setErrors] = useState<FormErrors<TaxRateForm>>({});
  const save = useMutation(
    (body: ReturnType<typeof taxRatePayload>) =>
      rate ? api.patch<TaxRate>(`/tax-rates/${rate.id}`, body) : api.post<TaxRate>('/tax-rates', body),
    { success: (t) => `${t.name} saved`, onSuccess: onSaved },
  );
  const set = <K extends keyof TaxRateForm>(key: K, value: TaxRateForm[K]) => setForm((f) => ({ ...f, [key]: value }));

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const next = validateTaxRateForm(form);
    setErrors(next);
    if (Object.keys(next).length) return;
    await save.run(taxRatePayload(form));
  };

  return (
    <Modal
      open
      onClose={onClose}
      title={rate ? `Edit ${rate.name}` : 'New tax rate'}
      size="sm"
      footer={
        <>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" form="tax-rate-form" loading={save.loading}>
            {rate ? 'Save changes' : 'Add tax rate'}
          </Button>
        </>
      }
    >
      <form id="tax-rate-form" onSubmit={submit} className="space-y-4" noValidate>
        <Input label="Name" required maxLength={40} placeholder="GST 18%" value={form.name} error={errors.name} onChange={(e) => set('name', e.target.value)} />
        <Input
          label="Rate (%)"
          required
          type="number"
          inputMode="decimal"
          min={0}
          max={100}
          step={0.01}
          leading={<Percent size={15} />}
          value={form.rate}
          error={errors.rate}
          onChange={(e) => set('rate', e.target.value)}
        />
        <Checkbox
          label="Active"
          description="Inactive rates cannot be chosen on invoices."
          checked={form.isActive}
          onChange={(v) => setForm((f) => ({ ...f, isActive: v, isDefault: v ? f.isDefault : false }))}
        />
        <Checkbox
          label="Default for new invoices"
          description="Replaces the current default rate."
          checked={form.isDefault}
          disabled={!form.isActive}
          onChange={(v) => set('isDefault', v)}
        />
        {errors.isDefault && <p className="text-xs font-medium text-rose-600">{errors.isDefault}</p>}
      </form>
    </Modal>
  );
}

/* ───────────────────────── discounts */

const TYPE_OPTIONS: { value: DiscountType; label: string }[] = [
  { value: 'PERCENT', label: 'Percentage' },
  { value: 'FLAT', label: 'Flat amount' },
];

function DiscountsPanel({ canWrite }: { canWrite: boolean }) {
  const confirm = useConfirm();
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [type, setType] = useState('');
  const [active, setActive] = useState('');
  const [editing, setEditing] = useState<DiscountRow | 'new' | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const { rows, meta, loading, error, reload } = useList<DiscountRow>('/discounts', {
    page,
    limit: 15,
    search: search || undefined,
    type: type || undefined,
    isActive: active || undefined,
  });

  const toggle = useMutation((d: DiscountRow) => api.patch<DiscountRow>(`/discounts/${d.id}`, { isActive: !d.isActive }), {
    success: (d) => `${d.code} ${d.isActive ? 'activated' : 'deactivated'}`,
    onSuccess: reload,
  });
  const remove = useMutation((id: string) => api.del<{ id: string }>(`/discounts/${id}`), {
    success: 'Discount deleted',
    onSuccess: reload,
  });

  const columns = useMemo<Column<DiscountRow>[]>(() => {
    const base: Column<DiscountRow>[] = [
      {
        key: 'code',
        header: 'Code',
        render: (d) => (
          <div>
            <p className="font-mono text-sm font-semibold tracking-wide text-slate-900">{d.code}</p>
            <p className="text-xs text-slate-500">{d.name}</p>
          </div>
        ),
      },
      { key: 'value', header: 'Discount', render: (d) => <span className="text-slate-700">{discountLabel(d)}</span> },
      {
        key: 'validity',
        header: 'Valid',
        render: (d) => (
          <span className="whitespace-nowrap text-sm text-slate-600">
            {d.validFrom || d.validTo
              ? `${d.validFrom ? date(d.validFrom) : 'Any time'} – ${d.validTo ? date(d.validTo) : 'No end'}`
              : 'Always'}
          </span>
        ),
      },
      {
        key: 'usage',
        header: 'Usage',
        render: (d) => {
          const pct = d.usageLimit ? Math.min(100, Math.round((d.usedCount / d.usageLimit) * 100)) : 0;
          return (
            <div className="w-32">
              <p className="text-sm tabular-nums text-slate-700">
                {num(d.usedCount)} {d.usageLimit ? `of ${num(d.usageLimit)}` : 'used'}
              </p>
              {d.usageLimit ? (
                <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-slate-100" aria-hidden>
                  <div className={cx('h-full rounded-full', pct >= 100 ? 'bg-amber-500' : 'bg-brand-500')} style={{ width: `${Math.max(pct, 3)}%` }} />
                </div>
              ) : (
                <p className="text-xs text-slate-400">No limit</p>
              )}
            </div>
          );
        },
      },
      {
        key: 'state',
        header: 'Status',
        render: (d) => {
          const meta = DISCOUNT_STATE_META[discountState(d)];
          return <Badge tone={meta.tone}>{meta.label}</Badge>;
        },
      },
    ];
    if (!canWrite) return base;
    return [
      ...base,
      {
        key: 'actions',
        header: '',
        align: 'right',
        render: (d) => {
          const used = (d._count?.invoices ?? 0) > 0;
          return (
            <div className="flex items-center justify-end gap-1">
              <IconButton
                size="sm"
                icon={Power}
                label={d.isActive ? `Deactivate ${d.code}` : `Activate ${d.code}`}
                disabled={busyId === d.id}
                onClick={async () => {
                  setBusyId(d.id);
                  try {
                    await toggle.run(d);
                  } finally {
                    setBusyId(null);
                  }
                }}
              />
              <IconButton size="sm" icon={Pencil} label={`Edit ${d.code}`} onClick={() => setEditing(d)} />
              <IconButton
                size="sm"
                icon={Trash2}
                label={used ? `${d.code} is on invoices — deactivate it instead` : `Delete ${d.code}`}
                disabled={used || busyId === d.id}
                onClick={async () => {
                  const ok = await confirm({
                    title: `Delete ${d.code}?`,
                    message: 'The code will stop working immediately. This cannot be undone.',
                    confirmLabel: 'Delete discount',
                  });
                  if (!ok) return;
                  setBusyId(d.id);
                  try {
                    await remove.run(d.id);
                  } finally {
                    setBusyId(null);
                  }
                }}
              />
            </div>
          );
        },
      },
    ];
  }, [busyId, canWrite, confirm, remove, toggle]);

  const filtered = Boolean(search || type || active);

  return (
    <>
      <Card padded={false}>
        <div className="flex flex-col gap-3 border-b border-slate-100 p-4 lg:flex-row lg:items-center lg:justify-between">
          <FilterBar>
            <SearchInput
              value={search}
              onChange={(v) => {
                setSearch(v);
                setPage(1);
              }}
              placeholder="Search code or name…"
            />
            <Select
              aria-label="Filter by type"
              placeholder="All types"
              options={TYPE_OPTIONS}
              value={type}
              onChange={(e) => {
                setType(e.target.value);
                setPage(1);
              }}
              className="sm:w-40"
            />
            <Select
              aria-label="Filter by status"
              placeholder="Active & inactive"
              options={[
                { value: 'true', label: 'Active' },
                { value: 'false', label: 'Inactive' },
              ]}
              value={active}
              onChange={(e) => {
                setActive(e.target.value);
                setPage(1);
              }}
              className="sm:w-44"
            />
          </FilterBar>
          {canWrite && (
            <Button icon={Plus} onClick={() => setEditing('new')}>
              New discount code
            </Button>
          )}
        </div>
        <DataTable
          columns={columns}
          rows={rows}
          loading={loading}
          error={error}
          onRetry={reload}
          rowKey={(d) => d.id}
          meta={meta}
          onPageChange={setPage}
          empty={{
            title: filtered ? 'No discount codes match' : 'No discount codes yet',
            description: filtered
              ? 'Try another search, type or status.'
              : 'Create codes for festive offers, loyalty or fleet customers. Staff apply them when generating invoices.',
          }}
        />
      </Card>
      <p className="text-xs text-slate-500">
        A code counts as used when an invoice carrying it is issued. Codes already applied to invoices cannot be deleted —
        deactivate them instead.
      </p>
      {editing && (
        <DiscountModal
          discount={editing === 'new' ? null : editing}
          onClose={() => setEditing(null)}
          onSaved={() => {
            setEditing(null);
            reload();
          }}
        />
      )}
    </>
  );
}

function DiscountModal({ discount, onClose, onSaved }: { discount: DiscountRow | null; onClose: () => void; onSaved: () => void }) {
  const [form, setForm] = useState<DiscountForm>(() => (discount ? discountToForm(discount) : emptyDiscountForm()));
  const [errors, setErrors] = useState<FormErrors<DiscountForm>>({});
  const [sample, setSample] = useState('');
  const save = useMutation(
    (body: Record<string, unknown>) =>
      discount ? api.patch<DiscountRow>(`/discounts/${discount.id}`, body) : api.post<DiscountRow>('/discounts', body),
    { success: (d) => `Discount ${d.code} saved`, onSuccess: onSaved },
  );
  const set = <K extends keyof DiscountForm>(key: K, value: DiscountForm[K]) => setForm((f) => ({ ...f, [key]: value }));

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const next = validateDiscountForm(form, discount?.usedCount ?? 0);
    setErrors(next);
    if (Object.keys(next).length) return;
    await save.run(discountPayload(form, discount ? 'edit' : 'create'));
  };

  const sampleBill = parseAmount(sample);
  const value = parseAmount(form.value);
  const cap = parseAmount(form.maxDiscount);
  const sampleSaving =
    !Number.isNaN(sampleBill) && !Number.isNaN(value)
      ? discountAmount({ type: form.type, value, maxDiscount: form.type === 'PERCENT' && !Number.isNaN(cap) ? cap : null }, sampleBill)
      : null;

  return (
    <Modal
      open
      onClose={onClose}
      title={discount ? `Edit ${discount.code}` : 'New discount code'}
      size="lg"
      footer={
        <>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" form="discount-form" loading={save.loading}>
            {discount ? 'Save changes' : 'Create code'}
          </Button>
        </>
      }
    >
      <form id="discount-form" onSubmit={submit} className="grid grid-cols-1 gap-4 sm:grid-cols-2" noValidate>
        <Input
          label="Code"
          required
          maxLength={20}
          className="font-mono uppercase"
          placeholder="FESTIVE10"
          value={form.code}
          error={errors.code}
          hint="Letters, digits, - and _ (stored in capitals)."
          onChange={(e) => set('code', e.target.value)}
        />
        <Input label="Name" required maxLength={80} placeholder="Festive season offer" value={form.name} error={errors.name} onChange={(e) => set('name', e.target.value)} />

        <fieldset className="sm:col-span-2">
          <legend className="mb-2 text-sm font-medium text-slate-700">Type</legend>
          <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label="Discount type">
            {TYPE_OPTIONS.map((o) => (
              <button
                key={o.value}
                type="button"
                role="radio"
                aria-checked={form.type === o.value}
                onClick={() => set('type', o.value)}
                className={cx(
                  'flex items-center justify-center gap-2 rounded-xl border px-3 py-2.5 text-sm font-medium transition',
                  form.type === o.value ? 'border-brand-300 bg-brand-50 text-brand-700' : 'border-slate-200 text-slate-600 hover:bg-slate-50',
                )}
              >
                {o.value === 'PERCENT' ? <Percent size={16} aria-hidden /> : <IndianRupee size={16} aria-hidden />} {o.label}
              </button>
            ))}
          </div>
        </fieldset>

        <Input
          label={form.type === 'PERCENT' ? 'Percentage off' : 'Amount off (₹)'}
          required
          type="number"
          inputMode="decimal"
          min={0.01}
          max={form.type === 'PERCENT' ? 100 : undefined}
          step={0.01}
          leading={form.type === 'PERCENT' ? <Percent size={15} /> : <IndianRupee size={15} />}
          value={form.value}
          error={errors.value}
          onChange={(e) => set('value', e.target.value)}
        />
        {form.type === 'PERCENT' ? (
          <Input
            label="Maximum discount (₹)"
            type="number"
            inputMode="decimal"
            min={0.01}
            step={0.01}
            leading={<IndianRupee size={15} />}
            value={form.maxDiscount}
            error={errors.maxDiscount}
            hint="Optional cap on the amount taken off."
            onChange={(e) => set('maxDiscount', e.target.value)}
          />
        ) : (
          <div className="hidden sm:block" aria-hidden />
        )}

        <Input label="Valid from" type="date" value={form.validFrom} max={form.validTo || undefined} onChange={(e) => set('validFrom', e.target.value)} />
        <Input label="Valid until" type="date" value={form.validTo} min={form.validFrom || undefined} error={errors.validTo} hint="Inclusive. Leave empty for no end date." onChange={(e) => set('validTo', e.target.value)} />

        <Input
          label="Usage limit"
          type="number"
          min={Math.max(1, discount?.usedCount ?? 0)}
          step={1}
          value={form.usageLimit}
          error={errors.usageLimit}
          hint={discount ? `Used ${num(discount.usedCount)} times so far. Leave empty for unlimited.` : 'Number of issued invoices. Leave empty for unlimited.'}
          onChange={(e) => set('usageLimit', e.target.value)}
        />
        <div className="flex items-end pb-2">
          <Checkbox label="Active" description="Inactive codes are rejected at billing." checked={form.isActive} onChange={(v) => set('isActive', v)} />
        </div>

        <div className="rounded-xl bg-slate-50 p-4 ring-1 ring-slate-200/70 sm:col-span-2">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
            <Input
              aria-label="Sample bill amount"
              type="number"
              inputMode="decimal"
              min={0}
              step={0.01}
              leading={<IndianRupee size={15} />}
              placeholder="Try a bill amount"
              value={sample}
              onChange={(e) => setSample(e.target.value)}
              containerClassName="sm:w-56"
            />
            <p className="text-sm text-slate-600">
              {sampleSaving === null
                ? 'Enter a bill amount to preview what this code takes off.'
                : `Takes ${money(sampleSaving)} off a ${money(sampleBill)} bill (before tax).`}
            </p>
          </div>
        </div>
      </form>
    </Modal>
  );
}
