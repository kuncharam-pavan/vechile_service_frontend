import { Layers } from 'lucide-react';
import { Photo, categoryPhoto } from '../../components/media/photos';
import { ResourcePage, type ResourceConfig } from '../../components/resource/ResourcePage';
import { Badge } from '../../components/ui';
import { num } from '../../lib/format';
import type { ServiceCategory } from './types';
import { ACTIVE_OPTIONS } from './utils';

const config: ResourceConfig<ServiceCategory> = {
  title: 'Service categories',
  subtitle: 'Group your service packages and labour charges by type of work.',
  icon: Layers,
  endpoint: '/service-categories',
  readPerm: 'catalog.read',
  writePerm: 'catalog.write',
  deletePerm: 'catalog.write',
  searchPlaceholder: 'Search categories…',
  createLabel: 'New category',
  emptyTitle: 'No service categories yet',
  emptyDescription:
    'Create categories such as Periodic Maintenance, Brakes or Air Conditioning to organise your service menu.',
  filters: [{ key: 'isActive', label: 'Status', options: ACTIVE_OPTIONS }],
  columns: [
    {
      key: 'name',
      header: 'Category',
      render: (c) => (
        <div className="flex min-w-0 items-center gap-3">
          <Photo
            src={categoryPhoto(c.name)}
            alt=""
            className="h-10 w-14 shrink-0 overflow-hidden rounded-lg object-cover ring-1 ring-slate-200"
          />
          <div className="min-w-0">
            <p className="font-medium text-slate-900">{c.name}</p>
            {c.description && <p className="max-w-md truncate text-xs text-slate-500">{c.description}</p>}
          </div>
        </div>
      ),
    },
    {
      key: 'packages',
      header: 'Packages',
      align: 'right',
      render: (c) => <span className="tabular-nums">{num(c._count?.packages ?? 0)}</span>,
    },
    {
      key: 'isActive',
      header: 'Status',
      render: (c) => <Badge tone={c.isActive ? 'green' : 'gray'}>{c.isActive ? 'Active' : 'Inactive'}</Badge>,
    },
  ],
  fields: [
    { name: 'name', label: 'Name', type: 'text', required: true, placeholder: 'e.g. Periodic Maintenance', span: 2 },
    { name: 'description', label: 'Description', type: 'textarea', span: 2, placeholder: 'What kind of work belongs here?' },
    { name: 'isActive', label: 'Active (available for new packages and labour charges)', type: 'checkbox', span: 2 },
  ],
  toForm: (c) => ({ name: c.name, description: c.description ?? '', isActive: c.isActive }),
  // Categories that still own packages cannot be removed (the API answers 409).
  canDelete: (c) => (c._count?.packages ?? 0) === 0,
};

export default function CategoriesPage() {
  return <ResourcePage config={config} />;
}
