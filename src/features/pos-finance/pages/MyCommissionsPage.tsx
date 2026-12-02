import { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Wallet } from 'lucide-react';
import { supabase } from '@/services/supabase/client';
import type { Commission } from '@/services/supabase/types';
import { useAuth } from '@/features/auth/context/AuthContext';
import { Card, CardContent, CardHeader } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import { Spinner } from '@/components/ui/Spinner';
import { CurrencyDisplay } from '@/components/shared/CurrencyDisplay';
import { isSameLocalDay, startOfWeekMonday } from '@/utils/dates';

export function MyCommissionsPage() {
  const { activeTenant, profile } = useAuth();
  const tenantId = activeTenant?.id;
  const staffId = profile?.id;

  const { data: commissions = [], isLoading } = useQuery({
    queryKey: ['staff', 'my-commissions', tenantId, staffId],
    enabled: Boolean(tenantId && staffId),
    queryFn: async () => {
      const { data, error } = await supabase
        .from('commissions')
        .select('*, sale_item:sale_items(description, unit_price, quantity)')
        .eq('tenant_id', tenantId!)
        .eq('staff_id', staffId!)
        .neq('status', 'voided')
        .order('earned_at', { ascending: false })
        .limit(100);
      if (error) throw error;
      return (data as unknown as Commission[]) || [];
    },
  });

  const stats = useMemo(() => {
    const now = new Date();
    const weekStart = startOfWeekMonday(now);
    const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);

    let todayAmt = 0;
    let todayCount = 0;
    let weekAmt = 0;
    let weekCount = 0;
    let monthAmt = 0;
    let monthCount = 0;
    let pendingAmt = 0;
    let paidAmt = 0;

    for (const c of commissions) {
      const earned = new Date(c.earned_at);
      const amt = Number(c.commission_amount);

      if (isSameLocalDay(earned, now)) {
        todayAmt += amt;
        todayCount += 1;
      }
      if (earned >= weekStart) {
        weekAmt += amt;
        weekCount += 1;
      }
      if (earned >= monthStart) {
        monthAmt += amt;
        monthCount += 1;
      }
      if (c.status === 'paid') paidAmt += amt;
      else pendingAmt += amt;
    }

    return {
      todayAmt,
      todayCount,
      weekAmt,
      weekCount,
      monthAmt,
      monthCount,
      pendingAmt,
      paidAmt,
    };
  }, [commissions]);

  if (!activeTenant || !profile) return null;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900 dark:text-white">
          Mis Ingresos y Comisiones
        </h1>
        <p className="text-sm text-slate-500 dark:text-slate-400">
          Resumen personal de servicios cobrados y comisiones acumuladas.
        </p>
      </div>

      {isLoading ? (
        <div className="flex justify-center py-12">
          <Spinner size="lg" className="text-brand-600" />
        </div>
      ) : (
        <>
          {/* Resumen Diario, Semanal y Mensual */}
          <div className="grid gap-4 sm:grid-cols-3">
            <Card>
              <CardContent className="p-4">
                <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Hoy</p>
                <CurrencyDisplay
                  amount={stats.todayAmt}
                  className="mt-1 block text-2xl font-bold text-slate-900 dark:text-white"
                />
                <p className="text-xs text-slate-500">{stats.todayCount} servicios</p>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="p-4">
                <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                  Esta Semana
                </p>
                <CurrencyDisplay
                  amount={stats.weekAmt}
                  className="mt-1 block text-2xl font-bold text-brand-600 dark:text-brand-400"
                />
                <p className="text-xs text-slate-500">{stats.weekCount} servicios</p>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="p-4">
                <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                  Este Mes
                </p>
                <CurrencyDisplay
                  amount={stats.monthAmt}
                  className="mt-1 block text-2xl font-bold text-emerald-600 dark:text-emerald-400"
                />
                <p className="text-xs text-slate-500">{stats.monthCount} servicios</p>
              </CardContent>
            </Card>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <Card>
              <CardContent className="flex items-center justify-between p-4">
                <span className="text-sm text-slate-600 dark:text-slate-400">
                  Pendiente por cobrar al negocio:
                </span>
                <CurrencyDisplay
                  amount={stats.pendingAmt}
                  className="text-lg font-bold text-amber-600 dark:text-amber-400"
                />
              </CardContent>
            </Card>
            <Card>
              <CardContent className="flex items-center justify-between p-4">
                <span className="text-sm text-slate-600 dark:text-slate-400">
                  Total ya liquidado:
                </span>
                <CurrencyDisplay
                  amount={stats.paidAmt}
                  className="text-lg font-bold text-emerald-600 dark:text-emerald-400"
                />
              </CardContent>
            </Card>
          </div>

          <Card>
            <CardHeader>
              <div className="flex items-center gap-2">
                <Wallet className="h-4 w-4 text-brand-600" />
                <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                  Detalle de Comisiones
                </h2>
              </div>
            </CardHeader>
            <CardContent className="p-0">
              {commissions.length === 0 ? (
                <p className="p-8 text-center text-sm text-slate-500">
                  Aún no tienes comisiones registradas. Aparecerán automáticamente al cobrarse tus citas.
                </p>
              ) : (
                <div className="divide-y divide-slate-100 dark:divide-slate-800">
                  {commissions.map((c) => (
                    <div
                      key={c.id}
                      className="flex flex-wrap items-center justify-between gap-2 px-5 py-3.5 text-sm"
                    >
                      <div>
                        <p className="font-medium text-slate-900 dark:text-white">
                          {c.sale_item?.description || 'Servicio realizado'}
                        </p>
                        <p className="text-xs text-slate-500">
                          {new Date(c.earned_at).toLocaleString('es-DO')} · Base:{' '}
                          <CurrencyDisplay amount={Number(c.base_amount)} />
                        </p>
                      </div>
                      <div className="flex items-center gap-3">
                        <Badge variant={c.status === 'paid' ? 'success' : 'warning'}>
                          {c.status === 'paid' ? 'Pagada' : 'Pendiente'}
                        </Badge>
                        <CurrencyDisplay
                          amount={Number(c.commission_amount)}
                          className="font-bold text-slate-900 dark:text-white"
                        />
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </>
      )}
    </div>
  );
}
