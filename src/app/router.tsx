import { createBrowserRouter, Navigate } from 'react-router-dom';
import { AppShell } from '@/components/layout/AppShell';
import { AuthGuard } from './guards/AuthGuard';
import { RoleGuard } from './guards/RoleGuard';
import { SuperAdminGuard } from './guards/SuperAdminGuard';
import { TenantGuard } from './guards/TenantGuard';
import { LoginPage } from '@/features/auth/pages/LoginPage';
import { RegisterPage } from '@/features/auth/pages/RegisterPage';
import { AcceptInvitationPage } from '@/features/auth/pages/AcceptInvitationPage';
import { SuspendedAccountPage } from '@/features/auth/pages/SuspendedAccountPage';
import { OnboardingWizardPage } from '@/features/onboarding/pages/OnboardingWizardPage';
import { HomePage } from '@/features/dashboard/pages/HomePage';
import { CalendarPage } from '@/features/calendar/pages/CalendarPage';
import { ClientsPage } from '@/features/clients/pages/ClientsPage';
import { CashRegisterPage } from '@/features/pos-finance/pages/CashRegisterPage';
import { InventoryPage } from '@/features/inventory/pages/InventoryPage';
import { FinanceDashboardPage } from '@/features/pos-finance/pages/FinanceDashboardPage';
import { MyCommissionsPage } from '@/features/pos-finance/pages/MyCommissionsPage';
import { SettingsPage } from '@/features/settings/pages/SettingsPage';
import { SuperAdminDashboardPage } from '@/features/super-admin/pages/SuperAdminDashboardPage';
import { SuperAdminTenantsPage } from '@/features/super-admin/pages/SuperAdminTenantsPage';
import { SuperAdminPlansPage } from '@/features/super-admin/pages/SuperAdminPlansPage';
import { PublicBookingPage } from '@/features/public-booking/pages/PublicBookingPage';

export const router = createBrowserRouter([
  { path: '/', element: <Navigate to="/app" replace /> },
  { path: '/login', element: <LoginPage /> },
  { path: '/register', element: <RegisterPage /> },
  { path: '/invitacion/:token', element: <AcceptInvitationPage /> },
  { path: '/:slug/reservar', element: <PublicBookingPage /> },

  {
    element: <AuthGuard />,
    children: [
      { path: '/onboarding', element: <OnboardingWizardPage /> },
      { path: '/suspended', element: <SuspendedAccountPage /> },

      // Panel Super Admin
      {
        path: '/super-admin',
        element: <SuperAdminGuard />,
        children: [
          {
            element: <AppShell />,
            children: [
              { index: true, element: <SuperAdminDashboardPage /> },
              { path: 'tenants', element: <SuperAdminTenantsPage /> },
              { path: 'plans', element: <SuperAdminPlansPage /> },
            ],
          },
        ],
      },

      // Espacio operativo del Tenant (Admin, Cajera, Staff o Super Admin en Modo Soporte)
      {
        path: '/app',
        element: <TenantGuard />,
        children: [
          {
            element: <AppShell />,
            children: [
              { index: true, element: <HomePage /> },
              { path: 'calendar', element: <CalendarPage /> },
              {
                element: <RoleGuard allowed={['admin', 'cashier']} />,
                children: [
                  { path: 'clients', element: <ClientsPage /> },
                  { path: 'pos', element: <CashRegisterPage /> },
                ],
              },
              {
                element: <RoleGuard allowed={['admin']} />,
                children: [
                  { path: 'inventory', element: <InventoryPage /> },
                  { path: 'finance', element: <FinanceDashboardPage /> },
                  { path: 'settings', element: <SettingsPage /> },
                ],
              },
              {
                element: <RoleGuard allowed={['staff']} />,
                children: [{ path: 'commissions', element: <MyCommissionsPage /> }],
              },
            ],
          },
        ],
      },
    ],
  },

  { path: '*', element: <Navigate to="/app" replace /> },
]);
