import { Calendar, CheckCheck, Plus } from 'lucide-react';
import {
  APPOINTMENT_STATUS_META,
  type Appointment,
} from '@/services/supabase/types';
import {
  formatTime12h,
  getWeekDates,
  isSameLocalDay,
  toLocalDateKey,
} from '@/utils/dates';
import { Badge } from '@/components/ui/Badge';
import { Card, CardContent } from '@/components/ui/Card';
import { CurrencyDisplay } from '@/components/shared/CurrencyDisplay';
import { cn } from '@/utils/cn';

interface Props {
  anchorDate: Date;
  appointments: Appointment[];
  canManage: boolean;
  onSelectDate: (date: Date) => void;
  onSelectAppointment: (appointment: Appointment) => void;
  onNewAppointment: (dateKey: string) => void;
}

const WEEKDAY_SHORT = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'];

export function MobileDayAgenda({
  anchorDate,
  appointments,
  canManage,
  onSelectDate,
  onSelectAppointment,
  onNewAppointment,
}: Props) {
  const weekDays = getWeekDates(anchorDate);
  const today = new Date();
  const selectedKey = toLocalDateKey(anchorDate);

  const dayAppointments = appointments.filter((a) =>
    isSameLocalDay(new Date(a.start_at), anchorDate)
  );

  return (
    <div className="space-y-4 md:hidden">
      {/* Selector rápido semanal de fechas */}
      <div className="grid grid-cols-7 gap-1 rounded-2xl border border-slate-200 bg-white p-1.5 dark:border-slate-800 dark:bg-slate-900">
        {weekDays.map((day) => {
          const isSelected = isSameLocalDay(day, anchorDate);
          const isToday = isSameLocalDay(day, today);
          return (
            <button
              key={toLocalDateKey(day)}
              type="button"
              onClick={() => onSelectDate(day)}
              className={cn(
                'flex flex-col items-center rounded-xl py-2 transition-colors',
                isSelected
                  ? 'bg-brand-600 text-white'
                  : isToday
                    ? 'bg-brand-50 text-brand-700 dark:bg-brand-950/60 dark:text-brand-300'
                    : 'text-slate-600 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800'
              )}
            >
              <span className="text-[10px] font-medium uppercase">
                {WEEKDAY_SHORT[day.getDay()]}
              </span>
              <span className="mt-0.5 text-sm font-bold">{day.getDate()}</span>
            </button>
          );
        })}
      </div>

      {/* Tarjetas de citas del día */}
      {dayAppointments.length === 0 ? (
        <Card>
          <CardContent className="flex flex-col items-center gap-2 p-8 text-center">
            <Calendar className="h-8 w-8 text-slate-300 dark:text-slate-700" />
            <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
              No hay citas para este día
            </p>
            {canManage && (
              <button
                type="button"
                onClick={() => onNewAppointment(selectedKey)}
                className="text-xs font-semibold text-brand-600 hover:underline dark:text-brand-400"
              >
                + Agendar una cita ahora
              </button>
            )}
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-2.5">
          {dayAppointments.map((appt) => {
            const meta = APPOINTMENT_STATUS_META[appt.status];
            const serviceNames =
              appt.appointment_services?.map((s) => s.service_name_snapshot).join(', ') ||
              'Servicios';
            return (
              <button
                key={appt.id}
                type="button"
                onClick={() => onSelectAppointment(appt)}
                className={cn(
                  'w-full rounded-2xl border border-slate-200/80 border-l-4 p-3.5 text-left shadow-xs transition-transform active:scale-[0.99] dark:border-slate-800',
                  meta.cardClass
                )}
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="text-xs font-bold">
                      {formatTime12h(appt.start_at)} — {formatTime12h(appt.end_at)}
                    </p>
                    <p className="mt-0.5 text-sm font-semibold">
                      {appt.client?.full_name || 'Cliente'}
                    </p>
                  </div>
                  <Badge variant={meta.badgeVariant}>{meta.label}</Badge>
                </div>

                <p className="mt-1.5 text-xs opacity-90">{serviceNames}</p>

                <div className="mt-2.5 flex items-center justify-between text-xs opacity-80">
                  <span className="inline-flex items-center gap-1.5">
                    <span
                      className="h-2.5 w-2.5 rounded-full"
                      style={{ backgroundColor: appt.staff?.calendar_color || '#4F46E5' }}
                    />
                    {appt.staff?.full_name}
                  </span>
                  <div className="flex items-center gap-2">
                    {appt.whatsapp_reminder_sent_at && (
                      <CheckCheck className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                    )}
                    <CurrencyDisplay amount={Number(appt.total_amount)} className="font-bold" />
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      )}

      {/* Botón flotante para agendar en móvil */}
      {canManage && (
        <button
          type="button"
          onClick={() => onNewAppointment(selectedKey)}
          aria-label="Nueva cita"
          className="fixed bottom-20 right-4 z-20 flex h-13 w-13 items-center justify-center rounded-full bg-brand-600 text-white shadow-lg transition-transform active:scale-95 md:hidden"
        >
          <Plus className="h-6 w-6" />
        </button>
      )}
    </div>
  );
}
