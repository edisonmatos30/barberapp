import { useMemo, useState, type FormEvent } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { CheckCircle2, Plus, Trash2, TrendingDown, TrendingUp, Wallet } from 'lucide-react';
import { supabase } from '@/services/supabase/client';
import {
  EXPENSE_CATEGORY_LABELS,
  PAYMENT_METHOD_LABELS,
  type Commission,
  type Expense,
  type ExpenseCategory,
  type Payment,
  type PaymentMethod,
  type Sale,
} from '@/services/supabase/types';
import { useAuth } from '@/features/auth/context/AuthContext';
import { Card, CardContent, CardHeader } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { Modal } from '@/components/ui/Modal';
import { Input } from '@/components/ui/Input';
import { Select } from '@/components/ui/Select';
import { Spinner } from '@/components/ui/Spinner';
import { CurrencyDisplay } from '@/components/shared/CurrencyDisplay';
import { toLocalDateKey } from '@/utils/dates';
import { cn } from '@/utils/cn';

type PeriodKey = 'today' | '7d' | 'month' | 'prev_month';
type SubTab = 'expenses' | 'commissions' | 'sales';

function getPeriodRange(period: PeriodKey): {
  startIso: string;
  endIso: string;
  startDateKey: string;
  endDateKey: string;
} {
  const now = new Date();
  let start: Date;
  let end: Date;

  if (period === 'today') {
    start = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0, 0);
    end = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999);
  } else if (period === '7d') {
    start = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 6, 0, 0, 0, 0);
    end = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999);
  } else if (period === 'month') {
    start = new Date(now.getFullYear(), now.getMonth(), 1, 0, 0, 0, 0);
    end = new Date(now.getFullYear(), now.getMonth() + 1, 0, 23, 59, 59, 999);
  } else {
    start = new Date(now.getFullYear(), now.getMonth() - 1, 1, 0, 0, 0, 0);
    end = new Date(now.getFullYear(), now.getMonth(), 0, 23, 59, 59, 999);
  }

  return {
    startIso: start.toISOString(),
    endIso: end.toISOString(),
    startDateKey: toLocalDateKey(start),
    endDateKey: toLocalDateKey(end),
  };
}

export function FinanceDashboardPage() {
  const { activeTenant, user } = useAuth();
  const queryClient = useQueryClient();
  const tenantId = activeTenant?.id;

  const [period, setPeriod] = useState<PeriodKey>('month');
  const [subTab, setSubTab] = useState<SubTab>('expenses');
  const [expModalOpen, setExpModalOpen] = useState(false);

  const [category, setCategory] = useState<ExpenseCategory>('supplies');
  const [description, setDescription] = useState('');
  const [amount, setAmount] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('cash');
  const [expenseDate, setExpenseDate] = useState(() => toLocalDateKey(new Date()));
  const [savingExp, setSavingExp] = useState(false);
  const [payingStaffId, setPayingStaffId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const range = useMemo(() => getPeriodRange(period), [period]);

  const { data, isLoading } = useQuery({
    queryKey: ['finance', 'dashboard', tenantId, period],
    enabled: Boolean(tenantId),
    queryFn: async () => {
      const [payRes, expRes, commRes, salesRes, receivablesRes] = await Promise.all([
        supabase
          .from('payments')
          .select('*')
          .eq('tenant_id', tenantId!)
          .gte('paid_at', range.startIso)
          .lte('paid_at', range.endIso),
        supabase
          .from('expenses')
          .select('*')
          .eq('tenant_id', tenantId!)
          .gte('expense_date', range.startDateKey)
          .lte('expense_date', range.endDateKey)
          .order('expense_date', { ascending: false }),
        supabase
          .from('commissions')
          .select('*, staff:profiles!commissions_staff_id_fkey(id, full_name, calendar_color)')
          .eq('tenant_id', tenantId!)
          .order('earned_at', { ascending: false }),
        supabase
          .from('sales')
          .select('*, client:clients(full_name)')
          .eq('tenant_id', tenantId!)
          .gte('created_at', range.startIso)
          .lte('created_at', range.endIso)
          .order('created_at', { ascending: false })
          .limit(50),
        supabase
          .from('sales')
          .select('balance_due')
          .eq('tenant_id', tenantId!)
          .in('status', ['pending', 'partial']),
      ]);

      if (payRes.error) throw payRes.error;
      if (expRes.error) throw expRes.error;
      if (commRes.error) throw commRes.error;
      if (salesRes.error) throw salesRes.error;
      if (receivablesRes.error) throw receivablesRes.error;

      return {
        payments: (payRes.data as Payment[]) || [],
        expenses: (expRes.data as Expense[]) || [],
        commissions: (commRes.data as unknown as Commission[]) || [],
        sales: (salesRes.data as unknown as Sale[]) || [],
        receivablesTotal: ((receivablesRes.data || []) as Array<{ balance_due: number }>).reduce(
          (sum, r) => sum + Number(r.balance_due),
          0
        ),
      };
    },
  });

  const payments = data?.payments ?? [];
  const expenses = data?.expenses ?? [];
  const commissions = data?.commissions ?? [];
  const sales = data?.sales ?? [];
  const receivablesTotal = data?.receivablesTotal ?? 0;

  const totalIncome = payments.reduce((sum, p) => sum + Number(p.amount), 0);
  const incomeByMethod = useMemo(() => {
    const map: Record<PaymentMethod, number> = { cash: 0, card: 0, transfer: 0, other: 0 };
    for (const p of payments) {
      map[p.payment_method] = (map[p.payment_method] || 0) + Number(p.amount);
    }
    return map;
  }, [payments]);

  const totalExpenses = expenses.reduce((sum, e) => sum + Number(e.amount), 0);
  const netProfit = totalIncome - totalExpenses;

  const pendingCommissionsTotal = commissions
    .filter((c) => c.status === 'pending' || c.status === 'approved')
    .reduce((sum, c) => sum + Number(c.commission_amount), 0);

  const staffCommissionSummary = useMemo(() => {
    const map = new Map<
      string,
      {
        staffId: string;
        name: string;
        color: string;
        pendingAmount: number;
        paidAmount: number;
        pendingIds: string[];
      }
    >();

    for (const c of commissions) {
      const sid = c.staff_id;
      const existing = map.get(sid) || {
        staffId: sid,
        name: c.staff?.full_name || 'Profesional',
        color: c.staff?.calendar_color || '#4F46E5',
        pendingAmount: 0,
        paidAmount: 0,
        pendingIds: [],
      };
      if (c.status === 'pending' || c.status === 'approved') {
        existing.pendingAmount += Number(c.commission_amount);
        existing.pendingIds.push(c.id);
      } else if (c.status === 'paid') {
        existing.paidAmount += Number(c.commission_amount);
      }
      map.set(sid, existing);
    }

    return Array.from(map.values());
  }, [commissions]);

  if (!activeTenant) return null;

  const handleSaveExpense = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    const parsedAmt = Number(amount) || 0;
    if (!description.trim() || parsedAmt <= 0) {
      setError('Ingresa descripción y monto mayor a 0.');
      return;
    }

    setSavingExp(true);
    try {
      const { error: insErr } = await supabase.from('expenses').insert({
        tenant_id: activeTenant.id,
        currency_code: activeTenant.currency_code,
        category,
        description: description.trim(),
        amount: parsedAmt,
        payment_method: paymentMethod,
        expense_date: expenseDate,
        created_by: user?.id || null,
      });
      if (insErr) throw insErr;

      setDescription('');
      setAmount('');
      setExpModalOpen(false);
      void queryClient.invalidateQueries({ queryKey: ['finance'] });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo guardar el gasto.');
    } finally {
      setSavingExp(false);
    }
  };

  const handleDeleteExpense = async (expenseId: string) => {
    setError(null);
    const { error: delErr } = await supabase
      .from('expenses')
      .delete()
      .eq('id', expenseId)
      .eq('tenant_id', activeTenant.id);
    if (delErr) {
      setError(delErr.message);
      return;
    }
    void queryClient.invalidateQueries({ queryKey: ['finance'] });
  };

  const handlePayStaffCommissions = async (row: {
    staffId: string;
    name: string;
    pendingAmount: number;
    pendingIds: string[];
  }) => {
    if (row.pendingIds.length === 0 || row.pendingAmount <= 0) return;
    setError(null);
    setPayingStaffId(row.staffId);
    try {
      // Crear gasto de liquidación de comisiones
      const { data: expenseRow, error: expErr } = await supabase
        .from('expenses')
        .insert({
          tenant_id: activeTenant.id,
          currency_code: activeTenant.currency_code,
          category: 'commissions',
          description: `Liquidación de comisiones — ${row.name}`,
          amount: Number(row.pendingAmount.toFixed(2)),
          payment_method: 'cash',
          expense_date: toLocalDateKey(new Date()),
          created_by: user?.id || null,
        })
        .select('id')
        .single();
      if (expErr) throw expErr;

      const { error: commErr } = await supabase
        .from('commissions')
        .update({
          status: 'paid',
          paid_at: new Date().toISOString(),
          expense_id: (expenseRow as { id: string }).id,
        })
        .in('id', row.pendingIds)
        .eq('tenant_id', activeTenant.id);
      if (commErr) throw commErr;

      void queryClient.invalidateQueries({ queryKey: ['finance'] });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudieron liquidar las comisiones.');
    } finally {
      setPayingStaffId(null);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white">
            Finanzas, Gastos y Comisiones
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Ingresos cobrados, gastos operativos, liquidación de comisiones y utilidad neta.
          </p>
        </div>

        <div className="flex flex-wrap gap-1.5 rounded-xl border border-slate-200 bg-white p-1 dark:border-slate-800 dark:bg-slate-900">
          {[
            { id: 'today', label: 'Hoy' },
            { id: '7d', label: '7 días' },
            { id: 'month', label: 'Este mes' },
            { id: 'prev_month', label: 'Mes ant.' },
          ].map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => setPeriod(opt.id as PeriodKey)}
              className={cn(
                'rounded-lg px-3 py-1.5 text-xs font-medium transition-colors',
                period === opt.id
                  ? 'bg-brand-600 text-white'
                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
              )}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700 dark:border-rose-900/50 dark:bg-rose-950/50 dark:text-rose-300">
          {error}
        </div>
      )}

      {isLoading ? (
        <div className="flex justify-center py-12">
          <Spinner size="lg" className="text-brand-600" />
        </div>
      ) : (
        <>
          {/* KPIs principales */}
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Card>
              <CardContent className="space-y-1 p-4">
                <div className="flex items-center justify-between text-xs text-slate-500">
                  <span>Ingresos Cobrados</span>
                  <TrendingUp className="h-4 w-4 text-emerald-500" />
                </div>
                <CurrencyDisplay
                  amount={totalIncome}
                  className="block text-2xl font-bold text-emerald-600 dark:text-emerald-400"
                />
                <p className="text-[11px] text-slate-500">
                  Efec: <CurrencyDisplay amount={incomeByMethod.cash} /> · Tarj:{' '}
                  <CurrencyDisplay amount={incomeByMethod.card} /> · Trans:{' '}
                  <CurrencyDisplay amount={incomeByMethod.transfer} />
                </p>
              </CardContent>
            </Card>

            <Card>
              <CardContent className="space-y-1 p-4">
                <div className="flex items-center justify-between text-xs text-slate-500">
                  <span>Gastos Operativos</span>
                  <TrendingDown className="h-4 w-4 text-rose-500" />
                </div>
                <CurrencyDisplay
                  amount={totalExpenses}
                  className="block text-2xl font-bold text-rose-600 dark:text-rose-400"
                />
                <p className="text-[11px] text-slate-500">{expenses.length} registros en el período</p>
              </CardContent>
            </Card>

            <Card>
              <CardContent className="space-y-1 p-4">
                <div className="flex items-center justify-between text-xs text-slate-500">
                  <span>Utilidad Neta</span>
                  <Wallet className="h-4 w-4 text-brand-500" />
                </div>
                <CurrencyDisplay
                  amount={netProfit}
                  className={cn(
                    'block text-2xl font-bold',
                    netProfit >= 0
                      ? 'text-slate-900 dark:text-white'
                      : 'text-rose-600 dark:text-rose-400'
                  )}
                />
                <p className="text-[11px] text-slate-500">Ingresos menos gastos del período</p>
              </CardContent>
            </Card>

            <Card>
              <CardContent className="space-y-1 p-4">
                <span className="text-xs text-slate-500">Comisiones / Por Cobrar</span>
                <CurrencyDisplay
                  amount={pendingCommissionsTotal}
                  className="block text-xl font-bold text-amber-600 dark:text-amber-400"
                />
                <p className="text-[11px] text-slate-500">
                  Fiados abiertos: <CurrencyDisplay amount={receivablesTotal} className="font-semibold" />
                </p>
              </CardContent>
            </Card>
          </div>

          {/* Sub-tabs */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex gap-1.5 rounded-xl border border-slate-200 bg-white p-1 dark:border-slate-800 dark:bg-slate-900">
              {[
                { id: 'expenses', label: `Gastos (${expenses.length})` },
                { id: 'commissions', label: `Comisiones Equipo` },
                { id: 'sales', label: `Ventas (${sales.length})` },
              ].map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setSubTab(t.id as SubTab)}
                  className={cn(
                    'rounded-lg px-3 py-1.5 text-xs font-medium transition-colors',
                    subTab === t.id
                      ? 'bg-brand-600 text-white'
                      : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
                  )}
                >
                  {t.label}
                </button>
              ))}
            </div>

            {subTab === 'expenses' && (
              <Button size="sm" onClick={() => setExpModalOpen(true)}>
                <Plus className="h-4 w-4" />
                Registrar gasto
              </Button>
            )}
          </div>

          {/* Tab: Gastos */}
          {subTab === 'expenses' && (
            <Card>
              <CardContent className="p-0">
                {expenses.length === 0 ? (
                  <p className="p-8 text-center text-sm text-slate-500">
                    No hay gastos registrados en este período.
                  </p>
                ) : (
                  <div className="divide-y divide-slate-100 dark:divide-slate-800">
                    {expenses.map((exp) => (
                      <div
                        key={exp.id}
                        className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5 text-sm"
                      >
                        <div>
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-semibold text-slate-900 dark:text-white">
                              {exp.description}
                            </span>
                            <Badge variant="neutral">
                              {EXPENSE_CATEGORY_LABELS[exp.category]}
                            </Badge>
                          </div>
                          <p className="text-xs text-slate-500">
                            {exp.expense_date} · {PAYMENT_METHOD_LABELS[exp.payment_method]}
                          </p>
                        </div>
                        <div className="flex items-center gap-3">
                          <CurrencyDisplay
                            amount={Number(exp.amount)}
                            className="font-bold text-rose-600 dark:text-rose-400"
                          />
                          <button
                            type="button"
                            onClick={() => void handleDeleteExpense(exp.id)}
                            aria-label="Eliminar gasto"
                            className="text-slate-400 hover:text-rose-600"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>
          )}

          {/* Tab: Comisiones */}
          {subTab === 'commissions' && (
            <div className="grid gap-3">
              {staffCommissionSummary.length === 0 ? (
                <Card>
                  <CardContent className="p-8 text-center text-sm text-slate-500">
                    Aún no hay comisiones generadas por servicios cobrados.
                  </CardContent>
                </Card>
              ) : (
                staffCommissionSummary.map((row) => (
                  <Card key={row.staffId}>
                    <CardContent className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
                      <div className="flex items-center gap-3">
                        <span
                          className="h-4 w-4 shrink-0 rounded-full"
                          style={{ backgroundColor: row.color }}
                        />
                        <div>
                          <p className="font-semibold text-slate-900 dark:text-white">
                            {row.name}
                          </p>
                          <p className="text-xs text-slate-500">
                            Pendiente:{' '}
                            <CurrencyDisplay
                              amount={row.pendingAmount}
                              className="font-bold text-amber-600"
                            />{' '}
                            · Pagado histórico:{' '}
                            <CurrencyDisplay
                              amount={row.paidAmount}
                              className="font-semibold text-emerald-600"
                            />
                          </p>
                        </div>
                      </div>

                      {row.pendingAmount > 0 ? (
                        <Button
                          size="sm"
                          loading={payingStaffId === row.staffId}
                          onClick={() => void handlePayStaffCommissions(row)}
                        >
                          <CheckCircle2 className="h-4 w-4" />
                          Pagar pendientes (
                          <CurrencyDisplay amount={row.pendingAmount} />)
                        </Button>
                      ) : (
                        <Badge variant="success">Al día</Badge>
                      )}
                    </CardContent>
                  </Card>
                ))
              )}
            </div>
          )}

          {/* Tab: Ventas recientes */}
          {subTab === 'sales' && (
            <Card>
              <CardHeader>
                <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                  Tickets de Venta del Período
                </h2>
              </CardHeader>
              <CardContent className="p-0">
                {sales.length === 0 ? (
                  <p className="p-8 text-center text-sm text-slate-500">
                    No hay ventas registradas en este período.
                  </p>
                ) : (
                  <div className="divide-y divide-slate-100 dark:divide-slate-800">
                    {sales.map((sale) => (
                      <div
                        key={sale.id}
                        className="flex flex-wrap items-center justify-between gap-2 px-5 py-3 text-sm"
                      >
                        <div>
                          <p className="font-medium text-slate-900 dark:text-white">
                            {sale.client?.full_name || 'Cliente ocasional'}
                          </p>
                          <p className="text-xs text-slate-500">
                            {new Date(sale.created_at).toLocaleString('es-DO')}
                          </p>
                        </div>
                        <div className="flex items-center gap-3">
                          <Badge
                            variant={
                              sale.status === 'paid'
                                ? 'success'
                                : sale.status === 'partial'
                                  ? 'warning'
                                  : 'danger'
                            }
                          >
                            {sale.status === 'paid'
                              ? 'Pagada'
                              : sale.status === 'partial'
                                ? 'Parcial'
                                : 'Pendiente'}
                          </Badge>
                          <CurrencyDisplay
                            amount={Number(sale.total_amount)}
                            className="font-bold text-slate-900 dark:text-white"
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>
          )}
        </>
      )}

      {/* Modal Nuevo Gasto */}
      <Modal
        open={expModalOpen}
        onClose={() => setExpModalOpen(false)}
        title="Registrar Gasto Operativo"
      >
        <form onSubmit={handleSaveExpense} className="space-y-4">
          <Select
            label="Categoría"
            value={category}
            onChange={(e) => setCategory(e.target.value as ExpenseCategory)}
          >
            {(Object.keys(EXPENSE_CATEGORY_LABELS) as ExpenseCategory[]).map((k) => (
              <option key={k} value={k}>
                {EXPENSE_CATEGORY_LABELS[k]}
              </option>
            ))}
          </Select>
          <Input
            label="Descripción"
            required
            placeholder="Ej. Alquiler local mes actual"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
          />
          <div className="grid gap-3 sm:grid-cols-2">
            <Input
              label={`Monto (${activeTenant.currency_symbol})`}
              type="number"
              min="0.01"
              step="0.01"
              required
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
            />
            <Select
              label="Método de pago"
              value={paymentMethod}
              onChange={(e) => setPaymentMethod(e.target.value as PaymentMethod)}
            >
              {(Object.keys(PAYMENT_METHOD_LABELS) as PaymentMethod[]).map((m) => (
                <option key={m} value={m}>
                  {PAYMENT_METHOD_LABELS[m]}
                </option>
              ))}
            </Select>
          </div>
          <Input
            label="Fecha del gasto"
            type="date"
            required
            value={expenseDate}
            onChange={(e) => setExpenseDate(e.target.value)}
          />
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setExpModalOpen(false)}>
              Cancelar
            </Button>
            <Button type="submit" loading={savingExp}>
              Guardar gasto
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
