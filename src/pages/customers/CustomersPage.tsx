import { useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { CarFront, Users } from 'lucide-react';
import { ResourcePage, type ResourceConfig } from '../../components/resource/ResourcePage';
import { Avatar, Button } from '../../components/ui';
import { useAuth } from '../../auth/AuthContext';
import { useList } from '../../lib/hooks';
import { date } from '../../lib/format';
import { PlateBadge } from '../vehicles/components/PlateBadge';
import { customerFields, customerToForm } from './customerFields';
import type { CustomerRow } from './types';

export default function CustomersPage() {
  const navigate = useNavigate();
  const { can } = useAuth();

  // City filter options come from the customers on record (first 100).
  const { rows: sample } = useList<CustomerRow>('/customers', { limit: 100 });
  const cityOptions = useMemo(() => {
    const cities = new Map<string, string>();
    for (const c of sample) {
      const city = c.city?.trim();
      if (city) cities.set(city.toLowerCase(), city);
    }
    return [...cities.values()].sort((a, b) => a.localeCompare(b)).map((c) => ({ value: c, label: c }));
  }, [sample]);

  const config: ResourceConfig<CustomerRow> = {
    title: 'Customers',
    subtitle: 'Everyone who brings a vehicle to the workshop',
    icon: Users,
    endpoint: '/customers',
    readPerm: 'customers.read',
    writePerm: 'customers.write',
    deletePerm: 'customers.delete',
    searchPlaceholder: 'Search name, phone, email or registration number',
    filters: cityOptions.length > 0 ? [{ key: 'city', label: 'City', options: cityOptions }] : [],
    columns: [
      {
        key: 'name',
        header: 'Customer',
        render: (c) => (
          <div className="flex items-center gap-3">
            <Avatar name={c.name} size="sm" />
            <div className="min-w-0">
              <p className="truncate font-medium text-slate-900">{c.name}</p>
              <p className="truncate text-xs text-slate-500">{c.email}</p>
            </div>
          </div>
        ),
      },
      { key: 'phone', header: 'Phone', render: (c) => <span className="tabular-nums">{c.phone}</span> },
      { key: 'city', header: 'City', render: (c) => c.city || <span className="text-slate-400">—</span> },
      {
        key: 'vehicles',
        header: 'Vehicles',
        render: (c) =>
          c.vehicles && c.vehicles.length > 0 ? (
            <div className="flex max-w-xs flex-wrap gap-1.5">
              {c.vehicles.slice(0, 3).map((v) => (
                <span key={v.id} title={`${v.brand} ${v.model}`}>
                  <PlateBadge value={v.registrationNumber} />
                </span>
              ))}
              {c.vehicles.length > 3 && <span className="text-xs text-slate-500">+{c.vehicles.length - 3}</span>}
            </div>
          ) : (
            <span className="text-xs text-slate-400">No vehicles</span>
          ),
      },
      {
        key: 'bookings',
        header: 'Bookings',
        align: 'right',
        render: (c) => <span className="tabular-nums">{c._count?.bookings ?? 0}</span>,
      },
      { key: 'createdAt', header: 'Customer since', render: (c) => date(c.createdAt) },
    ],
    fields: customerFields,
    toForm: (c) => customerToForm(c),
    rowLink: (c) => `/customers/${c.id}`,
    createLabel: 'Add customer',
    emptyTitle: 'No customers yet',
    emptyDescription: 'Register a vehicle or add a customer to get started.',
    headerActions:
      can('vehicles.write') && can('customers.write') ? (
        <Button variant="outline" icon={CarFront} onClick={() => navigate('/vehicles/register')}>
          Register vehicle
        </Button>
      ) : undefined,
  };

  return <ResourcePage config={config} />;
}
