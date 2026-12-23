import { lazy, Suspense, type ComponentType, type LazyExoticComponent, type ReactNode } from 'react';
import { BrowserRouter, Navigate, Outlet, Route, Routes } from 'react-router-dom';
import { AuthProvider, useAuth } from './auth/AuthContext';
import { RedirectIfAuthed, RequireAuth } from './auth/guards';
import { ConfirmProvider, ToastProvider } from './components/ui';
import { AppLayout, Page } from './components/layout/AppLayout';
import { ErrorBoundary } from './components/layout/ErrorBoundary';
import { homePath } from './components/layout/navUtils';
import type { Permission } from './lib/types';

type LazyPage = LazyExoticComponent<ComponentType>;

// Public screens
const LoginPage = lazy(() => import('./pages/auth/LoginPage'));
const SignupPage = lazy(() => import('./pages/auth/SignupPage'));
const ForgotPasswordPage = lazy(() => import('./pages/auth/ForgotPasswordPage'));
const ResetPasswordPage = lazy(() => import('./pages/auth/ResetPasswordPage'));

// Signed-in screens (docs/FRONTEND_FOUNDATION.md route table)
const DashboardPage = lazy(() => import('./pages/dashboard/DashboardPage'));
const ProfilePage = lazy(() => import('./pages/ProfilePage'));
const NotFoundPage = lazy(() => import('./pages/NotFoundPage'));
const BookingsPage = lazy(() => import('./pages/bookings/BookingsPage'));
const JobsPage = lazy(() => import('./pages/jobs/JobsPage'));
const ProgressBoardPage = lazy(() => import('./pages/jobs/ProgressBoardPage'));
const AssignmentPage = lazy(() => import('./pages/jobs/AssignmentPage'));
const JobDetailPage = lazy(() => import('./pages/jobs/JobDetailPage'));
const InspectionsPage = lazy(() => import('./pages/jobs/InspectionsPage'));
const EstimatesPage = lazy(() => import('./pages/estimates/EstimatesPage'));
const EstimateDetailPage = lazy(() => import('./pages/estimates/EstimateDetailPage'));
const ApprovalsPage = lazy(() => import('./pages/estimates/ApprovalsPage'));
const CategoriesPage = lazy(() => import('./pages/catalog/CategoriesPage'));
const PackagesPage = lazy(() => import('./pages/catalog/PackagesPage'));
const LabourRatesPage = lazy(() => import('./pages/catalog/LabourRatesPage'));
const PartsPage = lazy(() => import('./pages/inventory/PartsPage'));
const StockMovementsPage = lazy(() => import('./pages/inventory/StockMovementsPage'));
const SuppliersPage = lazy(() => import('./pages/inventory/SuppliersPage'));
const PurchasesPage = lazy(() => import('./pages/inventory/PurchasesPage'));
const PurchaseDetailPage = lazy(() => import('./pages/inventory/PurchaseDetailPage'));
const InvoicesPage = lazy(() => import('./pages/billing/InvoicesPage'));
const InvoiceDetailPage = lazy(() => import('./pages/billing/InvoiceDetailPage'));
const PaymentsPage = lazy(() => import('./pages/billing/PaymentsPage'));
const PricingPage = lazy(() => import('./pages/billing/PricingPage'));
const CustomersPage = lazy(() => import('./pages/customers/CustomersPage'));
const CustomerDetailPage = lazy(() => import('./pages/customers/CustomerDetailPage'));
const VehiclesPage = lazy(() => import('./pages/vehicles/VehiclesPage'));
const VehicleRegistrationPage = lazy(() => import('./pages/vehicles/VehicleRegistrationPage'));
const VehicleDetailPage = lazy(() => import('./pages/vehicles/VehicleDetailPage'));
const MechanicsPage = lazy(() => import('./pages/staff/MechanicsPage'));
const MechanicDetailPage = lazy(() => import('./pages/staff/MechanicDetailPage'));
const NotificationsPage = lazy(() => import('./pages/engagement/NotificationsPage'));
const RemindersPage = lazy(() => import('./pages/engagement/RemindersPage'));
const FeedbackPage = lazy(() => import('./pages/engagement/FeedbackPage'));
const ReportsPage = lazy(() => import('./pages/reports/ReportsPage'));
const UsersPage = lazy(() => import('./pages/admin/UsersPage'));
const RolesPage = lazy(() => import('./pages/admin/RolesPage'));
const SettingsPage = lazy(() => import('./pages/admin/SettingsPage'));
const ActivityPage = lazy(() => import('./pages/admin/ActivityPage'));

interface AppRoute {
  path: string;
  title: string;
  /** Omitted: any signed-in user. */
  perm?: Permission;
  page: LazyPage;
}

export const APP_ROUTES: AppRoute[] = [
  { path: '/dashboard', title: 'Dashboard', perm: 'dashboard.view', page: DashboardPage },
  { path: '/profile', title: 'My profile', page: ProfilePage },
  { path: '/bookings', title: 'Bookings', perm: 'bookings.read', page: BookingsPage },
  { path: '/jobs', title: 'Job cards', perm: 'jobs.read', page: JobsPage },
  { path: '/jobs/board', title: 'Progress board', perm: 'jobs.read', page: ProgressBoardPage },
  { path: '/jobs/assignments', title: 'Technician assignment', perm: 'jobs.assign', page: AssignmentPage },
  { path: '/jobs/:id', title: 'Job card', perm: 'jobs.read', page: JobDetailPage },
  { path: '/inspections', title: 'Inspections', perm: 'inspections.read', page: InspectionsPage },
  { path: '/estimates', title: 'Estimates', perm: 'estimates.read', page: EstimatesPage },
  { path: '/estimates/:id', title: 'Estimate', perm: 'estimates.read', page: EstimateDetailPage },
  { path: '/approvals', title: 'Customer approvals', perm: 'estimates.approve', page: ApprovalsPage },
  { path: '/catalog/categories', title: 'Service categories', perm: 'catalog.read', page: CategoriesPage },
  { path: '/catalog/packages', title: 'Service packages', perm: 'catalog.read', page: PackagesPage },
  { path: '/catalog/labour', title: 'Labour charges', perm: 'catalog.read', page: LabourRatesPage },
  { path: '/inventory/parts', title: 'Spare parts', perm: 'inventory.read', page: PartsPage },
  { path: '/inventory/movements', title: 'Stock movements', perm: 'inventory.read', page: StockMovementsPage },
  { path: '/suppliers', title: 'Suppliers', perm: 'purchases.read', page: SuppliersPage },
  { path: '/purchases', title: 'Purchases', perm: 'purchases.read', page: PurchasesPage },
  { path: '/purchases/:id', title: 'Purchase order', perm: 'purchases.read', page: PurchaseDetailPage },
  { path: '/invoices', title: 'Invoices', perm: 'billing.read', page: InvoicesPage },
  { path: '/invoices/:id', title: 'Invoice', perm: 'billing.read', page: InvoiceDetailPage },
  { path: '/payments', title: 'Payments & refunds', perm: 'billing.read', page: PaymentsPage },
  { path: '/pricing', title: 'Taxes & discounts', perm: 'billing.read', page: PricingPage },
  { path: '/customers', title: 'Customers', perm: 'customers.read', page: CustomersPage },
  { path: '/customers/:id', title: 'Customer', perm: 'customers.read', page: CustomerDetailPage },
  { path: '/vehicles', title: 'Vehicles', perm: 'vehicles.read', page: VehiclesPage },
  { path: '/vehicles/register', title: 'Register vehicle', perm: 'vehicles.write', page: VehicleRegistrationPage },
  { path: '/vehicles/:id', title: 'Vehicle', perm: 'vehicles.read', page: VehicleDetailPage },
  { path: '/mechanics', title: 'Mechanics', perm: 'staff.read', page: MechanicsPage },
  { path: '/mechanics/:id', title: 'Mechanic', perm: 'staff.read', page: MechanicDetailPage },
  { path: '/notifications', title: 'Notifications', perm: 'notifications.read', page: NotificationsPage },
  { path: '/reminders', title: 'Service reminders', perm: 'notifications.read', page: RemindersPage },
  { path: '/feedback', title: 'Feedback & reviews', perm: 'feedback.read', page: FeedbackPage },
  { path: '/reports', title: 'Reports & analytics', perm: 'reports.view', page: ReportsPage },
  { path: '/users', title: 'Users', perm: 'users.manage', page: UsersPage },
  { path: '/roles', title: 'Roles & permissions', perm: 'users.manage', page: RolesPage },
  { path: '/settings', title: 'Settings', perm: 'settings.manage', page: SettingsPage },
  { path: '/activity', title: 'Activity log', perm: 'users.manage', page: ActivityPage },
];

function FullScreenSpinner() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-50" aria-busy="true" aria-label="Loading">
      <span className="h-10 w-10 animate-spin rounded-full border-4 border-brand-200 border-t-brand-500" aria-hidden />
    </div>
  );
}

/** Public screens: lazy-loaded with their own fallback and error boundary. */
function PublicShell({ guest = false }: { guest?: boolean }) {
  const content = (
    <ErrorBoundary fullScreen>
      <Suspense fallback={<FullScreenSpinner />}>
        <Outlet />
      </Suspense>
    </ErrorBoundary>
  );
  return guest ? <RedirectIfAuthed>{content}</RedirectIfAuthed> : content;
}

/** "/" → the dashboard, or the first page the user's role can open. */
function HomeRedirect() {
  const { can } = useAuth();
  return <Navigate to={homePath(can)} replace />;
}

function Shell({ children }: { children: ReactNode }) {
  return (
    <ToastProvider>
      <ConfirmProvider>
        <AuthProvider>{children}</AuthProvider>
      </ConfirmProvider>
    </ToastProvider>
  );
}

export default function App() {
  return (
    <ErrorBoundary fullScreen>
      <BrowserRouter>
        <Shell>
          <Routes>
            <Route element={<PublicShell guest />}>
              <Route path="/login" element={<LoginPage />} />
              <Route path="/signup" element={<SignupPage />} />
            </Route>
            {/* Reset links work whether or not someone is signed in on this browser. */}
            <Route element={<PublicShell />}>
              <Route path="/forgot-password" element={<ForgotPasswordPage />} />
              <Route path="/reset-password" element={<ResetPasswordPage />} />
            </Route>
            <Route
              element={
                <RequireAuth>
                  <AppLayout />
                </RequireAuth>
              }
            >
              <Route index element={<HomeRedirect />} />
              {APP_ROUTES.map(({ path, title, perm, page: PageComponent }) => (
                <Route
                  key={path}
                  path={path}
                  element={
                    <Page title={title} perm={perm}>
                      <PageComponent />
                    </Page>
                  }
                />
              ))}
              <Route
                path="*"
                element={
                  <Page title="Page not found">
                    <NotFoundPage />
                  </Page>
                }
              />
            </Route>
          </Routes>
        </Shell>
      </BrowserRouter>
    </ErrorBoundary>
  );
}
