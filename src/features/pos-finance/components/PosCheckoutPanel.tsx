import { useEffect, useMemo, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { CheckCircle2, Package, Plus, Receipt, Scissors, Trash2 } from 'lucide-react';
import { supabase } from '@/services/supabase/client';
import {
  PAYMENT_METHOD_LABELS,
  type Appointment,
  type CashRegisterSession,
  type Client,
  type PaymentMethod,
  type Product,
  type Profile,
  type Service,
} from '@/services/supabase/types';
import { useAuth } from '@/features/auth/context/AuthContext';
import { Card, CardContent, CardHeader } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Select } from '@/components/ui/Select';
import { Badge } from '@/components/ui/Badge';
import { CurrencyDisplay } from '@/components/shared/CurrencyDisplay';
import { formatTime12h } from '@/utils/dates';

interface CartItem {
  key: string;
  item_type: 'service' | 'product';
  service_id: string | null;
  product_id: string | null;
  staff_id: string | null;
  description: string;
  quantity: number;
  unit_price: number;
  commission_amount: number;
}

interface CheckoutResult {
  sale_id: string;
  total_amount: number;
  paid_amount: number;
  balance_due: number;
  status: string;
}

export function PosCheckoutPanel({
  initialAppointmentId,
  openSession,
  onClearAppointmentParam,
}: {
  initialAppointmentId: string | null;
  openSession: CashRegisterSession | null;
  onClearAppointmentParam: () => void;
}) {
  const { activeTenant } = useAuth();
  const queryClient = useQueryClient();
  const tenantId = activeTenant?.id;

  const [selectedAppointmentId, setSelectedAppointmentId] = useState<string>(
    initialAppointmentId || ''
  );
  const [clientId, setClientId] = useState<string>('');
  const [cart, setCart] = useState<CartItem[]>([]);
  const [discount, setDiscount] = useState('0');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('cash');
  const [amountPaid, setAmountPaid] = useState('');
  const [amountTouched, setAmountTouched] = useState(false);
  const [referenceNumber, setReferenceNumber] = useState('');
  const [notes, setNotes] = useState('');

  // Quick-add selectors
  const [addServiceId, setAddServiceId] = useState('');
  const [addServiceStaffId, setAddServiceStaffId] = useState('');
  const [addProductId, setAddProductId] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [receipt, setReceipt] = useState<CheckoutResult | null>(null);

  const { data: resources } = useQuery({
    queryKey: ['pos', 'resources', tenantId],
    enabled: Boolean(tenantId),
    queryFn: async () => {
      const [clientsRes, servicesRes, productsRes, staffRes, billedRes, apptsRes] =
        await Promise.all([
          supabase
            .from('clients')
            .select('*')
            .eq('tenant_id', tenantId!)
            .eq('is_active', true)
            .order('full_name'),
          supabase
            .from('services')
            .select('*')
            .eq('tenant_id', tenantId!)
            .eq('is_active', true)
            .order('name'),
          supabase
            .from('products')
            .select('*')
            .eq('tenant_id', tenantId!)
            .eq('is_active', true)
            .eq('product_type', 'retail')
            .order('name'),
          supabase
            .from('profiles')
            .select('*')
            .eq('tenant_id', tenantId!)
            .eq('is_active', true)
            .eq('is_bookable', true)
            .order('full_name'),
          supabase
            .from('sales')
            .select('appointment_id')
            .eq('tenant_id', tenantId!)
            .not('appointment_id', 'is', null)
            .neq('status', 'voided'),
          supabase
            .from('appointments')
            .select(
              '*, client:clients(*), staff:profiles!appointments_staff_id_fkey(*), appointment_services(*)'
            )
            .eq('tenant_id', tenantId!)
            .not('status', 'in', '("cancelled","no_show")')
            .order('start_at', { ascending: false })
            .limit(40),
        ]);

      const billedIds = new Set(
        ((billedRes.data || []) as Array<{ appointment_id: string }>).map(
          (r) => r.appointment_id
        )
      );

      const unbilledAppointments = ((apptsRes.data || []) as unknown as Appointment[]).filter(
        (a) => !billedIds.has(a.id)
      );

      return {
        clients: (clientsRes.data as Client[]) || [],
        services: (servicesRes.data as Service[]) || [],
        products: (productsRes.data as Product[]) || [],
        staff: (staffRes.data as Profile[]) || [],
        unbilledAppointments,
      };
    },
  });

  const clients = resources?.clients ?? [];
  const services = resources?.services ?? [];
  const products = resources?.products ?? [];
  const staff = resources?.staff ?? [];
  const unbilledAppointments = resources?.unbilledAppointments ?? [];

  useEffect(() => {
    if (initialAppointmentId) {
      setSelectedAppointmentId(initialAppointmentId);
    }
  }, [initialAppointmentId]);

  useEffect(() => {
    if (!addServiceId && services.length > 0) setAddServiceId(services[0].id);
    if (!addServiceStaffId && staff.length > 0) setAddServiceStaffId(staff[0].id);
    if (!addProductId && products.length > 0) setAddProductId(products[0].id);
  }, [services, staff, products, addServiceId, addServiceStaffId, addProductId]);

  // Cargar datos cuando se selecciona una cita por cobrar
  useEffect(() => {
    if (!selectedAppointmentId || !resources) return;
    const appt = unbilledAppointments.find((a) => a.id === selectedAppointmentId);
    if (!appt) return;

    setClientId(appt.client_id);
    setDiscount(String(appt.discount_amount || 0));
    setAmountTouched(false);
    setCart(
      (appt.appointment_services || []).map((item, idx) => ({
        key: `appt-svc-${item.id}-${idx}`,
        item_type: 'service',
        service_id: item.service_id,
        product_id: null,
        staff_id: appt.staff_id,
        description: item.service_name_snapshot,
        quantity: 1,
        unit_price: Number(item.unit_price),
        commission_amount: Number(item.calculated_commission),
      }))
    );
  }, [selectedAppointmentId, resources, unbilledAppointments]);

  const subtotal = useMemo(
    () => cart.reduce((sum, item) => sum + item.quantity * item.unit_price, 0),
    [cart]
  );
  const parsedDiscount = Math.max(0, Number(discount) || 0);
  const total = Math.max(0, subtotal - parsedDiscount);

  useEffect(() => {
    if (!amountTouched) {
      setAmountPaid(total.toFixed(2));
    }
  }, [total, amountTouched]);

  if (!activeTenant) return null;

  const parsedPaid = Math.max(0, Number(amountPaid) || 0);
  const appliedPayment = Math.min(parsedPaid, total);
  const changeAmount = Math.max(0, parsedPaid - total);
  const balanceDue = Math.max(0, total - parsedPaid);

  const handleAddService = () => {
    const svc = services.find((s) => s.id === addServiceId);
    if (!svc) return;
    const calcComm =
      svc.commission_type === 'percentage'
        ? (Number(svc.price) * Number(svc.commission_value)) / 100
        : Number(svc.commission_value);

    setCart((prev) => [
      ...prev,
      {
        key: `svc-${svc.id}-${Date.now()}`,
        item_type: 'service',
        service_id: svc.id,
        product_id: null,
        staff_id: addServiceStaffId || null,
        description: svc.name,
        quantity: 1,
        unit_price: Number(svc.price),
        commission_amount: Number(calcComm.toFixed(2)),
      },
    ]);
  };

  const handleAddProduct = () => {
    const prod = products.find((p) => p.id === addProductId);
    if (!prod) return;
    setCart((prev) => {
      const existingIdx = prev.findIndex(
        (i) => i.item_type === 'product' && i.product_id === prod.id
      );
      if (existingIdx >= 0) {
        return prev.map((item, idx) =>
          idx === existingIdx ? { ...item, quantity: item.quantity + 1 } : item
        );
      }
      return [
        ...prev,
        {
          key: `prod-${prod.id}-${Date.now()}`,
          item_type: 'product',
          service_id: null,
          product_id: prod.id,
          staff_id: null,
          description: prod.name,
          quantity: 1,
          unit_price: Number(prod.sale_price),
          commission_amount: 0,
        },
      ];
    });
  };

  const updateItemQty = (key: string, nextQty: number) => {
    if (nextQty <= 0) {
      setCart((prev) => prev.filter((i) => i.key !== key));
      return;
    }
    setCart((prev) =>
      prev.map((item) => {
        if (item.key !== key) return item;
        const unitComm = item.quantity > 0 ? item.commission_amount / item.quantity : 0;
        return {
          ...item,
          quantity: nextQty,
          commission_amount: Number((unitComm * nextQty).toFixed(2)),
        };
      })
    );
  };

  const handleCheckout = async () => {
    setError(null);
    if (cart.length === 0) {
      setError('Agrega al menos un servicio o producto antes de cobrar.');
      return;
    }
    if (balanceDue > 0 && !clientId) {
      setError('Para dejar saldo pendiente (fiado), debes seleccionar un cliente.');
      return;
    }

    setSubmitting(true);
    try {
      const paymentsPayload =
        appliedPayment > 0
          ? [
              {
                amount: Number(appliedPayment.toFixed(2)),
                payment_method: paymentMethod,
                reference_number: referenceNumber.trim() || null,
                notes: notes.trim() || null,
              },
            ]
          : [];

      const { data, error: rpcErr } = await supabase.rpc('process_pos_checkout', {
        p_tenant_id: activeTenant.id,
        p_appointment_id: selectedAppointmentId || null,
        p_client_id: clientId || null,
        p_cash_session_id: openSession?.id || null,
        p_discount_amount: parsedDiscount,
        p_tax_amount: 0,
        p_notes: notes.trim() || null,
        p_items: cart.map((c) => ({
          item_type: c.item_type,
          service_id: c.service_id,
          product_id: c.product_id,
          staff_id: c.staff_id,
          description: c.description,
          quantity: c.quantity,
          unit_price: c.unit_price,
          commission_amount: c.commission_amount,
        })),
        p_payments: paymentsPayload,
      });

      if (rpcErr) throw rpcErr;

      setReceipt(data as CheckoutResult);
      onClearAppointmentParam();
      void queryClient.invalidateQueries({ queryKey: ['pos'] });
      void queryClient.invalidateQueries({ queryKey: ['calendar'] });
      void queryClient.invalidateQueries({ queryKey: ['clients'] });
      void queryClient.invalidateQueries({ queryKey: ['inventory'] });
      void queryClient.invalidateQueries({ queryKey: ['finance'] });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error al procesar el cobro.');
    } finally {
      setSubmitting(false);
    }
  };

  const resetForm = () => {
    setReceipt(null);
    setSelectedAppointmentId('');
    setClientId('');
    setCart([]);
    setDiscount('0');
    setAmountTouched(false);
    setAmountPaid('0.00');
    setReferenceNumber('');
    setNotes('');
    setError(null);
    onClearAppointmentParam();
  };

  if (receipt) {
    return (
      <Card className="mx-auto max-w-lg">
        <CardContent className="space-y-5 p-6 text-center">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-emerald-50 text-emerald-600 dark:bg-emerald-950/60 dark:text-emerald-400">
            <CheckCircle2 className="h-8 w-8" />
          </div>
          <div>
            <h2 className="text-xl font-bold text-slate-900 dark:text-white">
              ¡Cobro Registrado!
            </h2>
            <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
              Las comisiones e inventario ya fueron actualizados automáticamente.
            </p>
          </div>
          <div className="space-y-2 rounded-2xl border border-slate-200 bg-slate-50 p-4 text-sm dark:border-slate-800 dark:bg-slate-950/60">
            <div className="flex justify-between">
              <span className="text-slate-500">Total venta:</span>
              <CurrencyDisplay amount={Number(receipt.total_amount)} className="font-bold" />
            </div>
            <div className="flex justify-between">
              <span className="text-slate-500">Pagado hoy:</span>
              <CurrencyDisplay
                amount={Number(receipt.paid_amount)}
                className="font-semibold text-emerald-600"
              />
            </div>
            <div className="flex justify-between">
              <span className="text-slate-500">Saldo pendiente:</span>
              <CurrencyDisplay
                amount={Number(receipt.balance_due)}
                className={
                  Number(receipt.balance_due) > 0 ? 'font-bold text-rose-600' : 'font-medium'
                }
              />
            </div>
          </div>
          <Button onClick={resetForm} className="w-full">
            Nuevo cobro en caja
          </Button>
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="grid gap-6 lg:grid-cols-3">
      {/* Columna izquierda: Origen, Servicios, Productos y Carrito */}
      <div className="space-y-5 lg:col-span-2">
        {error && (
          <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700 dark:border-rose-900/50 dark:bg-rose-950/50 dark:text-rose-300">
            {error}
          </div>
        )}

        <Card>
          <CardHeader>
            <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
              1. Cita o Venta Directa
            </h2>
          </CardHeader>
          <CardContent className="grid gap-3 sm:grid-cols-2">
            <Select
              label="Cargar cita pendiente de cobro"
              value={selectedAppointmentId}
              onChange={(e) => {
                const val = e.target.value;
                setSelectedAppointmentId(val);
                if (!val) {
                  setCart([]);
                  setAmountTouched(false);
                }
              }}
            >
              <option value="">Venta directa sin cita</option>
              {unbilledAppointments.map((a) => (
                <option key={a.id} value={a.id}>
                  {formatTime12h(a.start_at)} — {a.client?.full_name} ({a.staff?.full_name})
                </option>
              ))}
            </Select>

            <Select
              label="Cliente (obligatorio si queda saldo pendiente)"
              value={clientId}
              onChange={(e) => setClientId(e.target.value)}
            >
              <option value="">Cliente ocasional / Sin asignar</option>
              {clients.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.full_name} {c.whatsapp_phone ? `(${c.whatsapp_phone})` : ''}
                </option>
              ))}
            </Select>
          </CardContent>
        </Card>

        {/* Agregar servicios o productos extra */}
        <Card>
          <CardHeader>
            <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
              2. Agregar Servicios o Productos de Inventario
            </h2>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid gap-2 sm:grid-cols-3">
              <Select
                label="Servicio"
                value={addServiceId}
                onChange={(e) => setAddServiceId(e.target.value)}
              >
                {services.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name} ({activeTenant.currency_symbol} {s.price})
                  </option>
                ))}
              </Select>
              <Select
                label="Profesional (comisión)"
                value={addServiceStaffId}
                onChange={(e) => setAddServiceStaffId(e.target.value)}
              >
                <option value="">Sin profesional</option>
                {staff.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.full_name}
                  </option>
                ))}
              </Select>
              <div className="flex items-end">
                <Button
                  type="button"
                  variant="outline"
                  className="w-full"
                  disabled={!addServiceId}
                  onClick={handleAddService}
                >
                  <Scissors className="h-4 w-4" />
                  Agregar servicio
                </Button>
              </div>
            </div>

            <div className="grid gap-2 border-t border-slate-100 pt-3 dark:border-slate-800 sm:grid-cols-3">
              <div className="sm:col-span-2">
                <Select
                  label="Producto para venta"
                  value={addProductId}
                  onChange={(e) => setAddProductId(e.target.value)}
                >
                  {products.length === 0 && <option value="">Sin productos retail activos</option>}
                  {products.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name} — {activeTenant.currency_symbol} {p.sale_price} (Stock: {p.stock_quantity})
                    </option>
                  ))}
                </Select>
              </div>
              <div className="flex items-end">
                <Button
                  type="button"
                  variant="outline"
                  className="w-full"
                  disabled={!addProductId}
                  onClick={handleAddProduct}
                >
                  <Package className="h-4 w-4" />
                  Agregar producto
                </Button>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Detalle del ticket */}
        <Card>
          <CardHeader>
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                Detalle del Cobro ({cart.length} líneas)
              </h2>
              {cart.length > 0 && (
                <button
                  type="button"
                  onClick={() => setCart([])}
                  className="text-xs font-medium text-rose-600 hover:underline"
                >
                  Vaciar
                </button>
              )}
            </div>
          </CardHeader>
          <CardContent className="p-0">
            {cart.length === 0 ? (
              <p className="p-6 text-center text-sm text-slate-500">
                Selecciona una cita o agrega servicios/productos para iniciar el cobro.
              </p>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {cart.map((item) => (
                  <div
                    key={item.key}
                    className="flex flex-wrap items-center justify-between gap-3 px-5 py-3 text-sm"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <Badge variant={item.item_type === 'service' ? 'brand' : 'info'}>
                          {item.item_type === 'service' ? 'Servicio' : 'Producto'}
                        </Badge>
                        <span className="truncate font-medium text-slate-900 dark:text-white">
                          {item.description}
                        </span>
                      </div>
                      {item.commission_amount > 0 && (
                        <p className="mt-0.5 text-[11px] text-slate-500">
                          Comisión automática:{' '}
                          <CurrencyDisplay amount={item.commission_amount} />
                        </p>
                      )}
                    </div>

                    <div className="flex items-center gap-3">
                      <div className="flex items-center rounded-lg border border-slate-200 dark:border-slate-700">
                        <button
                          type="button"
                          onClick={() => updateItemQty(item.key, item.quantity - 1)}
                          className="px-2 py-1 text-xs font-bold hover:bg-slate-100 dark:hover:bg-slate-800"
                        >
                          -
                        </button>
                        <span className="px-2 text-xs font-semibold">{item.quantity}</span>
                        <button
                          type="button"
                          onClick={() => updateItemQty(item.key, item.quantity + 1)}
                          className="px-2 py-1 text-xs font-bold hover:bg-slate-100 dark:hover:bg-slate-800"
                        >
                          +
                        </button>
                      </div>
                      <CurrencyDisplay
                        amount={item.quantity * item.unit_price}
                        className="w-24 text-right font-semibold"
                      />
                      <button
                        type="button"
                        onClick={() => updateItemQty(item.key, 0)}
                        className="text-slate-400 hover:text-rose-600"
                        aria-label="Quitar"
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
      </div>

      {/* Columna derecha: Resumen de pago */}
      <div className="space-y-4">
        <Card className="sticky top-20">
          <CardHeader>
            <div className="flex items-center gap-2">
              <Receipt className="h-4 w-4 text-brand-600" />
              <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                Resumen de Pago
              </h2>
            </div>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-2 text-sm">
              <div className="flex justify-between text-slate-600 dark:text-slate-400">
                <span>Subtotal</span>
                <CurrencyDisplay amount={subtotal} />
              </div>
              <Input
                label={`Descuento (${activeTenant.currency_symbol})`}
                type="number"
                min="0"
                step="0.01"
                value={discount}
                onChange={(e) => {
                  setDiscount(e.target.value);
                  setAmountTouched(false);
                }}
              />
              <div className="flex justify-between border-t border-slate-100 pt-2 text-lg font-bold text-slate-900 dark:border-slate-800 dark:text-white">
                <span>Total a cobrar</span>
                <CurrencyDisplay amount={total} />
              </div>
            </div>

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

            <Input
              label={`Monto recibido hoy (${activeTenant.currency_symbol})`}
              type="number"
              min="0"
              step="0.01"
              value={amountPaid}
              onChange={(e) => {
                setAmountTouched(true);
                setAmountPaid(e.target.value);
              }}
              hint="Puedes ingresar un monto menor al total para dejar saldo fiado."
            />

            {changeAmount > 0 && (
              <div className="flex justify-between rounded-xl bg-emerald-50 px-3.5 py-2.5 text-sm font-semibold text-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-300">
                <span>Cambio / Devuelta:</span>
                <CurrencyDisplay amount={changeAmount} />
              </div>
            )}

            {balanceDue > 0 && (
              <div className="flex justify-between rounded-xl bg-amber-50 px-3.5 py-2.5 text-sm font-semibold text-amber-800 dark:bg-amber-950/50 dark:text-amber-300">
                <span>Saldo pendiente (Fiado):</span>
                <CurrencyDisplay amount={balanceDue} />
              </div>
            )}

            <Input
              label="Referencia / Voucher (opcional)"
              placeholder="# autorización o transferencia"
              value={referenceNumber}
              onChange={(e) => setReferenceNumber(e.target.value)}
            />

            <Input
              label="Notas del ticket (opcional)"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
            />

            <Button
              className="w-full"
              size="lg"
              loading={submitting}
              disabled={cart.length === 0}
              onClick={() => void handleCheckout()}
            >
              <Plus className="h-4 w-4" />
              Confirmar Cobro
            </Button>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
