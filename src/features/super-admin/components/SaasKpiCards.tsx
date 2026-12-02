import { AlertTriangle, Building2, CheckCircle2, Clock, DollarSign } from 'lucide-react';
import { Card, CardContent } from '@/components/ui/Card';
import type { TenantWithSubscription } from '@/services/supabase/types';
import { formatCurrency } from '@/utils/currencies';

export function SaasKpiCards({ tenants }: { tenants: TenantWithSubscription[] }) {
  const total = tenants.length;
  const active = tenants.filter((t) => t.subscription?.status === 'active').length;
  const trialing = tenants.filter((t) => t.subscription?.status === 'trialing').length;
  const attention = tenants.filter(
    (t) =>
      t.subscription?.status === 'past_due' ||
      t.subscription?.status === 'suspended' ||
      t.subscription?.status === 'cancelled'
  ).length;

  const estimatedMrr = tenants.reduce((acc, t) => {
    const sub = t.subscription;
    if (!sub || sub.status !== 'active') return acc;
    if (sub.custom_price !== null && sub.custom_price !== undefined) {
      return acc + Number(sub.custom_price);
    }
    const plan = sub.plan;
    if (!plan) return acc;
    const monthly =
      sub.billing_cycle === 'yearly'
        ? Number(plan.price_yearly) / 12
        : Number(plan.price_monthly);
    return acc + monthly;
  }, 0);

  const cards = [
    {
      label: 'Total Negocios',
      value: String(total),
      icon: Building2,
      color: 'text-brand-600 bg-brand-50 dark:bg-brand-950/60 dark:text-brand-400',
    },
    {
      label: 'Activos (Pagos)',
      value: String(active),
      icon: CheckCircle2,
      color: 'text-emerald-600 bg-emerald-50 dark:bg-emerald-950/60 dark:text-emerald-400',
    },
    {
      label: 'En Prueba (Trial)',
      value: String(trialing),
      icon: Clock,
      color: 'text-sky-600 bg-sky-50 dark:bg-sky-950/60 dark:text-sky-400',
    },
    {
      label: 'Vencidos / Suspendidos',
      value: String(attention),
      icon: AlertTriangle,
      color: 'text-amber-600 bg-amber-50 dark:bg-amber-950/60 dark:text-amber-400',
    },
    {
      label: 'MRR Estimado (USD)',
      value: formatCurrency(estimatedMrr, {
        currency_code: 'USD',
        currency_symbol: '$',
        locale: 'en-US',
      }),
      icon: DollarSign,
      color: 'text-violet-600 bg-violet-50 dark:bg-violet-950/60 dark:text-violet-400',
    },
  ];

  return (
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
      {cards.map((c) => {
        const Icon = c.icon;
        return (
          <Card key={c.label}>
            <CardContent className="flex items-center justify-between p-4">
              <div>
                <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                  {c.label}
                </p>
                <p className="mt-1 text-xl font-bold text-slate-900 dark:text-white">
                  {c.value}
                </p>
              </div>
              <div className={`flex h-10 w-10 items-center justify-center rounded-xl ${c.color}`}>
                <Icon className="h-5 w-5" />
              </div>
            </CardContent>
          </Card>
        );
      })}
    </div>
  );
}
