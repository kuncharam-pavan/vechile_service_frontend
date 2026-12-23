import { useMemo } from 'react';
import { Wrench } from 'lucide-react';
import { ResourcePage, type ResourceConfig } from '../../components/resource/ResourcePage';
import { Badge } from '../../components/ui';
import { useOptions } from '../../lib/hooks';
import { money } from '../../lib/format';
import type { LabourRate } from './types';
import { ACTIVE_OPTIONS, RATE_TYPE_OPTIONS, normaliseCode } from './utils';

export default function LabourRatesPage() {
  const { options: categoryOptions } = useOptions('/service-categories', (c: { name: string }) => c.name);

  const config = useMemo<ResourceConfig<LabourRate>>(
    () => ({
      title: 'Labour charges',
      subtitle: 'Standard labour operations used on estimates and job cards.',
      icon: Wrench,
      endpoint: '/labour-rates',
      readPerm: 'catalog.read',
      writePerm: 'catalog.write',
      deletePerm: 'catalog.write',
      searchPlaceholder: 'Search by code or operation…',
      createLabel: 'New labour charge',
      emptyTitle: 'No labour charges yet',
      emptyDescription: 'Define flat-rate operations (e.g. Brake pad replacement) or hourly rates (e.g. Diagnostics).',
      filters: [
        { key: 'categoryId', label: 'Category', options: categoryOptions },
        { key: 'rateType', label: 'Type', options: RATE_TYPE_OPTIONS },
        { key: 'isActive', label: 'Status', options: ACTIVE_OPTIONS },
      ],
      columns: [
        {
          key: 'name',
          header: 'Operation',
          render: (r) => (
            <div className="min-w-0">
              <p className="font-medium text-slate-900">{r.name}</p>
              <p className="font-mono text-xs text-slate-500">{r.code}</p>
            </div>
          ),
        },
        {
          key: 'category',
          header: 'Category',
          render: (r) => <span className="text-slate-600">{r.category?.name ?? 'General'}</span>,
        },
        {
          key: 'rateType',
          header: 'Type',
          render: (r) => <Badge tone={r.rateType === 'HOURLY' ? 'violet' : 'blue'}>{r.rateType === 'HOURLY' ? 'Hourly' : 'Flat'}</Badge>,
        },
        {
          key: 'amount',
          header: 'Rate',
          align: 'right',
          render: (r) => (
            <span className="whitespace-nowrap font-medium tabular-nums text-slate-900">
              {money(r.amount)}
              {r.rateType === 'HOURLY' && <span className="font-normal text-slate-500"> / hr</span>}
            </span>
          ),
        },
        {
          key: 'isActive',
          header: 'Status',
          render: (r) => <Badge tone={r.isActive ? 'green' : 'gray'}>{r.isActive ? 'Active' : 'Inactive'}</Badge>,
        },
      ],
      fields: [
        { name: 'code', label: 'Code', type: 'text', required: true, placeholder: 'LAB-BRAKE-PAD', hint: 'Letters, digits and dashes; stored in capitals.' },
        { name: 'name', label: 'Operation name', type: 'text', required: true, placeholder: 'Brake pad replacement' },
        { name: 'rateType', label: 'Charge type', type: 'select', required: true, options: RATE_TYPE_OPTIONS },
        { name: 'amount', label: 'Amount (₹)', type: 'money', required: true, min: 0, step: 0.01, hint: 'Per hour for hourly rates.' },
        {
          name: 'categoryId',
          label: 'Category',
          type: 'async-select',
          source: { path: '/service-categories', label: (c: { name: string }) => c.name },
          hint: 'Optional — leave empty for general labour.',
        },
        { name: 'description', label: 'Description', type: 'textarea', span: 2 },
        { name: 'isActive', label: 'Active (available on estimates and job cards)', type: 'checkbox', span: 2 },
      ],
      toForm: (r) => ({
        code: r.code,
        name: r.name,
        rateType: r.rateType,
        amount: r.amount,
        categoryId: r.categoryId ?? '',
        description: r.description ?? '',
        isActive: r.isActive,
      }),
      toPayload: (values, mode) => {
        const amount = Number(values.amount);
        const description = typeof values.description === 'string' ? values.description.trim() : '';
        const payload: Record<string, unknown> = {
          code: normaliseCode(values.code),
          name: typeof values.name === 'string' ? values.name.trim() : values.name,
          rateType: values.rateType || 'FLAT',
          amount: Number.isFinite(amount) ? amount : undefined,
          categoryId: values.categoryId ? values.categoryId : mode === 'edit' ? null : undefined,
          description: description || (mode === 'edit' ? null : undefined),
          isActive: Boolean(values.isActive),
        };
        return Object.fromEntries(Object.entries(payload).filter(([, v]) => v !== undefined));
      },
    }),
    [categoryOptions],
  );

  return <ResourcePage config={config} />;
}
