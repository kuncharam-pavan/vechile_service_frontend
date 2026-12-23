import { Building2, Mail, Phone } from 'lucide-react';
import { ResourcePage, type ResourceConfig } from '../../components/resource/ResourcePage';
import { Badge } from '../../components/ui';
import { num } from '../../lib/format';
import type { Supplier } from './types';

const ACTIVE_OPTIONS = [
  { value: 'true', label: 'Active' },
  { value: 'false', label: 'Inactive' },
];

const config: ResourceConfig<Supplier> = {
  title: 'Suppliers',
  subtitle: 'Vendors you purchase spare parts and consumables from.',
  icon: Building2,
  endpoint: '/suppliers',
  readPerm: 'purchases.read',
  writePerm: 'purchases.write',
  deletePerm: 'purchases.write',
  searchPlaceholder: 'Search suppliers…',
  createLabel: 'New supplier',
  emptyTitle: 'No suppliers yet',
  emptyDescription: 'Add the distributors and vendors you buy parts from to start raising purchase orders.',
  filters: [{ key: 'isActive', label: 'Status', options: ACTIVE_OPTIONS }],
  columns: [
    {
      key: 'name',
      header: 'Supplier',
      render: (s) => (
        <div className="min-w-0">
          <p className="font-medium text-slate-900">{s.name}</p>
          {s.contactPerson && <p className="text-xs text-slate-500">{s.contactPerson}</p>}
        </div>
      ),
    },
    {
      key: 'contact',
      header: 'Contact',
      render: (s) => (
        <div className="space-y-0.5 text-sm">
          {s.phone && (
            <a href={`tel:${s.phone}`} className="flex items-center gap-1.5 text-slate-600 hover:text-brand-600" onClick={(e) => e.stopPropagation()}>
              <Phone size={13} aria-hidden /> {s.phone}
            </a>
          )}
          {s.email && (
            <a href={`mailto:${s.email}`} className="flex items-center gap-1.5 text-slate-600 hover:text-brand-600" onClick={(e) => e.stopPropagation()}>
              <Mail size={13} aria-hidden /> {s.email}
            </a>
          )}
          {!s.phone && !s.email && <span className="text-slate-400">—</span>}
        </div>
      ),
    },
    {
      key: 'gstNumber',
      header: 'GSTIN',
      render: (s) => <span className="font-mono text-xs text-slate-600">{s.gstNumber || '—'}</span>,
    },
    {
      key: 'parts',
      header: 'Parts',
      align: 'right',
      render: (s) => <span className="tabular-nums">{num(s._count?.parts ?? 0)}</span>,
    },
    {
      key: 'purchases',
      header: 'Purchase orders',
      align: 'right',
      render: (s) => <span className="tabular-nums">{num(s._count?.purchases ?? 0)}</span>,
    },
    {
      key: 'isActive',
      header: 'Status',
      render: (s) => <Badge tone={s.isActive ? 'green' : 'gray'}>{s.isActive ? 'Active' : 'Inactive'}</Badge>,
    },
  ],
  fields: [
    { name: 'name', label: 'Supplier name', type: 'text', required: true, placeholder: 'Bosch Automotive Distributors' },
    { name: 'contactPerson', label: 'Contact person', type: 'text', placeholder: 'Full name' },
    { name: 'phone', label: 'Phone', type: 'tel', placeholder: '+91 98xxxxxxx' },
    { name: 'email', label: 'Email', type: 'email', placeholder: 'orders@supplier.in' },
    { name: 'gstNumber', label: 'GSTIN', type: 'text', placeholder: '36ABCDE1234F1Z5', hint: '15-character GST identification number.' },
    { name: 'address', label: 'Address', type: 'textarea', span: 2 },
    { name: 'isActive', label: 'Active (can receive new purchase orders)', type: 'checkbox', span: 2 },
  ],
  toForm: (s) => ({
    name: s.name,
    contactPerson: s.contactPerson ?? '',
    phone: s.phone ?? '',
    email: s.email ?? '',
    gstNumber: s.gstNumber ?? '',
    address: s.address ?? '',
    isActive: s.isActive,
  }),
  toPayload: (values, mode) => {
    const text = (v: unknown, transform: (s: string) => string = (s) => s) => {
      const s = typeof v === 'string' ? transform(v.trim()) : '';
      return s || (mode === 'edit' ? null : undefined);
    };
    const payload: Record<string, unknown> = {
      name: typeof values.name === 'string' ? values.name.trim() : values.name,
      contactPerson: text(values.contactPerson),
      phone: text(values.phone),
      email: text(values.email, (s) => s.toLowerCase()),
      gstNumber: text(values.gstNumber, (s) => s.toUpperCase().replace(/\s+/g, '')),
      address: text(values.address),
      isActive: Boolean(values.isActive),
    };
    return Object.fromEntries(Object.entries(payload).filter(([, v]) => v !== undefined));
  },
  // Suppliers with purchase orders must be kept for the audit trail (API answers 409).
  canDelete: (s) => (s._count?.purchases ?? 0) === 0,
};

export default function SuppliersPage() {
  return <ResourcePage config={config} />;
}

