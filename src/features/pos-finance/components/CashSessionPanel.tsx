import { useState, type FormEvent } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Lock, Plus, Unlock } from 'lucide-react';
import { supabase } from '@/services/supabase/client';
import {
  EXPENSE_CATEGORY_LABELS,
  type CashRegisterSession,
  type Expense,
  type ExpenseCategory,
  type Payment,
  type PaymentMethod,
} from '@/services/supabase/types';
import { useAuth } from '@/features/auth/context/AuthContext';
import { Card, CardContent, CardHeader } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Select } from '@/components/ui/Select';
import { Badge } from '@/components/ui/Badge';
import { Modal } from '@/components/ui/Modal';
import { CurrencyDisplay } from '@/components/shared/CurrencyDisplay';

export function CashSessionPanel({
  openSession,
}: {
  openSession: CashRegisterSession | null;
}) {
  const { activeTenant, user } = useAuth();
  const queryClient = useQueryClient();
  const tenantId = activeTenant?.id;

  const [openingBalance, setOpeningBalance] = useState('0');
  const [openingNotes, setOpeningNotes] = useState('');
  const [actualCash, setActualCash] = useState('');
  const [closingNotes, setClosingNotes] = useState('');

  const [expenseModalOpen, setExpenseModalOpen] = useState(false);
  const [expCategory, setExpCategory] = useState<ExpenseCategory>('supplies');
  const [expDesc, setExpDesc] = useState('');
  const [expAmount, setExpAmount] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const { data: sessionStats } = useQuery({
    queryKey: ['pos', 'session-stats', tenantId, openSession?.id],
    enabled: Boolean(tenantId && openSession?.id),
    queryFn: async () => {
      const [payRes, expRes] = await Promise.all([
        supabase
          .from('payments')
          .select('*')
          .eq('tenant_id', tenantId!)
          .eq('cash_register_session_id', openSession!.id),
        supabase
          .from('expenses')
          .select('*')
          .eq('tenant_id', tenantId!)
          .eq('cash_register_session_id', openSession!.id),
      ]);

      const payments = (payRes.data as Payment[]) || [];
      const expenses = (expRes.data as Expense[]) || [];

      const byMethod: Record<PaymentMethod, number> = {
        cash: 0,
        card: 0,
        transfer: 0,
        other: 0,
      };
      for (const p of payments) {
        byMethod[p.payment_method] = (byMethod[p.payment_method] || 0) + Number(p.amount);
      }

      const cashExpenses = expenses
        .filter((e) => e.payment_method === 'cash')
        .reduce((sum, e) => sum + Number(e.amount), 0);

      return { byMethod, cashExpenses, paymentsCount: payments.length };
    },
  });

  const { data: closedHistory = [] } = useQuery({
    queryKey: ['pos', 'closed-sessions', tenantId],
    enabled: Boolean(tenantId),
    queryFn: async () => {
      const { data, error: err } = await supabase
        .from('cash_register_sessions')
        .select('*')
        .eq('tenant_id', tenantId!)
        .eq('status', 'closed')
        .order('closed_at', { ascending: false })
        .limit(8);
      if (err) throw err;
      return (data as CashRegisterSession[]) || [];
    },
  });

  if (!activeTenant) return null;

  const handleOpenSession = async (e: FormEvent) => {
    e.preventDefault();
    if (!user?.id) return;
    setError(null);
    setSubmitting(true);
    try {
      const { error: insErr } = await supabase.from('cash_register_sessions').insert({
        tenant_id: activeTenant.id,
        opened_by: user.id,
        opening_balance: Math.max(0, Number(openingBalance) || 0),
        status: 'open',
        notes: openingNotes.trim() || null,
      });
      if (insErr) throw insErr;
      setOpeningNotes('');
      void queryClient.invalidateQueries({ queryKey: ['pos'] });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo abrir la caja.');
    } finally {
      setSubmitting(false);
    }
  };

  const cashIn = sessionStats?.byMethod.cash ?? 0;
  const cashExpenses = sessionStats?.cashExpenses ?? 0;
  const expectedCash = openSession
    ? Number(openSession.opening_balance) + cashIn - cashExpenses
    : 0;
  const parsedActual = actualCash.trim() === '' ? expectedCash : Number(actualCash) || 0;
  const difference = parsedActual - expectedCash;

  const handleCloseSession = async (e: FormEvent) => {
    e.preventDefault();
    if (!openSession || !user?.id) return;
    setError(null);
    setSubmitting(true);
    try {
      const { error: updErr } = await supabase
        .from('cash_register_sessions')
        .update({
          closed_by: user.id,
          closed_at: new Date().toISOString(),
          expected_cash: Number(expectedCash.toFixed(2)),
          actual_cash: Number(parsedActual.toFixed(2)),
          cash_difference: Number(difference.toFixed(2)),
          status: 'closed',
          notes: closingNotes.trim() || openSession.notes,
        })
        .eq('id', openSession.id)
        .eq('tenant_id', activeTenant.id);

      if (updErr) throw updErr;

      setActualCash('');
      setClosingNotes('');
      void queryClient.invalidateQueries({ queryKey: ['pos'] });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo cerrar la caja.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleQuickExpense = async (e: FormEvent) => {
    e.preventDefault();
    if (!openSession) return;
    setError(null);
    const parsedAmt = Number(expAmount) || 0;
    if (!expDesc.trim() || parsedAmt <= 0) {
      setError('Ingresa descripción y monto válido para el gasto.');
      return;
    }

    setSubmitting(true);
    try {
      const { error: insErr } = await supabase.from('expenses').insert({
        tenant_id: activeTenant.id,
        cash_register_session_id: openSession.id,
        currency_code: activeTenant.currency_code,
        category: expCategory,
        description: expDesc.trim(),
        amount: parsedAmt,
        payment_method: 'cash',
        created_by: user?.id || null,
      });
      if (insErr) throw insErr;

      setExpDesc('');
      setExpAmount('');
      setExpenseModalOpen(false);
      void queryClient.invalidateQueries({ queryKey: ['pos'] });
      void queryClient.invalidateQueries({ queryKey: ['finance'] });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo registrar el gasto.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700 dark:border-rose-900/50 dark:bg-rose-950/50 dark:text-rose-300">
          {error}
        </div>
      )}

      {!openSession ? (
        <Card className="mx-auto max-w-lg">
          <CardHeader>
            <div className="flex items-center gap-2">
              <Unlock className="h-5 w-5 text-brand-600" />
              <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                Abrir Caja del Día
              </h2>
            </div>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleOpenSession} className="space-y-4">
              <Input
                label={`Fondo inicial en efectivo (${activeTenant.currency_symbol})`}
                type="number"
                min="0"
                step="0.01"
                required
                value={openingBalance}
                onChange={(e) => setOpeningBalance(e.target.value)}
              />
              <Input
                label="Notas de apertura (opcional)"
                value={openingNotes}
                onChange={(e) => setOpeningNotes(e.target.value)}
              />
              <Button type="submit" className="w-full" loading={submitting}>
                Abrir turno de caja
              </Button>
            </form>
          </CardContent>
        </Card>
      ) : (
        <div className="grid gap-6 lg:grid-cols-2">
          {/* Resumen en vivo del turno */}
          <Card>
            <CardHeader>
              <div className="flex items-center justify-between">
                <div>
                  <Badge variant="success">Caja Abierta</Badge>
                  <p className="mt-1 text-xs text-slate-500">
                    Desde {new Date(openSession.opened_at).toLocaleString('es-DO')}
                  </p>
                </div>
                <Button size="sm" variant="outline" onClick={() => setExpenseModalOpen(true)}>
                  <Plus className="h-4 w-4" />
                  Gasto en efectivo
                </Button>
              </div>
            </CardHeader>
            <CardContent className="space-y-3 text-sm">
              <div className="flex justify-between">
                <span className="text-slate-500">Fondo inicial:</span>
                <CurrencyDisplay amount={Number(openSession.opening_balance)} />
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Cobros en Efectivo:</span>
                <CurrencyDisplay amount={cashIn} className="font-semibold text-emerald-600" />
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Cobros con Tarjeta:</span>
                <CurrencyDisplay amount={sessionStats?.byMethod.card ?? 0} />
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Transferencias:</span>
                <CurrencyDisplay amount={sessionStats?.byMethod.transfer ?? 0} />
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Gastos en Efectivo:</span>
                <CurrencyDisplay amount={cashExpenses} className="font-semibold text-rose-600" />
              </div>
              <div className="flex justify-between border-t border-slate-100 pt-3 text-base font-bold dark:border-slate-800">
                <span>Efectivo esperado en gaveta:</span>
                <CurrencyDisplay amount={expectedCash} className="text-brand-600 dark:text-brand-400" />
              </div>
            </CardContent>
          </Card>

          {/* Cuadre / Cierre */}
          <Card>
            <CardHeader>
              <div className="flex items-center gap-2">
                <Lock className="h-4 w-4 text-brand-600" />
                <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                  Cerrar y Cuadrar Caja
                </h2>
              </div>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleCloseSession} className="space-y-4">
                <Input
                  label={`Efectivo contado físico (${activeTenant.currency_symbol})`}
                  type="number"
                  min="0"
                  step="0.01"
                  required
                  placeholder={expectedCash.toFixed(2)}
                  value={actualCash}
                  onChange={(e) => setActualCash(e.target.value)}
                />

                {actualCash.trim() !== '' && (
                  <div
                    className={`flex justify-between rounded-xl px-3.5 py-2.5 text-sm font-semibold ${
                      Math.abs(difference) < 0.01
                        ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300'
                        : difference > 0
                          ? 'bg-sky-50 text-sky-700 dark:bg-sky-950/50 dark:text-sky-300'
                          : 'bg-rose-50 text-rose-700 dark:bg-rose-950/50 dark:text-rose-300'
                    }`}
                  >
                    <span>
                      {Math.abs(difference) < 0.01
                        ? 'Cuadre exacto:'
                        : difference > 0
                          ? 'Sobrante:'
                          : 'Faltante:'}
                    </span>
                    <CurrencyDisplay amount={difference} />
                  </div>
                )}

                <Input
                  label="Observaciones del cierre (opcional)"
                  value={closingNotes}
                  onChange={(e) => setClosingNotes(e.target.value)}
                />

                <Button type="submit" variant="secondary" className="w-full" loading={submitting}>
                  Cerrar turno de caja
                </Button>
              </form>
            </CardContent>
          </Card>
        </div>
      )}

      {/* Historial de cierres */}
      {closedHistory.length > 0 && (
        <Card>
          <CardHeader>
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
              Últimos cierres de caja
            </h3>
          </CardHeader>
          <CardContent className="divide-y divide-slate-100 p-0 dark:divide-slate-800">
            {closedHistory.map((s) => (
              <div
                key={s.id}
                className="flex flex-wrap items-center justify-between gap-2 px-5 py-3 text-xs"
              >
                <div>
                  <p className="font-medium text-slate-900 dark:text-white">
                    Cerrada: {s.closed_at ? new Date(s.closed_at).toLocaleString('es-DO') : '—'}
                  </p>
                  <p className="text-slate-500">
                    Esperado: <CurrencyDisplay amount={Number(s.expected_cash || 0)} /> · Contado:{' '}
                    <CurrencyDisplay amount={Number(s.actual_cash || 0)} />
                  </p>
                </div>
                <Badge
                  variant={
                    Math.abs(Number(s.cash_difference || 0)) < 0.01
                      ? 'success'
                      : Number(s.cash_difference || 0) > 0
                        ? 'info'
                        : 'danger'
                  }
                >
                  Dif: <CurrencyDisplay amount={Number(s.cash_difference || 0)} className="ml-1" />
                </Badge>
              </div>
            ))}
          </CardContent>
        </Card>
      )}

      {/* Modal gasto rápido en efectivo */}
      <Modal
        open={expenseModalOpen}
        onClose={() => setExpenseModalOpen(false)}
        title="Registrar Gasto de Caja (Efectivo)"
      >
        <form onSubmit={handleQuickExpense} className="space-y-4">
          <Select
            label="Categoría"
            value={expCategory}
            onChange={(e) => setExpCategory(e.target.value as ExpenseCategory)}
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
            placeholder="Ej. Compra de agua / hielo / cuchillas"
            value={expDesc}
            onChange={(e) => setExpDesc(e.target.value)}
          />
          <Input
            label={`Monto (${activeTenant.currency_symbol})`}
            type="number"
            min="0.01"
            step="0.01"
            required
            value={expAmount}
            onChange={(e) => setExpAmount(e.target.value)}
          />
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setExpenseModalOpen(false)}>
              Cancelar
            </Button>
            <Button type="submit" loading={submitting}>
              Registrar gasto
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
