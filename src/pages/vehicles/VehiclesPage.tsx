import { useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { Car, Plus, UserPlus } from 'lucide-react';
import {
  Badge,
  Button,
  Card,
  DataTable,
  FilterBar,
  PageHeader,
  SearchInput,
  Select,
  type Column,
} from '../../components/ui';
import { useAuth } from '../../auth/AuthContext';
import { useList } from '../../lib/hooks';
import { num } from '../../lib/format';
import { DueBadge } from './components/DueBadge';
import { LinkButton } from './components/LinkButton';
import { PlateBadge } from './components/PlateBadge';
import { VehicleFormModal } from './components/VehicleFormModal';
import type { ReminderRow, VehicleRow } from './types';
import { nextServiceByVehicle, vehicleListQuery, vehicleSpecLine, vehicleTitle } from './utils';
import { fuelOptions, vehicleTypeOptions } from './vehicleFields';

const PAGE_SIZE = 20;

export default function VehiclesPage() {
  const navigate = useNavigate();
  const { can } = useAuth();
  const [params, setParams] = useSearchParams();
  const [adding, setAdding] = useState(false);

  const search = params.get('search') ?? '';
  const type = params.get('type') ?? '';
  const fuel = params.get('fuel') ?? '';
  const page = Math.max(1, Number(params.get('page')) || 1);

  const update = (patch: Record<string, string>) => {
    const next = new URLSearchParams(params);
    for (const [key, value] of Object.entries(patch)) {
      if (value) next.set(key, value);
      else next.delete(key);
    }
    if (!('page' in patch)) next.delete('page');
    setParams(next, { replace: true });
  };

  const { rows, meta, loading, error, reload } = useList<VehicleRow>('/vehicles', vehicleListQuery({ search, type, fuel, page }, PAGE_SIZE));

  const canReminders = can('notifications.read');
  const pending = useList<ReminderRow>(canReminders ? '/service-reminders' : null, { reminderStatus: 'PENDING', sortOrder: 'asc', limit: 100 });
  const sent = useList<ReminderRow>(canReminders ? '/service-reminders' : null, { reminderStatus: 'SENT', sortOrder: 'asc', limit: 100 });
  const nextService = useMemo(() => nextServiceByVehicle([...pending.rows, ...sent.rows]), [pending.rows, sent.rows]);

  const canCustomers = can('customers.read');
  const canAdd = can('vehicles.write', 'customers.read');
  const canRegister = can('vehicles.write', 'customers.write');

  const columns: Column<VehicleRow>[] = [
    {
      key: 'vehicle',
      header: 'Vehicle',
      render: (v) => (
        <div className="min-w-0 space-y-1">
          <PlateBadge value={v.registrationNumber} />
          <p className="truncate font-medium text-slate-900">{vehicleTitle(v)}</p>
          <p className="truncate text-xs text-slate-500">{vehicleSpecLine(v) || v.type}</p>
        </div>
      ),
    },
    {
      key: 'owner',
      header: 'Owner',
      render: (v) =>
        v.customer ? (
          <div className="min-w-0">
            {canCustomers ? (
              <Link
                to={`/customers/${v.customer.id}`}
                onClick={(e) => e.stopPropagation()}
                className="font-medium text-slate-800 hover:text-brand-600"
              >
                {v.customer.name}
              </Link>
            ) : (
              <p className="font-medium text-slate-800">{v.customer.name}</p>
            )}
            <p className="text-xs text-slate-500">{v.customer.phone}</p>
          </div>
        ) : (
          <span className="text-slate-400">—</span>
        ),
    },
    {
      key: 'mileage',
      header: 'Odometer',
      align: 'right',
      render: (v) => <span className="whitespace-nowrap tabular-nums text-slate-600">{v.currentMileage != null ? `${num(v.currentMileage)} km` : '—'}</span>,
    },
    {
      key: 'insurance',
      header: 'Insurance',
      render: (v) => <DueBadge value={v.insuranceExpiry} pastWord="Expired" emptyLabel="Not recorded" />,
    },
    ...(canReminders
      ? [
          {
            key: 'service',
            header: 'Next service',
            render: (v: VehicleRow) => {
              const r = nextService.get(v.id);
              if (!r) return <span className="text-xs text-slate-400">Not scheduled</span>;
              if (r.reminderDate) return <DueBadge value={r.reminderDate} soonDays={14} />;
              return r.reminderMileage ? <Badge tone="blue">At {num(r.reminderMileage)} km</Badge> : <Badge tone="blue">Scheduled</Badge>;
            },
          },
        ]
      : []),
    {
      key: 'visits',
      header: 'Visits',
      align: 'right',
      render: (v) => <span className="tabular-nums text-slate-600">{num(v._count?.serviceOrders ?? 0)}</span>,
    },
  ];

  const filtered = Boolean(search || type || fuel);

  return (
    <div className="animate-fade-in space-y-6 p-4 sm:p-6 lg:p-8">
      <PageHeader
        title="Vehicles"
        subtitle="Every vehicle on record with its owner, insurance and service status."
        icon={Car}
        actions={
          <>
            {canRegister && (
              <LinkButton to="/vehicles/register" icon={UserPlus}>
                Register vehicle
              </LinkButton>
            )}
            {canAdd && (
              <Button icon={Plus} onClick={() => setAdding(true)}>
                Add vehicle
              </Button>
            )}
          </>
        }
      />

      <Card padded={false}>
        <div className="border-b border-slate-100 p-4">
          <FilterBar>
            <SearchInput
              value={search}
              onChange={(v) => update({ search: v })}
              placeholder="Search registration, VIN, model or owner…"
              className="sm:w-80"
            />
            <Select
              aria-label="Filter by type"
              placeholder="All types"
              options={vehicleTypeOptions}
              value={type}
              onChange={(e) => update({ type: e.target.value })}
              className="sm:w-40"
            />
            <Select
              aria-label="Filter by fuel"
              placeholder="All fuels"
              options={fuelOptions}
              value={fuel}
              onChange={(e) => update({ fuel: e.target.value })}
              className="sm:w-40"
            />
            {filtered && (
              <Button variant="ghost" size="sm" onClick={() => setParams({}, { replace: true })}>
                Clear filters
              </Button>
            )}
          </FilterBar>
        </div>
        <DataTable
          columns={columns}
          rows={rows}
          loading={loading}
          error={error}
          onRetry={reload}
          rowKey={(v) => v.id}
          onRowClick={(v) => navigate(`/vehicles/${v.id}`)}
          meta={meta}
          onPageChange={(p) => update({ page: p > 1 ? String(p) : '' })}
          empty={{
            title: filtered ? 'No vehicles match' : 'No vehicles yet',
            description: filtered
              ? 'Try another registration number, owner or filter.'
              : 'Register a customer’s vehicle to start booking services and tracking its history.',
            action: !filtered && canRegister ? (
              <LinkButton to="/vehicles/register" icon={UserPlus} variant="primary">
                Register vehicle
              </LinkButton>
            ) : undefined,
          }}
        />
      </Card>

      <VehicleFormModal
        open={adding}
        onClose={() => setAdding(false)}
        onSaved={(v) => {
          setAdding(false);
          navigate(`/vehicles/${v.id}`);
        }}
      />
    </div>
  );
}
