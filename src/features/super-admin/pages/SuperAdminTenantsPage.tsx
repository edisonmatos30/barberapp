import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { CreditCard, Headphones, Search } from 'lucide-react';
import { supabase } from '@/services/supabase/client';
import {
  BUSINESS_TYPE_LABELS,
  SUBSCRIPTION_STATUS_LABELS,
  type SubscriptionPlan,
  type SubscriptionStatus,
  type TenantWithSubscription,
} from '@/services/supabase/types';
import { useAuth } from '@/features/auth/context/AuthContext';
import { Input } from '@/components/ui/Input';
import { Select } from '@/components/ui/Select';
import { Card, CardContent } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Spinner } from '@/components/ui/Spinner';
import { TenantSubscriptionModal } from '../components/TenantSubscriptionModal';

const STATUS_BADGE_VARIANT: Record<
  SubscriptionStatus,
  'info' | 'success' | 'warning' | 'danger' | 'neutral'
> = {
  trialing: 'info',
  active: 'success',
  past_due: 'warning',
  suspended: 'danger',
  cancelled: 'neutral',
};

export function SuperAdminTenantsPage() {
  const { enterSupportMode } = useAuth();
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [editingTenant, setEditingTenant] = useState<TenantWithSubscription | null>(null);
  const [enteringId, setEnteringId] = useState<string | null>(null);

  const { data: tenants = [], isLoading } = useQuery({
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

  const { data: plans = [] } = useQuery({
    queryKey: ['super-admin', 'plans'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('subscription_plans')
        .select('*')
        .order('price_monthly', { ascending: true });
      if (error) throw error;
      return (data as SubscriptionPlan[]) || [];
    },
  });

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return tenants.filter((t) => {
      const matchesText =
        !q ||
        t.name.toLowerCase().includes(q) ||
        t.slug.toLowerCase().includes(q) ||
        (t.email || '').toLowerCase().includes(q);
      const subStatus = t.subscription?.status || 'none';
      const matchesStatus = statusFilter === 'all' || subStatus === statusFilter;
      return matchesText && matchesStatus;
    });
  }, [tenants, search, statusFilter]);

  const handleSupportMode = async (tenantId: string) => {
    setEnteringId(tenantId);
    try {
      await enterSupportMode(tenantId);
      navigate('/app');
    } finally {
      setEnteringId(null);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900 dark:text-white">
          Negocios Registrados
        </h1>
        <p className="text-sm text-slate-500 dark:text-slate-400">
          Administra suscripciones, extiende períodos de prueba o entra en Modo Soporte para ayudar a un cliente.
        </p>
      </div>

      <div className="grid gap-3 sm:grid-cols-3">
        <div className="relative sm:col-span-2">
          <Search className="pointer-events-none absolute left-3.5 top-3 h-4 w-4 text-slate-400" />
          <Input
            placeholder="Buscar por nombre, slug o correo..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="pl-10"
          />
        </div>
        <Select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
          <option value="all">Todos los estados</option>
          {(Object.keys(SUBSCRIPTION_STATUS_LABELS) as SubscriptionStatus[]).map((s) => (
            <option key={s} value={s}>
              {SUBSCRIPTION_STATUS_LABELS[s]}
            </option>
          ))}
        </Select>
      </div>

      {isLoading ? (
        <div className="flex justify-center py-12">
          <Spinner size="lg" className="text-brand-600" />
        </div>
      ) : filtered.length === 0 ? (
        <Card>
          <CardContent className="p-8 text-center text-sm text-slate-500 dark:text-slate-400">
            No se encontraron negocios con los filtros actuales.
          </CardContent>
        </Card>
      ) : (
        <div className="grid gap-4">
          {filtered.map((t) => {
            const sub = t.subscription;
            const status = sub?.status;
            return (
              <Card key={t.id}>
                <CardContent className="flex flex-col gap-4 p-5 lg:flex-row lg:items-center lg:justify-between">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                        {t.name}
                      </h2>
                      <Badge variant="neutral">{BUSINESS_TYPE_LABELS[t.business_type]}</Badge>
                      {status ? (
                        <Badge variant={STATUS_BADGE_VARIANT[status]}>
                          {SUBSCRIPTION_STATUS_LABELS[status]}
                        </Badge>
                      ) : (
                        <Badge variant="warning">Sin suscripción</Badge>
                      )}
                    </div>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      URL: <span className="font-mono">/{t.slug}/reservar</span> · Moneda:{' '}
                      <strong>
                        {t.currency_symbol} ({t.currency_code})
                      </strong>{' '}
                      · Plan: <strong>{sub?.plan?.name || 'N/A'}</strong>
                      {sub?.current_period_end && (
                        <> · Vence: {new Date(sub.current_period_end).toLocaleDateString('es-DO')}</>
                      )}
                    </p>
                  </div>

                  <div className="flex flex-wrap gap-2">
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => setEditingTenant(t)}
                    >
                      <CreditCard className="h-4 w-4" />
                      Suscripción
                    </Button>
                    <Button
                      size="sm"
                      variant="amber"
                      loading={enteringId === t.id}
                      onClick={() => void handleSupportMode(t.id)}
                    >
                      <Headphones className="h-4 w-4" />
                      Modo Soporte
                    </Button>
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}

      <TenantSubscriptionModal
        tenant={editingTenant}
        plans={plans}
        onClose={() => setEditingTenant(null)}
        onSaved={() => {
          void queryClient.invalidateQueries({ queryKey: ['super-admin'] });
        }}
      />
    </div>
  );
}
