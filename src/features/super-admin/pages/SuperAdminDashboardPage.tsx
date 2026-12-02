import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
import { supabase } from '@/services/supabase/client';
import type { SupportAuditLog, TenantWithSubscription } from '@/services/supabase/types';
import { SaasKpiCards } from '../components/SaasKpiCards';
import { SupportAuditTable } from '../components/SupportAuditTable';
import { Button } from '@/components/ui/Button';
import { Spinner } from '@/components/ui/Spinner';

export function SuperAdminDashboardPage() {
  const { data: tenants = [], isLoading: loadingTenants } = useQuery({
    queryKey: ['super-admin', 'tenants'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('tenants')
        .select('*, subscription:tenant_subscriptions(*, plan:subscription_plans(*))')
        .order('created_at', { ascending: false });
      if (error) throw error;
      return (data as unknown as TenantWithSubscription[]) || [];
    },
  });

  const { data: logs = [], isLoading: loadingLogs } = useQuery({
    queryKey: ['super-admin', 'audit-logs'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('support_audit_logs')
        .select(
          '*, tenant:tenants(name, slug), admin:platform_admins(full_name, email)'
        )
        .order('created_at', { ascending: false })
        .limit(15);
      if (error) throw error;
      return (data as unknown as SupportAuditLog[]) || [];
    },
  });

  if (loadingTenants || loadingLogs) {
    return (
      <div className="flex justify-center py-12">
        <Spinner size="lg" className="text-brand-600" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white">
            Panel de Plataforma SaaS
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Supervisa suscripciones activas, pruebas gratuitas y actividad de soporte.
          </p>
        </div>
        <Link to="/super-admin/tenants">
          <Button>
            Gestionar negocios
            <ArrowRight className="h-4 w-4" />
          </Button>
        </Link>
      </div>

      <SaasKpiCards tenants={tenants} />
      <SupportAuditTable logs={logs} />
    </div>
  );
}
