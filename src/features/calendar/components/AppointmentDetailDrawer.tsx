import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  CalendarClock,
  CheckCheck,
  Clock,
  MessageCircle,
  Pencil,
  Receipt,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { supabase } from '@/services/supabase/client';
import {
  APPOINTMENT_STATUS_META,
  type Appointment,
  type AppointmentStatus,
} from '@/services/supabase/types';
import {
  renderWhatsAppTemplate,
  sendWhatsAppAndLog,
  type WhatsAppTemplateKey,
} from '@/services/whatsapp';
import { useAuth } from '@/features/auth/context/AuthContext';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { CurrencyDisplay } from '@/components/shared/CurrencyDisplay';
import { formatFullDateEs, formatShortDateEs, formatTime12h } from '@/utils/dates';
import { cn } from '@/utils/cn';

interface Props {
  appointment: Appointment | null;
  onClose: () => void;
  onEdit: (appointment: Appointment) => void;
  onMutated: () => void;
}

const STATUS_ORDER: AppointmentStatus[] = [
  'pending',
  'confirmed',
  'in_progress',
  'completed',
  'cancelled',
  'no_show',
];

export function AppointmentDetailDrawer({
  appointment,
  onClose,
  onEdit,
  onMutated,
}: Props) {
  const { activeTenant, effectiveRole, user } = useAuth();
  const navigate = useNavigate();

  const [updatingStatus, setUpdatingStatus] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!appointment || !activeTenant) return null;

  const canManage = effectiveRole === 'admin' || effectiveRole === 'cashier';
  const canDelete = effectiveRole === 'admin';
  const meta = APPOINTMENT_STATUS_META[appointment.status];
  const clientPhone =
    appointment.client?.whatsapp_phone || appointment.client?.phone || '';

  const serviceSummary =
    appointment.appointment_services?.map((s) => s.service_name_snapshot).join(', ') ||
    'Servicio';

  const handleStatusChange = async (nextStatus: AppointmentStatus) => {
    if (nextStatus === appointment.status) return;
    setError(null);
    setUpdatingStatus(true);
    try {
      const { error: updErr } = await supabase
        .from('appointments')
        .update({ status: nextStatus })
        .eq('id', appointment.id)
        .eq('tenant_id', activeTenant.id);
      if (updErr) throw updErr;
      onMutated();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo cambiar el estado.');
    } finally {
      setUpdatingStatus(false);
    }
  };

  const handleWhatsApp = async (templateKey: Extract<WhatsAppTemplateKey, 'reminder' | 'confirmation'>) => {
    if (!clientPhone) {
      setError('Este cliente no tiene número de WhatsApp registrado.');
      return;
    }
    setError(null);

    const template =
      activeTenant.whatsapp_templates?.[templateKey] ||
      'Hola {cliente}, te recordamos tu cita de {servicio} el {fecha} a las {hora} en {negocio}.';

    const messageBody = renderWhatsAppTemplate(template, {
      cliente: appointment.client?.full_name || 'Cliente',
      servicio: serviceSummary,
      fecha: formatShortDateEs(appointment.start_at),
      hora: formatTime12h(appointment.start_at),
      profesional: appointment.staff?.full_name || 'nuestro equipo',
      negocio: activeTenant.name,
    });

    await sendWhatsAppAndLog({
      phone: clientPhone,
      messageBody,
      templateKey,
      tenantId: activeTenant.id,
      appointmentId: appointment.id,
      clientId: appointment.client_id,
      sentBy: user?.id ?? null,
    });

    await supabase
      .from('appointments')
      .update({ whatsapp_reminder_sent_at: new Date().toISOString() })
      .eq('id', appointment.id)
      .eq('tenant_id', activeTenant.id);

    onMutated();
  };

  const handleDelete = async () => {
    setDeleting(true);
    setError(null);
    try {
      const { error: delErr } = await supabase
        .from('appointments')
        .delete()
        .eq('id', appointment.id)
        .eq('tenant_id', activeTenant.id);
      if (delErr) throw delErr;
      onMutated();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo eliminar la cita.');
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      <div
        className="fixed inset-0 bg-slate-950/50 backdrop-blur-xs"
        onClick={onClose}
        aria-hidden="true"
      />
      <aside className="relative z-10 flex h-full w-full max-w-md flex-col border-l border-slate-200 bg-white shadow-2xl dark:border-slate-800 dark:bg-slate-900">
        {/* Header */}
        <div className="flex items-start justify-between border-b border-slate-100 p-5 dark:border-slate-800">
          <div className="space-y-1.5">
            <Badge variant={meta.badgeVariant}>{meta.label}</Badge>
            <h2 className="text-lg font-bold text-slate-900 dark:text-white">
              {appointment.client?.full_name || 'Cliente'}
            </h2>
            <p className="flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
              <Clock className="h-3.5 w-3.5" />
              <span className="capitalize">{formatFullDateEs(appointment.start_at)}</span>
            </p>
            <p className="text-sm font-semibold text-brand-600 dark:text-brand-400">
              {formatTime12h(appointment.start_at)} — {formatTime12h(appointment.end_at)}
            </p>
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

        {/* Body */}
        <div className="flex-1 space-y-5 overflow-y-auto p-5">
          {error && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm text-rose-700 dark:border-rose-900/50 dark:bg-rose-950/50 dark:text-rose-300">
              {error}
            </div>
          )}

          {/* Profesional asignado */}
          <div className="flex items-center gap-3 rounded-xl border border-slate-200 p-3 dark:border-slate-800">
            <span
              className="h-3.5 w-3.5 shrink-0 rounded-full"
              style={{ backgroundColor: appointment.staff?.calendar_color || '#4F46E5' }}
            />
            <div>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">Profesional</p>
              <p className="text-sm font-semibold text-slate-900 dark:text-white">
                {appointment.staff?.full_name || 'Profesional'}
              </p>
            </div>
          </div>

          {/* Preferencias del cliente si existen */}
          {appointment.client?.preferences_notes && (
            <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-3 dark:border-amber-900/50 dark:bg-amber-950/30">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-amber-800 dark:text-amber-300">
                <Sparkles className="h-3.5 w-3.5" />
                Preferencias / Alergias del cliente
              </div>
              <p className="mt-1 text-xs text-amber-950 dark:text-amber-100">
                {appointment.client.preferences_notes}
              </p>
            </div>
          )}

          {/* Desglose de servicios */}
          <div className="space-y-2">
            <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Servicios incluidos
            </p>
            <div className="divide-y divide-slate-100 rounded-xl border border-slate-200 dark:divide-slate-800 dark:border-slate-800">
              {(appointment.appointment_services || []).map((item) => (
                <div key={item.id} className="flex items-center justify-between px-3.5 py-2.5 text-sm">
                  <div>
                    <p className="font-medium text-slate-900 dark:text-white">
                      {item.service_name_snapshot}
                    </p>
                    <p className="text-xs text-slate-500">{item.duration_minutes} min</p>
                  </div>
                  <CurrencyDisplay
                    amount={Number(item.unit_price)}
                    className="font-semibold text-slate-900 dark:text-white"
                  />
                </div>
              ))}
              <div className="flex items-center justify-between bg-slate-50 px-3.5 py-2.5 text-sm font-bold dark:bg-slate-800/60">
                <span>Total</span>
                <CurrencyDisplay amount={Number(appointment.total_amount)} />
              </div>
            </div>
          </div>

          {/* Notas */}
          {(appointment.client_notes || appointment.internal_notes) && (
            <div className="space-y-1.5 rounded-xl bg-slate-50 p-3 text-xs text-slate-600 dark:bg-slate-800/50 dark:text-slate-300">
              {appointment.client_notes && (
                <p>
                  <strong>Nota cita:</strong> {appointment.client_notes}
                </p>
              )}
              {appointment.internal_notes && (
                <p>
                  <strong>Nota interna:</strong> {appointment.internal_notes}
                </p>
              )}
            </div>
          )}

          {/* Cambiar estado rápido */}
          <div className="space-y-2">
            <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Cambiar estado
            </p>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
              {STATUS_ORDER.map((st) => {
                const stMeta = APPOINTMENT_STATUS_META[st];
                const isCurrent = appointment.status === st;
                return (
                  <button
                    key={st}
                    type="button"
                    disabled={updatingStatus || isCurrent}
                    onClick={() => void handleStatusChange(st)}
                    className={cn(
                      'flex items-center gap-1.5 rounded-xl border px-2.5 py-2 text-xs font-medium transition-colors',
                      isCurrent
                        ? 'border-brand-600 bg-brand-50 text-brand-700 dark:border-brand-400 dark:bg-brand-950/60 dark:text-brand-300'
                        : 'border-slate-200 text-slate-700 hover:bg-slate-50 dark:border-slate-800 dark:text-slate-300 dark:hover:bg-slate-800'
                    )}
                  >
                    <span className={`h-2 w-2 rounded-full ${stMeta.dotClass}`} />
                    {stMeta.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Recordatorios WhatsApp 1-clic */}
          <div className="space-y-2 rounded-xl border border-emerald-200/80 bg-emerald-50/40 p-3.5 dark:border-emerald-900/50 dark:bg-emerald-950/20">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-emerald-800 dark:text-emerald-300">
                WhatsApp en 1 clic
              </span>
              {appointment.whatsapp_reminder_sent_at && (
                <span className="inline-flex items-center gap-1 text-[11px] text-emerald-700 dark:text-emerald-400">
                  <CheckCheck className="h-3.5 w-3.5" />
                  Enviado {formatTime12h(appointment.whatsapp_reminder_sent_at)}
                </span>
              )}
            </div>
            <div className="flex flex-wrap gap-2">
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={!clientPhone}
                onClick={() => void handleWhatsApp('reminder')}
              >
                <MessageCircle className="h-4 w-4 text-emerald-600" />
                Recordatorio
              </Button>
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={!clientPhone}
                onClick={() => void handleWhatsApp('confirmation')}
              >
                <MessageCircle className="h-4 w-4 text-emerald-600" />
                Confirmación
              </Button>
            </div>
          </div>
        </div>

        {/* Footer Actions */}
        {canManage && (
          <div className="space-y-2 border-t border-slate-100 p-4 dark:border-slate-800">
            <div className="flex flex-wrap gap-2">
              <Button
                className="flex-1"
                onClick={() => {
                  onClose();
                  navigate(`/app/pos?appointmentId=${appointment.id}`);
                }}
              >
                <Receipt className="h-4 w-4" />
                Cobrar (POS)
              </Button>
              <Button
                variant="outline"
                className="flex-1"
                onClick={() => onEdit(appointment)}
              >
                <CalendarClock className="h-4 w-4" />
                Reprogramar
              </Button>
              <Button
                variant="ghost"
                aria-label="Editar cita"
                onClick={() => onEdit(appointment)}
              >
                <Pencil className="h-4 w-4" />
              </Button>
            </div>

            {canDelete && (
              confirmDelete ? (
                <div className="flex items-center justify-between rounded-xl bg-rose-50 px-3 py-2 text-xs dark:bg-rose-950/40">
                  <span className="font-medium text-rose-700 dark:text-rose-300">
                    ¿Eliminar esta cita permanentemente?
                  </span>
                  <div className="flex gap-1.5">
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => setConfirmDelete(false)}
                    >
                      No
                    </Button>
                    <Button
                      size="sm"
                      variant="danger"
                      loading={deleting}
                      onClick={() => void handleDelete()}
                    >
                      Sí, eliminar
                    </Button>
                  </div>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmDelete(true)}
                  className="flex w-full items-center justify-center gap-1.5 py-1 text-xs font-medium text-rose-600 hover:underline dark:text-rose-400"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Eliminar cita
                </button>
              )
            )}
          </div>
        )}
      </aside>
    </div>
  );
}
