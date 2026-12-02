import { Navigate, Outlet } from 'react-router-dom';
import { useAuth } from '@/features/auth/context/AuthContext';
import { Spinner } from '@/components/ui/Spinner';

export function TenantGuard() {
  const {
    loading,
    isSuperAdmin,
    isSupportMode,
    activeTenant,
    isSubscriptionBlocked,
  } = useAuth();

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 dark:bg-slate-950">
        <Spinner size="lg" className="text-brand-600" />
      </div>
    );
  }

  // Super Admin fuera de modo soporte va a su panel de plataforma
  if (isSuperAdmin && !isSupportMode) {
    return <Navigate to="/super-admin" replace />;
  }

  // Usuario sin negocio o sin onboarding completado
  if (!activeTenant || !activeTenant.onboarding_completed) {
    return <Navigate to="/onboarding" replace />;
  }

  // Suscripción suspendida o cancelada (el Super Admin en Modo Soporte sí puede entrar)
  if (isSubscriptionBlocked && !isSupportMode) {
    return <Navigate to="/suspended" replace />;
  }

  return <Outlet />;
}
