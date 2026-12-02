import { useEffect, useState, type FormEvent } from 'react';
import { CalendarPlus } from 'lucide-react';
import { supabase } from '@/services/supabase/client';
import type {
  BillingCycle,
  SubscriptionPlan,
  SubscriptionStatus,
  TenantWithSubscription,
} from '@/services/supabase/types';
import { SUBSCRIPTION_STATUS_LABELS } from '@/services/supabase/types';
import { useAuth } from '@/features/auth/context/AuthContext';
import { Modal } from '@/components/ui/Modal';
import { Select } from '@/components/ui/Select';
import { Input } from '@/components/ui/Input';
import { Button } from '@/components/ui/Button';

interface Props {
  tenant: TenantWithSubscription | null;
  plans: SubscriptionPlan[];
  onClose: () => void;
  onSaved: () => void;
}

function toDateInputValue(iso: string | null | undefined): string {
  if (!iso) return '';
  return iso.slice(0, 10);
}

export function TenantSubscriptionModal({ tenant, plans, onClose, onSaved }: Props) {
  const { user } = useAuth();

  const [planId, setPlanId] = useState('');
  const [status, setStatus] = useState<SubscriptionStatus>('trialing');
  const [billingCycle, setBillingCycle] = useState<BillingCycle>('monthly');
  const [periodEnd, setPeriodEnd] = useState('');
  const [customPrice, setCustomPrice] = useState('');
  const [adminNotes, setAdminNotes] = useState('');
  const [recordPayment, setRecordPayment] = useState(false);
  const [paymentAmount, setPaymentAmount] = useState('39');
  const [paymentMethod, setPaymentMethod] = useState('transfer');
  const [paymentRef, setPaymentRef] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!tenant) return;
    const sub = tenant.subscription;
    setPlanId(sub?.plan_id || plans[0]?.id || '');
    setStatus(sub?.status || 'trialing');
    setBillingCycle(sub?.billing_cycle || 'monthly');
    setPeriodEnd(
      toDateInputValue(sub?.current_period_end) ||
        toDateInputValue(new Date(Date.now() + 14 * 86400000).toISOString())
    );
    setCustomPrice(sub?.custom_price !== null && sub?.custom_price !== undefined ? String(sub.custom_price) : '');
    setAdminNotes(sub?.admin_notes || '');
    setRecordPayment(false);
    const defaultAmt =
      sub?.custom_price ??
      (sub?.billing_cycle === 'yearly' ? sub?.plan?.price_yearly : sub?.plan?.price_monthly) ??
      plans[0]?.price_monthly ??
      29;
    setPaymentAmount(String(defaultAmt));
    setPaymentMethod('transfer');
    setPaymentRef('');
    setError(null);
  }, [tenant, plans]);

  if (!tenant) return null;

  const extendDays = (days: number) => {
    const base = periodEnd ? new Date(`${periodEnd}T12:00:00Z`) : new Date();
    const target = base.getTime() < Date.now() ? new Date() : base;
    target.setDate(target.getDate() + days);
    setPeriodEnd(target.toISOString().slice(0, 10));
  };

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);

    try {
      const periodEndIso = periodEnd
        ? new Date(`${periodEnd}T23:59:59Z`).toISOString()
        : new Date(Date.now() + 30 * 86400000).toISOString();

      const payload = {
        tenant_id: tenant.id,
        plan_id: planId,
        status,
        billing_cycle: billingCycle,
        current_period_end: periodEndIso,
        trial_ends_at: status === 'trialing' ? periodEndIso : tenant.subscription?.trial_ends_at || null,
        custom_price: customPrice.trim() ? Number(customPrice) : null,
        admin_notes: adminNotes.trim() || null,
        updated_by: user?.id || null,
      };

      const { data: upsertedSub, error: upsertErr } = await supabase
        .from('tenant_subscriptions')
        .upsert(payload, { onConflict: 'tenant_id' })
        .select('id')
        .single();

      if (upsertErr) throw upsertErr;

      if (recordPayment && Number(paymentAmount) > 0 && upsertedSub) {
        const { error: payErr } = await supabase.from('subscription_payments').insert({
          tenant_id: tenant.id,
          subscription_id: (upsertedSub as { id: string }).id,
          amount: Number(paymentAmount),
          currency_code: 'USD',
          payment_method: paymentMethod,
          reference_number: paymentRef.trim() || null,
          period_start: tenant.subscription?.current_period_start || new Date().toISOString(),
          period_end: periodEndIso,
          notes: adminNotes.trim() || null,
          recorded_by: user?.id || null,
        });
        if (payErr) throw payErr;

        await supabase.rpc('log_super_admin_action', {
          p_target_tenant_id: tenant.id,
          p_action: 'record_subscription_payment',
          p_metadata: { amount: Number(paymentAmount), payment_method: paymentMethod },
        });
      }

      await supabase.rpc('log_super_admin_action', {
        p_target_tenant_id: tenant.id,
        p_action: 'update_subscription',
        p_metadata: { status, plan_id: planId, period_end: periodEndIso },
      });

      onSaved();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo actualizar la suscripción.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open={Boolean(tenant)}
      onClose={onClose}
      title={`Suscripción: ${tenant.name}`}
      description={`Slug: /${tenant.slug} · Moneda local: ${tenant.currency_symbol} (${tenant.currency_code})`}
    >
      <form onSubmit={handleSave} className="space-y-4">
        {error && (
          <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm text-rose-700 dark:border-rose-900/50 dark:bg-rose-950/50 dark:text-rose-300">
            {error}
          </div>
        )}

        <div className="grid gap-3 sm:grid-cols-2">
          <Select label="Plan" value={planId} onChange={(e) => setPlanId(e.target.value)}>
            {plans.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name} (${p.price_monthly}/mes)
              </option>
            ))}
          </Select>

          <Select
            label="Estado de suscripción"
            value={status}
            onChange={(e) => setStatus(e.target.value as SubscriptionStatus)}
          >
            {(Object.keys(SUBSCRIPTION_STATUS_LABELS) as SubscriptionStatus[]).map((s) => (
              <option key={s} value={s}>
                {SUBSCRIPTION_STATUS_LABELS[s]}
              </option>
            ))}
          </Select>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <Select
            label="Ciclo de facturación"
            value={billingCycle}
            onChange={(e) => setBillingCycle(e.target.value as BillingCycle)}
          >
            <option value="monthly">Mensual</option>
            <option value="yearly">Anual</option>
            <option value="custom">Personalizado</option>
          </Select>

          <Input
            label="Precio personalizado (USD, opcional)"
            type="number"
            min="0"
            step="0.01"
            placeholder="Dejar vacío para usar tarifa del plan"
            value={customPrice}
            onChange={(e) => setCustomPrice(e.target.value)}
          />
        </div>

        <div className="space-y-2">
          <Input
            label="Vencimiento del período actual"
            type="date"
            required
            value={periodEnd}
            onChange={(e) => setPeriodEnd(e.target.value)}
          />
          <div className="flex flex-wrap gap-2">
            {[
              { label: '+7 días', days: 7 },
              { label: '+15 días', days: 15 },
              { label: '+30 días', days: 30 },
              { label: '+1 año', days: 365 },
            ].map((btn) => (
              <Button
                key={btn.days}
                type="button"
                size="sm"
                variant="outline"
                onClick={() => extendDays(btn.days)}
              >
                <CalendarPlus className="h-3.5 w-3.5" />
                {btn.label}
              </Button>
            ))}
          </div>
        </div>

        <div className="space-y-3 rounded-xl border border-slate-200 p-3.5 dark:border-slate-800">
          <label className="flex cursor-pointer items-center justify-between">
            <span className="text-sm font-medium text-slate-900 dark:text-white">
              Registrar pago de suscripción al guardar
            </span>
            <input
              type="checkbox"
              checked={recordPayment}
              onChange={(e) => setRecordPayment(e.target.checked)}
              className="h-4 w-4 rounded border-slate-300 text-brand-600"
            />
          </label>
          {recordPayment && (
            <div className="grid gap-3 pt-1 sm:grid-cols-3">
              <Input
                label="Monto (USD)"
                type="number"
                min="0.01"
                step="0.01"
                value={paymentAmount}
                onChange={(e) => setPaymentAmount(e.target.value)}
              />
              <Select
                label="Método"
                value={paymentMethod}
                onChange={(e) => setPaymentMethod(e.target.value)}
              >
                <option value="transfer">Transferencia</option>
                <option value="card">Tarjeta</option>
                <option value="cash">Efectivo</option>
                <option value="stripe">Stripe</option>
                <option value="paypal">PayPal</option>
              </Select>
              <Input
                label="Referencia"
                placeholder="# recibo"
                value={paymentRef}
                onChange={(e) => setPaymentRef(e.target.value)}
              />
            </div>
          )}
        </div>

        <div className="space-y-1.5">
          <label className="block text-sm font-medium text-slate-700 dark:text-slate-300">
            Notas internas de soporte / cobranza
          </label>
          <textarea
            rows={3}
            value={adminNotes}
            onChange={(e) => setAdminNotes(e.target.value)}
            placeholder="Ej. Pagó por transferencia, pendiente comprobante..."
            className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
          />
        </div>

        <div className="flex justify-end gap-2 border-t border-slate-100 pt-4 dark:border-slate-800">
          <Button type="button" variant="outline" onClick={onClose}>
            Cancelar
          </Button>
          <Button type="submit" loading={saving}>
            Guardar suscripción
          </Button>
        </div>
      </form>
    </Modal>
  );
}
