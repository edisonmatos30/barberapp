import { useQuery } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import {
  CalendarPlus,
  MessageCircle,
  Pencil,
  Phone,
  Sparkles,
  X,
} from 'lucide-react';
import { supabase } from '@/services/supabase/client';
import {
  APPOINTMENT_STATUS_META,
  type Appointment,
  type ClientCrmSummary,
} from '@/services/supabase/types';
import {
  buildWhatsAppUrl,
  renderWhatsAppTemplate,
  sendWhatsAppAndLog,
} from '@/services/whatsapp';
import { useAuth } from '@/features/auth/context/AuthContext';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { Spinner } from '@/components/ui/Spinner';
import { CurrencyDisplay } from '@/components/shared/CurrencyDisplay';
import { formatCurrency } from '@/utils/currencies';
import { formatShortDateEs, formatTime12h } from '@/utils/dates';

interface Props {
  client: ClientCrmSummary | null;
  onClose: () => void;
  onEdit: (client: ClientCrmSummary) => void;
}

export function ClientDetailDrawer({ client, onClose, onEdit }: Props) {
  const { activeTenant, user } = useAuth();
  const navigate = useNavigate();

  const { data: history = [], isLoading } = useQuery({
    queryKey: ['clients', 'history', activeTenant?.id, client?.id],
    enabled: Boolean(activeTenant?.id && client?.id),
    queryFn: async () => {
      const { data, error } = await supabase
        .from('appointments')
        .select(
          '*, staff:profiles!appointments_staff_id_fkey(id, full_name, calendar_color), appointment_services(*)'
        )
        .eq('tenant_id', activeTenant!.id)
        .eq('client_id', client!.id)
        .order('start_at', { ascending: false })
        .limit(25);
      if (error) throw error;
      return (data as unknown as Appointment[]) || [];
    },
  });

  if (!client || !activeTenant) return null;

  const phoneForWa = client.whatsapp_phone || client.phone || '';

  const handleWhatsApp = async () => {
    if (client.pending_balance > 0) {
      const template =
        activeTenant.whatsapp_templates?.debt_reminder ||
        'Hola {cliente}, te recordamos que tienes un saldo pendiente de {monto} en {negocio}.';
      const body = renderWhatsAppTemplate(template, {
        cliente: client.full_name,
        monto: formatCurrency(client.pending_balance, activeTenant),
        negocio: activeTenant.name,
      });
      await sendWhatsAppAndLog({
        phone: phoneForWa,
        messageBody: body,
        templateKey: 'debt_reminder',
        tenantId: activeTenant.id,
        clientId: client.id,
        sentBy: user?.id ?? null,
      });
    } else {
      window.open(buildWhatsAppUrl(phoneForWa, `Hola ${client.full_name}, te saludamos de ${activeTenant.name}.`), '_blank', 'noopener,noreferrer');
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      <div
        className="fixed inset-0 bg-slate-950/50 backdrop-blur-xs"
        onClick={onClose}
        aria-hidden="true"
      />
      <aside className="relative z-10 flex h-full w-full max-w-lg flex-col border-l border-slate-200 bg-white shadow-2xl dark:border-slate-800 dark:bg-slate-900">
        {/* Header */}
        <div className="flex items-start justify-between border-b border-slate-100 p-5 dark:border-slate-800">
          <div className="space-y-1">
            <h2 className="text-lg font-bold text-slate-900 dark:text-white">
              {client.full_name}
            </h2>
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
              {phoneForWa && (
                <span className="inline-flex items-center gap-1">
                  <Phone className="h-3.5 w-3.5" />
                  {phoneForWa}
                </span>
              )}
              {client.email && <span>· {client.email}</span>}
            </div>
            {client.tags && client.tags.length > 0 && (
              <div className="flex flex-wrap gap-1 pt-1">
                {client.tags.map((tag) => (
                  <Badge key={tag} variant="brand">
                    {tag}
                  </Badge>
                ))}
              </div>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar detalle"
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Content */}
        <div className="flex-1 space-y-5 overflow-y-auto p-5">
          {/* KPIs */}
          <div className="grid grid-cols-3 gap-2.5">
            <div className="rounded-xl border border-slate-200 p-3 dark:border-slate-800">
              <p className="text-[11px] text-slate-500 dark:text-slate-400">Total gastado</p>
              <CurrencyDisplay
                amount={Number(client.total_spent)}
                className="mt-0.5 block text-sm font-bold text-slate-900 dark:text-white"
              />
            </div>
            <div className="rounded-xl border border-slate-200 p-3 dark:border-slate-800">
              <p className="text-[11px] text-slate-500 dark:text-slate-400">Saldo pendiente</p>
              <CurrencyDisplay
                amount={Number(client.pending_balance)}
                className={`mt-0.5 block text-sm font-bold ${
                  Number(client.pending_balance) > 0
                    ? 'text-rose-600 dark:text-rose-400'
                    : 'text-emerald-600 dark:text-emerald-400'
                }`}
              />
            </div>
            <div className="rounded-xl border border-slate-200 p-3 dark:border-slate-800">
              <p className="text-[11px] text-slate-500 dark:text-slate-400">Citas</p>
              <p className="mt-0.5 text-sm font-bold text-slate-900 dark:text-white">
                {client.total_appointments}
              </p>
            </div>
          </div>

          {/* Preferencias / Alergias */}
          {client.preferences_notes && (
            <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-3.5 dark:border-amber-900/50 dark:bg-amber-950/30">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-amber-800 dark:text-amber-300">
                <Sparkles className="h-3.5 w-3.5" />
                Preferencias y notas importantes
              </div>
              <p className="mt-1 text-sm text-amber-950 dark:text-amber-100">
                {client.preferences_notes}
              </p>
            </div>
          )}

          {/* Acciones rápidas */}
          <div className="flex flex-wrap gap-2">
            <Button
              size="sm"
              onClick={() => {
                onClose();
                navigate(`/app/calendar?newClientId=${client.id}`);
              }}
            >
              <CalendarPlus className="h-4 w-4" />
              Agendar cita
            </Button>
            {phoneForWa && (
              <Button size="sm" variant="outline" onClick={() => void handleWhatsApp()}>
                <MessageCircle className="h-4 w-4 text-emerald-600" />
                {client.pending_balance > 0 ? 'Cobrar saldo por WhatsApp' : 'Escribir por WhatsApp'}
              </Button>
            )}
            <Button size="sm" variant="ghost" onClick={() => onEdit(client)}>
              <Pencil className="h-4 w-4" />
              Editar
            </Button>
          </div>

          {/* Historial de citas */}
          <div className="space-y-3">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
              Historial de citas
            </h3>
            {isLoading ? (
              <div className="flex justify-center py-8">
                <Spinner className="text-brand-600" />
              </div>
            ) : history.length === 0 ? (
              <p className="rounded-xl border border-dashed border-slate-200 p-4 text-center text-xs text-slate-500 dark:border-slate-800">
                Este cliente aún no tiene citas registradas.
              </p>
            ) : (
              <div className="space-y-2.5">
                {history.map((appt) => {
                  const meta = APPOINTMENT_STATUS_META[appt.status];
                  const serviceNames =
                    appt.appointment_services?.map((s) => s.service_name_snapshot).join(', ') ||
                    'Servicios';
                  return (
                    <div
                      key={appt.id}
                      className="rounded-xl border border-slate-200 p-3 dark:border-slate-800"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-slate-900 dark:text-white">
                          {formatShortDateEs(appt.start_at)} · {formatTime12h(appt.start_at)}
                        </span>
                        <Badge variant={meta.badgeVariant}>{meta.label}</Badge>
                      </div>
                      <p className="mt-1 text-sm text-slate-700 dark:text-slate-300">
                        {serviceNames}
                      </p>
                      <div className="mt-1.5 flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                        <span>Con: {appt.staff?.full_name || 'Profesional'}</span>
                        <CurrencyDisplay
                          amount={Number(appt.total_amount)}
                          className="font-semibold text-slate-800 dark:text-slate-200"
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </aside>
    </div>
  );
}
