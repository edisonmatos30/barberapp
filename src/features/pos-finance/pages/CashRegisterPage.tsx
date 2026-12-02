import { useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Calculator, CreditCard, Receipt, type LucideIcon } from 'lucide-react';
import { supabase } from '@/services/supabase/client';
import type { CashRegisterSession } from '@/services/supabase/types';
import { useAuth } from '@/features/auth/context/AuthContext';
import { Badge } from '@/components/ui/Badge';
import { cn } from '@/utils/cn';
import { PosCheckoutPanel } from '../components/PosCheckoutPanel';
import { ReceivablesPanel } from '../components/ReceivablesPanel';
import { CashSessionPanel } from '../components/CashSessionPanel';

type PosTab = 'pos' | 'receivables' | 'cashbox';

const TABS: Array<{ id: PosTab; label: string; icon: LucideIcon }> = [
  { id: 'pos', label: 'Cobro Rápido (POS)', icon: Receipt },
  { id: 'receivables', label: 'Cuentas por Cobrar', icon: CreditCard },
  { id: 'cashbox', label: 'Cuadre / Caja', icon: Calculator },
];

export function CashRegisterPage() {
  const { activeTenant } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();

  const tenantId = activeTenant?.id;
  const appointmentIdParam = searchParams.get('appointmentId');
  const rawTab = searchParams.get('tab') as PosTab | null;
  const activeTab: PosTab = appointmentIdParam
    ? 'pos'
    : TABS.some((t) => t.id === rawTab)
      ? rawTab!
      : 'pos';

  const { data: openSession = null } = useQuery({
    queryKey: ['pos', 'open-session', tenantId],
    enabled: Boolean(tenantId),
    queryFn: async () => {
      const { data, error } = await supabase
        .from('cash_register_sessions')
        .select('*')
        .eq('tenant_id', tenantId!)
        .eq('status', 'open')
        .maybeSingle();
      if (error) throw error;
      return (data as CashRegisterSession | null) ?? null;
    },
  });

  if (!activeTenant) return null;

  const selectTab = (tab: PosTab) => {
    setSearchParams({ tab }, { replace: true });
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white">
            Caja, Cobros y Cuadre
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Cobra citas o productos, gestiona abonos a cuentas por cobrar y cuadra tu turno diario.
          </p>
        </div>
        <Badge variant={openSession ? 'success' : 'warning'}>
          {openSession ? 'Caja abierta' : 'Caja cerrada (cobros sin turno)'}
        </Badge>
      </div>

      {/* Tabs */}
      <div className="flex gap-1.5 overflow-x-auto rounded-2xl border border-slate-200 bg-white p-1.5 dark:border-slate-800 dark:bg-slate-900">
        {TABS.map((tab) => {
          const Icon = tab.icon;
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => selectTab(tab.id)}
              className={cn(
                'inline-flex shrink-0 items-center gap-2 rounded-xl px-3.5 py-2 text-sm font-medium transition-colors',
                isActive
                  ? 'bg-brand-600 text-white shadow-sm'
                  : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-white'
              )}
            >
              <Icon className="h-4 w-4" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {activeTab === 'pos' && (
        <PosCheckoutPanel
          initialAppointmentId={appointmentIdParam}
          openSession={openSession}
          onClearAppointmentParam={() => {
            if (appointmentIdParam) {
              setSearchParams({ tab: 'pos' }, { replace: true });
            }
          }}
        />
      )}
      {activeTab === 'receivables' && <ReceivablesPanel openSession={openSession} />}
      {activeTab === 'cashbox' && <CashSessionPanel openSession={openSession} />}
    </div>
  );
}
