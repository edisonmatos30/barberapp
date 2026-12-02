import {
  APPOINTMENT_STATUS_META,
  type Appointment,
  type Profile,
} from '@/services/supabase/types';
import {
  formatTime12h,
  getMinutesSinceMidnight,
  isSameLocalDay,
  toLocalDateKey,
} from '@/utils/dates';
import { cn } from '@/utils/cn';

const START_HOUR = 7;
const END_HOUR = 21;
const HOUR_HEIGHT = 68;
const HOURS = Array.from({ length: END_HOUR - START_HOUR + 1 }, (_, i) => START_HOUR + i);

interface Props {
  anchorDate: Date;
  appointments: Appointment[];
  staffColumns: Profile[];
  canManage: boolean;
  onSelectAppointment: (appointment: Appointment) => void;
  onSlotClick: (dateKey: string, timeHHMM: string, staffId: string) => void;
}

export function DayColumnView({
  anchorDate,
  appointments,
  staffColumns,
  canManage,
  onSelectAppointment,
  onSlotClick,
}: Props) {
  const dateKey = toLocalDateKey(anchorDate);
  const now = new Date();
  const isToday = isSameLocalDay(anchorDate, now);
  const currentMinutes = getMinutesSinceMidnight(now);
  const currentTop = ((currentMinutes - START_HOUR * 60) / 60) * HOUR_HEIGHT;

  const dayAppointments = appointments.filter((a) =>
    isSameLocalDay(new Date(a.start_at), anchorDate)
  );

  if (staffColumns.length === 0) {
    return (
      <div className="hidden rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500 dark:border-slate-800 dark:bg-slate-900 md:block">
        No hay profesionales agendables configurados. Activa al menos uno en Configuración → Equipo.
      </div>
    );
  }

  return (
    <div className="hidden overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-xs dark:border-slate-800 dark:bg-slate-900 md:block">
      <div className="min-w-[680px]">
        {/* Cabecera de columnas por profesional */}
        <div
          className="grid border-b border-slate-200 bg-slate-50/80 dark:border-slate-800 dark:bg-slate-900"
          style={{
            gridTemplateColumns: `68px repeat(${staffColumns.length}, minmax(160px, 1fr))`,
          }}
        >
          <div className="border-r border-slate-200 p-3 text-center text-[11px] font-medium text-slate-400 dark:border-slate-800">
            Hora
          </div>
          {staffColumns.map((staff) => {
            const count = dayAppointments.filter((a) => a.staff_id === staff.id).length;
            return (
              <div
                key={staff.id}
                className="flex items-center justify-between border-r border-slate-200 px-3 py-2.5 last:border-r-0 dark:border-slate-800"
              >
                <div className="flex min-w-0 items-center gap-2">
                  <span
                    className="h-3 w-3 shrink-0 rounded-full"
                    style={{ backgroundColor: staff.calendar_color || '#4F46E5' }}
                  />
                  <span className="truncate text-xs font-semibold text-slate-900 dark:text-white">
                    {staff.full_name}
                  </span>
                </div>
                <span className="rounded-full bg-slate-200/70 px-2 py-0.5 text-[10px] font-semibold text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                  {count}
                </span>
              </div>
            );
          })}
        </div>

        {/* Grilla horaria */}
        <div
          className="relative grid"
          style={{
            gridTemplateColumns: `68px repeat(${staffColumns.length}, minmax(160px, 1fr))`,
            height: `${HOURS.length * HOUR_HEIGHT}px`,
          }}
        >
          {/* Eje de horas */}
          <div className="border-r border-slate-200 dark:border-slate-800">
            {HOURS.map((h) => (
              <div
                key={h}
                style={{ height: `${HOUR_HEIGHT}px` }}
                className="border-b border-slate-100 pr-2 pt-1 text-right text-[11px] font-medium text-slate-400 dark:border-slate-800/70"
              >
                {h > 12 ? `${h - 12}:00 PM` : h === 12 ? '12:00 PM' : `${h}:00 AM`}
              </div>
            ))}
          </div>

          {/* Columnas de profesionales */}
          {staffColumns.map((staff) => {
            const staffAppts = dayAppointments.filter((a) => a.staff_id === staff.id);
            return (
              <div
                key={staff.id}
                className="relative border-r border-slate-200 last:border-r-0 dark:border-slate-800"
              >
                {HOURS.map((h) => {
                  const timeStr = `${String(h).padStart(2, '0')}:00`;
                  return (
                    <div
                      key={h}
                      style={{ height: `${HOUR_HEIGHT}px` }}
                      onClick={() => canManage && onSlotClick(dateKey, timeStr, staff.id)}
                      className={cn(
                        'border-b border-slate-100 dark:border-slate-800/70',
                        canManage && 'cursor-pointer hover:bg-brand-50/30 dark:hover:bg-brand-950/20'
                      )}
                    />
                  );
                })}

                {/* Bloques de citas */}
                {staffAppts.map((appt) => {
                  const startMin = getMinutesSinceMidnight(appt.start_at);
                  const endMin = getMinutesSinceMidnight(appt.end_at);
                  const clampedStart = Math.max(startMin, START_HOUR * 60);
                  const durationMin = Math.max(25, endMin - startMin);
                  const top = ((clampedStart - START_HOUR * 60) / 60) * HOUR_HEIGHT;
                  const height = Math.max(32, (durationMin / 60) * HOUR_HEIGHT - 2);
                  const meta = APPOINTMENT_STATUS_META[appt.status];
                  const serviceNames =
                    appt.appointment_services?.map((s) => s.service_name_snapshot).join(', ') ||
                    'Cita';

                  return (
                    <button
                      key={appt.id}
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onSelectAppointment(appt);
                      }}
                      style={{ top: `${top}px`, height: `${height}px` }}
                      className={cn(
                        'absolute inset-x-1 z-10 overflow-hidden rounded-xl border border-slate-200/80 border-l-4 px-2.5 py-1 text-left shadow-xs transition-shadow hover:shadow-md dark:border-slate-700',
                        meta.cardClass
                      )}
                    >
                      <p className="truncate text-[10px] font-bold">
                        {formatTime12h(appt.start_at)} · {appt.client?.full_name || 'Cliente'}
                      </p>
                      {height >= 44 && (
                        <p className="truncate text-[11px] opacity-85">{serviceNames}</p>
                      )}
                    </button>
                  );
                })}
              </div>
            );
          })}

          {/* Línea de hora actual */}
          {isToday && currentTop >= 0 && currentTop <= HOURS.length * HOUR_HEIGHT && (
            <div
              style={{ top: `${currentTop}px` }}
              className="pointer-events-none absolute inset-x-0 z-20 flex items-center"
            >
              <span className="ml-[64px] h-2.5 w-2.5 -translate-x-1/2 rounded-full bg-rose-500" />
              <div className="h-[2px] flex-1 bg-rose-500" />
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
