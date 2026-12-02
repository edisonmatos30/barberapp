import { Navigate, Outlet } from 'react-router-dom';
import { useAuth, type EffectiveRole } from '@/features/auth/context/AuthContext';

export function RoleGuard({ allowed }: { allowed: Exclude<EffectiveRole, null>[] }) {
  const { effectiveRole } = useAuth();

  if (!effectiveRole || !allowed.includes(effectiveRole)) {
    return <Navigate to="/app" replace />;
  }

  return <Outlet />;
}
