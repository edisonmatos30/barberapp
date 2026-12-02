import { APPOINTMENT_STATUS_META, type Appointment } from '@/services/supabase/types';
import {
  formatTime12h,
  getMonthGridDates,
  isSameLocalDay,
  toLocalDateKey,
} from '@/utils/dates';
import { cn } from '@/utils/cn';

const WEEKDAYS = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'];

interface Props {
  anchorDate: Date;
  appointments: Appointment[];
  onSelectDay: (date: Date) => void;
  onSelectAppointment: (appointment: Appointment) => void;
}

export function MonthGridView({
  anchorDate,
  appointments,
  onSelectDay,
  onSelectAppointment,
}: Props) {
  const gridDates = getMonthGridDates(anchorDate);
  const today = new Date();
  const currentMonth = anchorDate.getMonth();

  return (
    <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs dark:border-slate-800 dark:bg-slate-900">
      <div className="grid grid-cols-7 border-b border-slate-200 bg-slate-50/80 dark:border-slate-800 dark:bg-slate-900">
        {WEEKDAYS.map((d) => (
          <div
            key={d}
            className="py-2.5 text-center text-[11px] font-semibold uppercase text-slate-500 dark:text-slate-400"
          >
            {d}
          </div>
        ))}
      </div>

      <div className="grid grid-cols-7">
        {gridDates.map((day) => {
          const isCurrentMonth = day.getMonth() === currentMonth;
          const isToday = isSameLocalDay(day, today);
          const dayAppts = appointments.filter((a) =>
            isSameLocalDay(new Date(a.start_at), day)
          );

          return (
            <div
              key={toLocalDateKey(day)}
              onClick={() => onSelectDay(day)}
              className={cn(
                'min-h-[92px] cursor-pointer border-b border-r border-slate-100 p-1.5 transition-colors hover:bg-slate-50 dark:border-slate-800 dark:hover:bg-slate-800/40 sm:min-h-[112px] sm:p-2',
                !isCurrentMonth && 'bg-slate-50/60 opacity-50 dark:bg-slate-950/40'
              )}
            >
              <div className="flex items-center justify-between">
                <span
                  className={cn(
                    'inline-flex h-6 w-6 items-center justify-center rounded-full text-xs font-semibold',
                    isToday
                      ? 'bg-brand-600 text-white'
                      : 'text-slate-700 dark:text-slate-300'
                  )}
                >
                  {day.getDate()}
                </span>
                {dayAppts.length > 0 && (
                  <span className="text-[10px] font-medium text-slate-400 sm:hidden">
                    {dayAppts.length}
                  </span>
                )}
              </div>

              <div className="mt-1 hidden space-y-1 sm:block">
                {dayAppts.slice(0, 3).map((appt) => {
                  const meta = APPOINTMENT_STATUS_META[appt.status];
                  return (
                    <button
                      key={appt.id}
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onSelectAppointment(appt);
                      }}
                      className={cn(
                        'block w-full truncate rounded-md border-l-2 px-1.5 py-0.5 text-left text-[10px] font-medium',
                        meta.cardClass
                      )}
                    >
                      {formatTime12h(appt.start_at)} {appt.client?.full_name}
                    </button>
                  );
                })}
                {dayAppts.length > 3 && (
                  <p className="px-1 text-[10px] font-semibold text-brand-600 dark:text-brand-400">
                    +{dayAppts.length - 3} más
                  </p>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
