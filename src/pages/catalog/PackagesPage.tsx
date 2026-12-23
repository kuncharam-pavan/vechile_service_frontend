import { useMemo } from 'react';
import { PackageCheck } from 'lucide-react';
import { ResourcePage, type ResourceConfig } from '../../components/resource/ResourcePage';
import { Badge } from '../../components/ui';
import { useOptions } from '../../lib/hooks';
import { money } from '../../lib/format';
import type { ServicePackage } from './types';
import { ACTIVE_OPTIONS, formatKm, formatMinutes, normaliseCode } from './utils';

export default function PackagesPage() {
  const { options: categoryOptions } = useOptions('/service-categories', (c: { name: string }) => c.name);

  const config = useMemo<ResourceConfig<ServicePackage>>(
    () => ({
      title: 'Service packages',
      subtitle: 'Fixed-price service menu offered at booking and on estimates.',
      icon: PackageCheck,
      endpoint: '/service-packages',
      readPerm: 'catalog.read',
      writePerm: 'catalog.write',
      deletePerm: 'catalog.write',
      searchPlaceholder: 'Search by code or name…',
      createLabel: 'New package',
      emptyTitle: 'No service packages yet',
      emptyDescription: 'Add packages like General Service, AC Service or Wheel Alignment so advisors can quote them quickly.',
      filters: [
        { key: 'categoryId', label: 'Category', options: categoryOptions },
        { key: 'isActive', label: 'Status', options: ACTIVE_OPTIONS },
      ],
      columns: [
        {
          key: 'name',
          header: 'Package',
          render: (p) => (
            <div className="min-w-0">
              <p className="font-medium text-slate-900">{p.name}</p>
              <p className="font-mono text-xs text-slate-500">{p.code}</p>
            </div>
          ),
        },
        {
          key: 'category',
          header: 'Category',
          render: (p) => <span className="text-slate-600">{p.category?.name ?? '—'}</span>,
        },
        {
          key: 'inclusions',
          header: 'Includes',
          render: (p) =>
            p.inclusions.length === 0 ? (
              <span className="text-slate-400">—</span>
            ) : (
              <div className="flex max-w-xs flex-wrap gap-1">
                {p.inclusions.slice(0, 3).map((item) => (
                  <span key={item} className="rounded-md bg-slate-100 px-1.5 py-0.5 text-xs text-slate-600">
                    {item}
                  </span>
                ))}
                {p.inclusions.length > 3 && (
                  <span className="text-xs text-slate-500">+{p.inclusions.length - 3} more</span>
                )}
              </div>
            ),
        },
        {
          key: 'estimatedMinutes',
          header: 'Duration',
          render: (p) => <span className="whitespace-nowrap text-slate-600">{formatMinutes(p.estimatedMinutes)}</span>,
        },
        {
          key: 'recommendedEveryKm',
          header: 'Interval',
          render: (p) => <span className="whitespace-nowrap text-slate-600">{formatKm(p.recommendedEveryKm)}</span>,
        },
        {
          key: 'labourCharge',
          header: 'Labour charge',
          align: 'right',
          render: (p) => <span className="font-medium tabular-nums text-slate-900">{money(p.labourCharge)}</span>,
        },
        {
          key: 'isActive',
          header: 'Status',
          render: (p) => <Badge tone={p.isActive ? 'green' : 'gray'}>{p.isActive ? 'Active' : 'Inactive'}</Badge>,
        },
      ],
      fields: [
        { name: 'code', label: 'Package code', type: 'text', required: true, placeholder: 'GEN-SVC', hint: 'Letters, digits and dashes; stored in capitals.' },
        { name: 'name', label: 'Name', type: 'text', required: true, placeholder: 'General Service' },
        {
          name: 'categoryId',
          label: 'Category',
          type: 'async-select',
          required: true,
          source: { path: '/service-categories', label: (c: { name: string }) => c.name },
        },
        { name: 'labourCharge', label: 'Labour charge (₹)', type: 'money', required: true, min: 0, step: 0.01 },
        { name: 'estimatedMinutes', label: 'Estimated duration (minutes)', type: 'number', min: 5, step: 5, placeholder: '60' },
        { name: 'recommendedEveryKm', label: 'Recommended every (km)', type: 'number', min: 0, step: 500, placeholder: '10000' },
        {
          name: 'inclusions',
          label: 'Inclusions',
          type: 'tags',
          span: 2,
          placeholder: 'Type an item and press Enter',
          hint: 'Checklist shown to customers on estimates, e.g. "Engine oil replacement".',
        },
        { name: 'description', label: 'Description', type: 'textarea', span: 2 },
        { name: 'isActive', label: 'Active (offered for new bookings and estimates)', type: 'checkbox', span: 2 },
      ],
      toForm: (p) => ({
        code: p.code,
        name: p.name,
        categoryId: p.categoryId,
        labourCharge: p.labourCharge,
        estimatedMinutes: p.estimatedMinutes,
        recommendedEveryKm: p.recommendedEveryKm ?? '',
        inclusions: p.inclusions,
        description: p.description ?? '',
        isActive: p.isActive,
      }),
      toPayload: (values, mode) => {
        const payload: Record<string, unknown> = {
          code: normaliseCode(values.code),
          name: typeof values.name === 'string' ? values.name.trim() : values.name,
          categoryId: values.categoryId || undefined,
          labourCharge: toNumber(values.labourCharge),
          estimatedMinutes: toNumber(values.estimatedMinutes),
          recommendedEveryKm: toNumber(values.recommendedEveryKm),
          inclusions: Array.isArray(values.inclusions) ? values.inclusions : [],
          description: textOrNull(values.description, mode),
          isActive: Boolean(values.isActive),
        };
        return stripUndefined(payload);
      },
    }),
    [categoryOptions],
  );

  return <ResourcePage config={config} />;
}

function toNumber(v: unknown): number | undefined {
  if (v === '' || v === null || v === undefined) return undefined;
  const n = Number(v);
  return Number.isFinite(n) ? n : undefined;
}

function textOrNull(v: unknown, mode: 'create' | 'edit'): string | null | undefined {
  const s = typeof v === 'string' ? v.trim() : '';
  if (s) return s;
  return mode === 'edit' ? null : undefined;
}

function stripUndefined(obj: Record<string, unknown>) {
  return Object.fromEntries(Object.entries(obj).filter(([, v]) => v !== undefined));
}
