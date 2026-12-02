import { useState, type FormEvent } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { CheckCircle2, CreditCard, MessageCircle } from 'lucide-react';
import { supabase } from '@/services/supabase/client';
import {
  PAYMENT_METHOD_LABELS,
  type CashRegisterSession,
  type PaymentMethod,
  type Sale,
} from '@/services/supabase/types';
import { renderWhatsAppTemplate, sendWhatsAppAndLog } from '@/services/whatsapp';
import { useAuth } from '@/features/auth/context/AuthContext';
import { Card, CardContent } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { Modal } from '@/components/ui/Modal';
import { Input } from '@/components/ui/Input';
import { Select } from '@/components/ui/Select';
import { Spinner } from '@/components/ui/Spinner';
import { CurrencyDisplay } from '@/components/shared/CurrencyDisplay';
import { formatCurrency } from '@/utils/currencies';

export function ReceivablesPanel({
  openSession,
}: {
  openSession: CashRegisterSession | null;
}) {
  const { activeTenant, user } = useAuth();
  const queryClient = useQueryClient();
  const tenantId = activeTenant?.id;

  const [payingSale, setPayingSale] = useState<Sale | null>(null);
  const [amount, setAmount] = useState('');
  const [method, setMethod] = useState<PaymentMethod>('cash');
  const [reference, setReference] = useState('');
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const { data: receivables = [], isLoading } = useQuery({
    queryKey: ['pos', 'receivables', tenantId],
    enabled: Boolean(tenantId),
    queryFn: async () => {
      const { data, error: err } = await supabase
        .from('sales')
        .select('*, client:clients(*), sale_items(*), payments(*)')
        .eq('tenant_id', tenantId!)
        .in('status', ['pending', 'partial'])
        .order('created_at', { ascending: false });
      if (err) throw err;
      return (data as unknown as Sale[]) || [];
    },
  });

  if (!activeTenant) return null;

  const openPaymentModal = (sale: Sale) => {
    setPayingSale(sale);
    setAmount(String(Number(sale.balance_due).toFixed(2)));
    setMethod('cash');
    setReference('');
    setNotes('');
    setError(null);
  };

  const handleRecordPayment = async (e: FormEvent) => {
    e.preventDefault();
    if (!payingSale) return;
    setError(null);

    const parsed = Number(amount) || 0;
    if (parsed <= 0) {
      setError('El monto del abono debe ser mayor a 0.');
      return;
    }

    setSaving(true);
    try {
      const { error: insErr } = await supabase.from('payments').insert({
        tenant_id: activeTenant.id,
        sale_id: payingSale.id,
        client_id: payingSale.client_id,
        cash_register_session_id: openSession?.id || null,
        currency_code: payingSale.currency_code || activeTenant.currency_code,
        amount: parsed,
        payment_method: method,
        is_debt_payment: true,
        reference_number: reference.trim() || null,
        notes: notes.trim() || null,
        received_by: user?.id || null,
      });

      if (insErr) throw insErr;

      setPayingSale(null);
      void queryClient.invalidateQueries({ queryKey: ['pos'] });
      void queryClient.invalidateQueries({ queryKey: ['clients'] });
      void queryClient.invalidateQueries({ queryKey: ['finance'] });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo registrar el abono.');
    } finally {
      setSaving(false);
    }
  };

  const handleWhatsAppReminder = async (sale: Sale) => {
    const phone = sale.client?.whatsapp_phone || sale.client?.phone || '';
    if (!phone) return;
    const template =
      activeTenant.whatsapp_templates?.debt_reminder ||
      'Hola {cliente}, te recordamos que tienes un saldo pendiente de {monto} en {negocio}.';
    const messageBody = renderWhatsAppTemplate(template, {
      cliente: sale.client?.full_name || 'Cliente',
      monto: formatCurrency(Number(sale.balance_due), activeTenant),
      negocio: activeTenant.name,
    });
    await sendWhatsAppAndLog({
      phone,
      messageBody,
      templateKey: 'debt_reminder',
      tenantId: activeTenant.id,
      clientId: sale.client_id,
      sentBy: user?.id ?? null,
    });
  };

  const totalPending = receivables.reduce((sum, s) => sum + Number(s.balance_due), 0);

  return (
    <div className="space-y-4">
      <Card>
        <CardContent className="flex flex-wrap items-center justify-between gap-2 p-4">
          <div>
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Total Cuentas por Cobrar ({receivables.length} tickets abiertos)
            </p>
            <CurrencyDisplay
              amount={totalPending}
              className="text-2xl font-bold text-rose-600 dark:text-rose-400"
            />
          </div>
        </CardContent>
      </Card>

      {isLoading ? (
        <div className="flex justify-center py-12">
          <Spinner size="lg" className="text-brand-600" />
        </div>
      ) : receivables.length === 0 ? (
        <Card>
          <CardContent className="flex flex-col items-center gap-2 p-8 text-center">
            <CheckCircle2 className="h-8 w-8 text-emerald-500" />
            <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
              No hay cuentas por cobrar pendientes
            </p>
          </CardContent>
        </Card>
      ) : (
        <div className="grid gap-3">
          {receivables.map((sale) => {
            const phone = sale.client?.whatsapp_phone || sale.client?.phone;
            const concepts =
              sale.sale_items?.map((i) => i.description).join(', ') || 'Venta';
            return (
              <Card key={sale.id}>
                <CardContent className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="font-semibold text-slate-900 dark:text-white">
                        {sale.client?.full_name || 'Cliente'}
                      </h3>
                      <Badge variant={sale.status === 'partial' ? 'warning' : 'danger'}>
                        {sale.status === 'partial' ? 'Abono parcial' : 'Pendiente total'}
                      </Badge>
                    </div>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      {concepts} · {new Date(sale.created_at).toLocaleDateString('es-DO')}
                    </p>
                    <p className="text-xs text-slate-600 dark:text-slate-300">
                      Total: <CurrencyDisplay amount={Number(sale.total_amount)} /> · Pagado:{' '}
                      <CurrencyDisplay amount={Number(sale.paid_amount)} /> · Resta:{' '}
                      <CurrencyDisplay
                        amount={Number(sale.balance_due)}
                        className="font-bold text-rose-600 dark:text-rose-400"
                      />
                    </p>
                  </div>

                  <div className="flex flex-wrap gap-2">
                    {phone && (
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => void handleWhatsAppReminder(sale)}
                      >
                        <MessageCircle className="h-4 w-4 text-emerald-600" />
                        Recordar
                      </Button>
                    )}
                    <Button size="sm" onClick={() => openPaymentModal(sale)}>
                      <CreditCard className="h-4 w-4" />
                      Registrar abono
                    </Button>
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}

      <Modal
        open={Boolean(payingSale)}
        onClose={() => setPayingSale(null)}
        title={`Registrar Abono — ${payingSale?.client?.full_name || 'Cliente'}`}
        description={
          payingSale
            ? `Saldo actual: ${formatCurrency(Number(payingSale.balance_due), activeTenant)}`
            : undefined
        }
      >
        <form onSubmit={handleRecordPayment} className="space-y-4">
          {error && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm text-rose-700">
              {error}
            </div>
          )}
          <Input
            label={`Monto a abonar (${activeTenant.currency_symbol})`}
            type="number"
            min="0.01"
            step="0.01"
            required
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
          />
          <Select
            label="Método de pago"
            value={method}
            onChange={(e) => setMethod(e.target.value as PaymentMethod)}
          >
            {(Object.keys(PAYMENT_METHOD_LABELS) as PaymentMethod[]).map((m) => (
              <option key={m} value={m}>
                {PAYMENT_METHOD_LABELS[m]}
              </option>
            ))}
          </Select>
          <Input
            label="Referencia (opcional)"
            value={reference}
            onChange={(e) => setReference(e.target.value)}
          />
          <Input
            label="Notas (opcional)"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
          />
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setPayingSale(null)}>
              Cancelar
            </Button>
            <Button type="submit" loading={saving}>
              Guardar abono
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
