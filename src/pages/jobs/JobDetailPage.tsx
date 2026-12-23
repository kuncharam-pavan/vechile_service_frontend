import { useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import {
  Ban,
  CarFront,
  CircleAlert,
  ClipboardList,
  ExternalLink,
  KeyRound,
  Lightbulb,
  Mail,
  Phone,
  Printer,
  Receipt,
  ShieldCheck,
  ShieldX,
  UserCheck,
  UserRound,
} from 'lucide-react';
import { useQuery } from '../../lib/hooks';
import { dateTime, money, num, relative, statusTone, titleCase } from '../../lib/format';
import {
  Avatar,
  Badge,
  Button,
  Card,
  EmptyState,
  ErrorState,
  LoadingBlock,
  PageHeader,
  StatusBadge,
  Tabs,
  Timeline,
} from '../../components/ui';
import { PlateBadge } from '../vehicles/components/PlateBadge';
import type { JobCard, ServiceStatus, WorkshopSettings } from './types';
import {
  defaultJobTab,
  deliveryBlockers,
  invoiceBalance,
  jobAbilities,
  manualTransitions,
  nextStepHint,
  overdueLabel,
  STATUS_LABEL,
  transitionLabel,
  type JobTab,
} from './utils';
import { useActor } from './components/useActor';
import { LifecycleStepper } from './components/LifecycleStepper';
import { PriorityBadge } from './components/badges';
import { StatusActionModal } from './components/StatusActionModal';
import { AssignTechnicianModal } from './components/AssignTechnicianModal';
import { CancelJobModal } from './components/CancelJobModal';
import { QualityCheckModal } from './components/QualityCheckModal';
import { GenerateInvoiceModal } from './components/GenerateInvoiceModal';
import { DeliverModal } from './components/DeliverModal';
import { InspectionPanel } from './components/InspectionPanel';
import { JobEstimatesPanel } from './components/JobEstimatesPanel';
import { WorkPanel } from './components/WorkPanel';
import { JobDetailsTab } from './components/JobDetailsTab';
import { FeedbackCard } from './components/FeedbackCard';
import { JobCardPrint } from './components/JobCardPrint';

const TAB_IDS: JobTab[] = ['details', 'inspection', 'estimates', 'work', 'quality'];
const PAGE = 'animate-fade-in space-y-6 p-4 sm:p-6 lg:p-8 print:space-y-0 print:p-0';

export default function JobDetailPage() {
  const { id = '' } = useParams();
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const actor = useActor();
  const { can } = actor;
  const { data: job, loading, error, reload } = useQuery<JobCard>(id ? `/service-orders/${id}` : null);
  const { data: settings } = useQuery<WorkshopSettings>('/settings');
  const [statusTarget, setStatusTarget] = useState<ServiceStatus | null>(null);
  const [assigning, setAssigning] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const [qcOpen, setQcOpen] = useState(false);
  const [invoicing, setInvoicing] = useState(false);
  const [delivering, setDelivering] = useState(false);

  if (loading && !job) {
    return (
      <div className={PAGE}>
        <LoadingBlock label="Loading job card…" />
      </div>
    );
  }
  if (error && !job) {
    return (
      <div className={PAGE}>
        <PageHeader title="Job card" breadcrumbs={[{ label: 'Job cards', to: '/jobs' }, { label: 'Not available' }]} />
        <Card>
          <ErrorState error={error} onRetry={reload} />
        </Card>
      </div>
    );
  }
  if (!job) return null;

  const abilities = jobAbilities(job, actor);
  const transitions = manualTransitions(job);
  const requested = params.get('tab') as JobTab | null;
  const tab: JobTab = requested && TAB_IDS.includes(requested) ? requested : defaultJobTab(job.status);
  const setTab = (t: string) => {
    const next = new URLSearchParams(params);
    next.set('tab', t);
    setParams(next, { replace: true });
  };
  const vehicle = job.vehicle;
  const customer = vehicle?.customer;
  const overdue = overdueLabel(job.promisedAt, job.status);
  const activeInvoice = job.invoice && job.invoice.status !== 'CANCELLED' ? job.invoice : null;
  const blockers = ['COMPLETED', 'READY_FOR_DELIVERY'].includes(job.status) ? deliveryBlockers(job) : [];
  const history = [...(job.statusHistory ?? [])].reverse();
  const workCount = (job.labourLines?.length ?? 0) + (job.partUsages?.length ?? 0);

  return (
    <div className={PAGE}>
      <div className="space-y-6 print:hidden">
        <PageHeader
          title={job.orderNumber}
          subtitle={[vehicle && `${vehicle.registrationNumber} · ${vehicle.brand} ${vehicle.model}`, customer?.name]
            .filter(Boolean)
            .join(' · ')}
          icon={ClipboardList}
          breadcrumbs={[{ label: 'Job cards', to: '/jobs' }, { label: job.orderNumber }]}
          actions={
            <>
              <Button variant="outline" icon={Printer} onClick={() => window.print()}>
                Print job card
              </Button>
              {abilities.cancel && (
                <Button variant="ghost" icon={Ban} className="text-rose-600 hover:bg-rose-50 hover:text-rose-700" onClick={() => setCancelling(true)}>
                  Cancel job
                </Button>
              )}
            </>
          }
        />

        <Card>
          <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
            <div className="space-y-2">
              <div className="flex flex-wrap items-center gap-2">
                <StatusBadge status={job.status} />
                <PriorityBadge priority={job.priority} />
                {overdue && <Badge tone="red">{overdue}</Badge>}
                {job.qcPassed === false && job.status === 'IN_PROGRESS' && <Badge tone="amber">Rework after failed QC</Badge>}
              </div>
              <p className="text-sm text-slate-500">
                Opened {relative(job.createdAt)}
                {job.promisedAt && ` · promised ${dateTime(job.promisedAt)}`}
                {job.mechanic ? ` · ${job.mechanic.name}` : ' · no technician yet'}
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              {abilities.assign && !job.mechanicId && (
                <Button variant="outline" icon={UserCheck} onClick={() => setAssigning(true)}>
                  Assign technician
                </Button>
              )}
              {transitions.map((t) => (
                <Button key={t} variant={t === 'ON_HOLD' ? 'outline' : 'primary'} onClick={() => setStatusTarget(t)}>
                  {transitionLabel(job.status, t)}
                </Button>
              ))}
              {abilities.qualityCheck && (
                <Button icon={ShieldCheck} onClick={() => setQcOpen(true)}>
                  Record quality check
                </Button>
              )}
              {abilities.generateInvoice && (
                <Button icon={Receipt} onClick={() => setInvoicing(true)}>
                  Generate invoice
                </Button>
              )}
              {activeInvoice && can('billing.read') && ['COMPLETED', 'READY_FOR_DELIVERY'].includes(job.status) && (
                <Button variant="outline" icon={ExternalLink} onClick={() => navigate(`/invoices/${activeInvoice.id}`)}>
                  {activeInvoice.status === 'DRAFT' ? 'Issue invoice' : activeInvoice.status === 'PAID' ? 'View invoice' : 'Collect payment'}
                </Button>
              )}
              {abilities.deliver && (
                <Button variant="success" icon={KeyRound} onClick={() => setDelivering(true)}>
                  Deliver vehicle
                </Button>
              )}
            </div>
          </div>
          <div className="mt-6">
            <LifecycleStepper status={job.status} />
          </div>
          <p className="mt-5 flex items-start gap-3 rounded-xl bg-brand-50/70 px-4 py-3 text-sm text-slate-700 ring-1 ring-brand-200/60">
            <Lightbulb className="mt-0.5 h-4 w-4 shrink-0 text-brand-600" aria-hidden />
            <span>
              <span className="font-medium text-slate-900">Next step: </span>
              {nextStepHint(job)}
            </span>
          </p>
        </Card>

        <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
          <div className="min-w-0 space-y-6 xl:col-span-2">
            <Tabs
              value={tab}
              onChange={setTab}
              tabs={[
                { id: 'details', label: 'Details' },
                { id: 'inspection', label: 'Inspection' },
                { id: 'estimates', label: 'Estimates', count: job.estimates?.length ?? 0 },
                { id: 'work', label: 'Labour & parts', count: workCount },
                { id: 'quality', label: 'Quality check' },
              ]}
            />
            <div role="tabpanel" aria-label={tab}>
              {tab === 'details' && (
                <JobDetailsTab job={job} canEditDetails={abilities.editDetails} canEditNotes={abilities.editNotes} onSaved={reload} />
              )}
              {tab === 'inspection' && <InspectionPanel job={job} editable={abilities.inspect} onSaved={reload} />}
              {tab === 'estimates' && (
                <JobEstimatesPanel
                  job={job}
                  canEstimate={abilities.estimate}
                  canDecide={abilities.decideEstimate}
                  onChanged={reload}
                  onOpenInspection={() => setTab('inspection')}
                />
              )}
              {tab === 'work' && <WorkPanel job={job} editable={abilities.work} onChanged={reload} />}
              {tab === 'quality' && (
                <QualityTab
                  job={job}
                  canRecord={abilities.qualityCheck}
                  canSendToQc={transitions.includes('QUALITY_CHECK')}
                  onRecord={() => setQcOpen(true)}
                  onSendToQc={() => setStatusTarget('QUALITY_CHECK')}
                />
              )}
            </div>
          </div>

          <aside className="space-y-6">
            <Card
              title="Vehicle & customer"
              actions={
                vehicle && can('vehicles.read') ? (
                  <Link to={`/vehicles/${vehicle.id}`} className="text-sm font-medium text-brand-600 hover:text-brand-700">
                    History
                  </Link>
                ) : undefined
              }
            >
              {vehicle ? (
                <div className="space-y-4">
                  <div className="flex items-start gap-3">
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-brand-50 text-brand-600">
                      <CarFront className="h-5 w-5" aria-hidden />
                    </span>
                    <div className="min-w-0">
                      <PlateBadge value={vehicle.registrationNumber} />
                      <p className="mt-1.5 font-semibold text-slate-900">
                        {vehicle.brand} {vehicle.model} {vehicle.variant ?? ''}
                      </p>
                      <p className="text-xs text-slate-500">
                        {[vehicle.manufacturingYear, vehicle.fuelType, vehicle.transmission, vehicle.color].filter(Boolean).join(' · ') ||
                          titleCase(vehicle.type)}
                      </p>
                      {vehicle.currentMileage != null && (
                        <p className="text-xs text-slate-500">Recorded mileage {num(vehicle.currentMileage)} km</p>
                      )}
                    </div>
                  </div>
                  {customer && (
                    <div className="border-t border-slate-100 pt-4">
                      <div className="flex items-center gap-3">
                        <Avatar name={customer.name} />
                        <div className="min-w-0">
                          {can('customers.read') ? (
                            <Link to={`/customers/${customer.id}`} className="font-medium text-slate-900 hover:text-brand-600">
                              {customer.name}
                            </Link>
                          ) : (
                            <p className="font-medium text-slate-900">{customer.name}</p>
                          )}
                          {customer.city && <p className="text-xs text-slate-500">{customer.city}</p>}
                        </div>
                      </div>
                      <ul className="mt-3 space-y-1.5 text-sm">
                        {customer.phone && (
                          <li className="flex items-center gap-2 text-slate-700">
                            <Phone className="h-4 w-4 text-slate-400" aria-hidden />
                            <a href={`tel:${customer.phone}`} className="hover:text-brand-600">
                              {customer.phone}
                            </a>
                          </li>
                        )}
                        {customer.email && (
                          <li className="flex items-center gap-2 text-slate-700">
                            <Mail className="h-4 w-4 text-slate-400" aria-hidden />
                            <a href={`mailto:${customer.email}`} className="truncate hover:text-brand-600">
                              {customer.email}
                            </a>
                          </li>
                        )}
                      </ul>
                    </div>
                  )}
                </div>
              ) : (
                <p className="text-sm text-slate-500">Vehicle details unavailable.</p>
              )}
            </Card>

            <Card
              title="Technician"
              actions={
                abilities.assign && job.mechanicId ? (
                  <Button size="sm" variant="outline" icon={UserCheck} onClick={() => setAssigning(true)}>
                    Reassign
                  </Button>
                ) : undefined
              }
            >
              {job.mechanic ? (
                <div className="flex items-center gap-3">
                  <Avatar name={job.mechanic.name} />
                  <div className="min-w-0">
                    <p className="font-medium text-slate-900">{job.mechanic.name}</p>
                    <p className="text-xs text-slate-500">
                      {[job.mechanic.specialization ?? 'General technician', job.mechanic.phone].filter(Boolean).join(' · ')}
                    </p>
                  </div>
                </div>
              ) : (
                <div className="flex items-center justify-between gap-3">
                  <p className="flex items-center gap-2 text-sm text-slate-500">
                    <UserRound className="h-4 w-4" aria-hidden /> Not assigned yet
                  </p>
                  {abilities.assign && (
                    <Button size="sm" icon={UserCheck} onClick={() => setAssigning(true)}>
                      Assign
                    </Button>
                  )}
                </div>
              )}
            </Card>

            <Card title="Billing & delivery">
              <div className="space-y-4">
                {can('billing.read') &&
                  (activeInvoice ? (
                    <div className="space-y-2">
                      <div className="flex items-center justify-between gap-3">
                        <Link to={`/invoices/${activeInvoice.id}`} className="font-mono text-sm font-semibold text-brand-600 hover:underline">
                          {activeInvoice.invoiceNumber}
                        </Link>
                        <StatusBadge status={activeInvoice.status} />
                      </div>
                      <dl className="space-y-1 text-sm">
                        <div className="flex justify-between text-slate-600">
                          <dt>Total</dt>
                          <dd className="tabular-nums text-slate-900">{money(activeInvoice.totalAmount)}</dd>
                        </div>
                        <div className="flex justify-between text-slate-600">
                          <dt>Paid</dt>
                          <dd className="tabular-nums">{money(activeInvoice.amountPaid)}</dd>
                        </div>
                        <div className="flex justify-between font-medium text-slate-900">
                          <dt>Balance</dt>
                          <dd className="tabular-nums">{money(invoiceBalance(activeInvoice))}</dd>
                        </div>
                      </dl>
                    </div>
                  ) : (
                    <div className="space-y-2 text-sm">
                      <div className="flex justify-between text-slate-600">
                        <span>Labour</span>
                        <span className="tabular-nums">{money(job.totals?.labour ?? 0)}</span>
                      </div>
                      <div className="flex justify-between text-slate-600">
                        <span>Parts</span>
                        <span className="tabular-nums">{money(job.totals?.parts ?? 0)}</span>
                      </div>
                      <div className="flex justify-between font-medium text-slate-900">
                        <span>So far (before tax)</span>
                        <span className="tabular-nums">{money(job.totals?.total ?? 0)}</span>
                      </div>
                      {job.estimatedCost != null && (
                        <p className="text-xs text-slate-500">Approved estimate {money(job.estimatedCost)} incl. tax</p>
                      )}
                    </div>
                  ))}
                {abilities.generateInvoice && (
                  <Button className="w-full" icon={Receipt} onClick={() => setInvoicing(true)}>
                    Generate invoice
                  </Button>
                )}
                {blockers.length > 0 && (
                  <ul className="space-y-1.5">
                    {blockers.map((b) => (
                      <li key={b} className="flex items-start gap-2 text-xs text-amber-800">
                        <CircleAlert className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden />
                        {b}
                      </li>
                    ))}
                  </ul>
                )}
                {abilities.deliver && (
                  <Button className="w-full" variant="success" icon={KeyRound} onClick={() => setDelivering(true)}>
                    Deliver vehicle
                  </Button>
                )}
                {job.status === 'DELIVERED' && job.deliveredAt && (
                  <p className="text-sm text-emerald-700">Delivered {dateTime(job.deliveredAt)}</p>
                )}
                {!can('billing.read') && !abilities.deliver && job.status !== 'DELIVERED' && (
                  <p className="text-sm text-slate-500">Billing is handled by the front desk once the work is completed.</p>
                )}
              </div>
            </Card>

            {(job.status === 'DELIVERED' || job.feedback) && (
              <FeedbackCard job={job} canRecord={abilities.recordFeedback} onSaved={reload} />
            )}

            <Card title="Status history">
              {history.length === 0 ? (
                <p className="text-sm text-slate-500">No status changes recorded.</p>
              ) : (
                <Timeline
                  items={history.map((h) => ({
                    id: h.id,
                    title: STATUS_LABEL[h.toStatus] ?? titleCase(h.toStatus),
                    description: [h.note, h.changedBy && `by ${h.changedBy}`].filter(Boolean).join(' · ') || undefined,
                    time: dateTime(h.createdAt),
                    tone: statusTone(h.toStatus),
                  }))}
                />
              )}
            </Card>
          </aside>
        </div>
      </div>

      <JobCardPrint job={job} settings={settings} />

      <StatusActionModal job={statusTarget ? job : null} target={statusTarget} onClose={() => setStatusTarget(null)} onDone={reload} />
      <AssignTechnicianModal job={assigning ? job : null} onClose={() => setAssigning(false)} onDone={reload} />
      <CancelJobModal job={cancelling ? job : null} onClose={() => setCancelling(false)} onDone={reload} />
      <QualityCheckModal job={qcOpen ? job : null} onClose={() => setQcOpen(false)} onDone={reload} />
      <GenerateInvoiceModal
        job={invoicing ? job : null}
        onClose={() => setInvoicing(false)}
        onDone={(inv) => (can('billing.read') ? navigate(`/invoices/${inv.id}`) : reload())}
      />
      <DeliverModal job={delivering ? job : null} onClose={() => setDelivering(false)} onDone={reload} />
    </div>
  );
}

function QualityTab({
  job,
  canRecord,
  canSendToQc,
  onRecord,
  onSendToQc,
}: {
  job: JobCard;
  canRecord: boolean;
  canSendToQc: boolean;
  onRecord: () => void;
  onSendToQc: () => void;
}) {
  return (
    <div className="space-y-6">
      {job.qcAt && (
        <Card title="Latest quality check">
          <div className="flex items-start gap-3">
            {job.qcPassed ? (
              <ShieldCheck className="h-6 w-6 shrink-0 text-emerald-600" aria-hidden />
            ) : (
              <ShieldX className="h-6 w-6 shrink-0 text-rose-600" aria-hidden />
            )}
            <div>
              <p className="font-semibold text-slate-900">{job.qcPassed ? 'Passed' : 'Failed — sent back for rework'}</p>
              <p className="text-sm text-slate-500">{dateTime(job.qcAt)}</p>
              {job.qcNotes && <p className="mt-2 whitespace-pre-line text-sm text-slate-700">{job.qcNotes}</p>}
            </div>
          </div>
        </Card>
      )}
      {job.status === 'QUALITY_CHECK' ? (
        <Card>
          <EmptyState
            illustration="tools"
            title="Ready for quality check"
            description={
              canRecord
                ? 'Verify the work and road-test the vehicle. Passing completes the job; failing sends it back for rework.'
                : 'A service advisor will verify the work and record the result.'
            }
            action={
              canRecord ? (
                <Button icon={ShieldCheck} onClick={onRecord}>
                  Record quality check
                </Button>
              ) : undefined
            }
          />
        </Card>
      ) : !job.qcAt ? (
        <Card>
          <EmptyState
            illustration="tools"
            title="Not at quality check yet"
            description="The quality check happens after the work is finished."
            action={
              canSendToQc ? (
                <Button icon={ShieldCheck} onClick={onSendToQc}>
                  Send to quality check
                </Button>
              ) : undefined
            }
          />
        </Card>
      ) : canSendToQc ? (
        <div className="flex justify-end">
          <Button icon={ShieldCheck} onClick={onSendToQc}>
            Send to quality check again
          </Button>
        </div>
      ) : null}
    </div>
  );
}
