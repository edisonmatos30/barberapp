import { APPOINTMENT_STATUS_META, type Appointment } from '@/services/supabase/types';
import {
  formatTime12h,
  getMinutesSinceMidnight,
  getWeekDates,
  isSameLocalDay,
  toLocalDateKey,
} from '@/utils/dates';
import { cn } from '@/utils/cn';

const START_HOUR = 7;
const END_HOUR = 21;
const HOUR_HEIGHT = 60;
const HOURS = Array.from({ length: END_HOUR - START_HOUR + 1 }, (_, i) => START_HOUR + i);
const WEEKDAY_SHORT = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'];

interface Props {
  anchorDate: Date;
  appointments: Appointment[];
  canManage: boolean;
  onSelectAppointment: (appointment: Appointment) => void;
  onSlotClick: (dateKey: string, timeHHMM: string) => void;
}

export function WeekGridView({
  anchorDate,
  appointments,
  canManage,
  onSelectAppointment,
  onSlotClick,
}: Props) {
  const days = getWeekDates(anchorDate);
  const today = new Date();

  return (
    <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-xs dark:border-slate-800 dark:bg-slate-900">
      <div className="min-w-[780px]">
        {/* Cabecera 7 días */}
        <div
          className="grid border-b border-slate-200 bg-slate-50/80 dark:border-slate-800 dark:bg-slate-900"
          style={{ gridTemplateColumns: '64px repeat(7, minmax(100px, 1fr))' }}
        >
          <div className="border-r border-slate-200 p-2 text-center text-[11px] text-slate-400 dark:border-slate-800">
            Hora
          </div>
          {days.map((day) => {
            const isToday = isSameLocalDay(day, today);
            return (
              <div
                key={toLocalDateKey(day)}
                className="border-r border-slate-200 px-2 py-2.5 text-center last:border-r-0 dark:border-slate-800"
              >
                <p className="text-[11px] font-medium uppercase text-slate-500 dark:text-slate-400">
                  {WEEKDAY_SHORT[day.getDay()]}
                </p>
                <span
                  className={cn(
                    'mt-0.5 inline-flex h-7 w-7 items-center justify-center rounded-full text-sm font-bold',
                    isToday
                      ? 'bg-brand-600 text-white'
                      : 'text-slate-900 dark:text-white'
                  )}
                >
                  {day.getDate()}
                </span>
              </div>
            );
          })}
        </div>

        {/* Grilla */}
        <div
          className="grid"
          style={{
            gridTemplateColumns: '64px repeat(7, minmax(100px, 1fr))',
            height: `${HOURS.length * HOUR_HEIGHT}px`,
          }}
        >
          <div className="border-r border-slate-200 dark:border-slate-800">
            {HOURS.map((h) => (
              <div
                key={h}
                style={{ height: `${HOUR_HEIGHT}px` }}
                className="border-b border-slate-100 pr-2 pt-1 text-right text-[10px] text-slate-400 dark:border-slate-800/70"
              >
                {h > 12 ? `${h - 12} PM` : h === 12 ? '12 PM' : `${h} AM`}
              </div>
            ))}
          </div>

          {days.map((day) => {
            const dateKey = toLocalDateKey(day);
            const dayAppts = appointments.filter((a) =>
              isSameLocalDay(new Date(a.start_at), day)
            );
            return (
              <div
                key={dateKey}
                className="relative border-r border-slate-200 last:border-r-0 dark:border-slate-800"
              >
                {HOURS.map((h) => {
                  const timeStr = `${String(h).padStart(2, '0')}:00`;
                  return (
                    <div
                      key={h}
                      style={{ height: `${HOUR_HEIGHT}px` }}
                      onClick={() => canManage && onSlotClick(dateKey, timeStr)}
                      className={cn(
                        'border-b border-slate-100 dark:border-slate-800/70',
                        canManage && 'cursor-pointer hover:bg-brand-50/30 dark:hover:bg-brand-950/20'
                      )}
                    />
                  );
                })}

                {dayAppts.map((appt) => {
                  const startMin = getMinutesSinceMidnight(appt.start_at);
                  const endMin = getMinutesSinceMidnight(appt.end_at);
                  const clampedStart = Math.max(startMin, START_HOUR * 60);
                  const durationMin = Math.max(25, endMin - startMin);
                  const top = ((clampedStart - START_HOUR * 60) / 60) * HOUR_HEIGHT;
                  const height = Math.max(28, (durationMin / 60) * HOUR_HEIGHT - 2);
                  const meta = APPOINTMENT_STATUS_META[appt.status];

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
                        'absolute inset-x-1 z-10 overflow-hidden rounded-lg border border-slate-200/80 border-l-4 px-1.5 py-1 text-left shadow-xs dark:border-slate-700',
                        meta.cardClass
                      )}
                    >
                      <p className="truncate text-[10px] font-bold">
                        {formatTime12h(appt.start_at)}
                      </p>
                      <p className="truncate text-[11px] font-medium">
                        {appt.client?.full_name || 'Cliente'}
                      </p>
                    </button>
                  );
                })}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
