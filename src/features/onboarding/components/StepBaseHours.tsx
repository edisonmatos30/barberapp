import type { BusinessHour } from '@/services/supabase/types';
import { cn } from '@/utils/cn';

const DAY_NAMES = ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado'];

export const DEFAULT_WEEKLY_HOURS: BusinessHour[] = [
  { day_of_week: 0, is_closed: true, open_time: '09:00', close_time: '17:00', break_start: null, break_end: null },
  { day_of_week: 1, is_closed: false, open_time: '09:00', close_time: '19:00', break_start: null, break_end: null },
  { day_of_week: 2, is_closed: false, open_time: '09:00', close_time: '19:00', break_start: null, break_end: null },
  { day_of_week: 3, is_closed: false, open_time: '09:00', close_time: '19:00', break_start: null, break_end: null },
  { day_of_week: 4, is_closed: false, open_time: '09:00', close_time: '19:00', break_start: null, break_end: null },
  { day_of_week: 5, is_closed: false, open_time: '09:00', close_time: '20:00', break_start: null, break_end: null },
  { day_of_week: 6, is_closed: false, open_time: '09:00', close_time: '20:00', break_start: null, break_end: null },
];

export function StepBaseHours({
  hours,
  onChange,
}: {
  hours: BusinessHour[];
  onChange: (next: BusinessHour[]) => void;
}) {
  const updateDay = (day: number, patch: Partial<BusinessHour>) => {
    onChange(hours.map((h) => (h.day_of_week === day ? { ...h, ...patch } : h)));
  };

  return (
    <div className="space-y-4">
      <div>
        <h2 className="text-lg font-semibold text-slate-900 dark:text-white">
          Horario de atención inicial
        </h2>
        <p className="text-sm text-slate-500 dark:text-slate-400">
          Define los días y horas de apertura. Luego podrás ajustar descansos y horarios individuales por profesional.
        </p>
      </div>

      <div className="space-y-2">
        {hours.map((day) => (
          <div
            key={day.day_of_week}
            className="flex flex-col gap-2 rounded-xl border border-slate-200 p-3 dark:border-slate-800 sm:flex-row sm:items-center sm:justify-between"
          >
            <div className="flex items-center justify-between gap-3 sm:w-40">
              <span className="text-sm font-medium text-slate-800 dark:text-slate-200">
                {DAY_NAMES[day.day_of_week]}
              </span>
              <button
                type="button"
                onClick={() => updateDay(day.day_of_week, { is_closed: !day.is_closed })}
                className={cn(
                  'rounded-lg px-2.5 py-1 text-xs font-medium transition-colors',
                  day.is_closed
                    ? 'bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400'
                    : 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
                )}
              >
                {day.is_closed ? 'Cerrado' : 'Abierto'}
              </button>
            </div>

            {!day.is_closed ? (
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <input
                  type="time"
                  value={day.open_time || '09:00'}
                  onChange={(e) => updateDay(day.day_of_week, { open_time: e.target.value })}
                  className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm dark:border-slate-700 dark:bg-slate-900"
                />
                <span className="text-slate-400">a</span>
                <input
                  type="time"
                  value={day.close_time || '19:00'}
                  onChange={(e) => updateDay(day.day_of_week, { close_time: e.target.value })}
                  className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm dark:border-slate-700 dark:bg-slate-900"
                />
              </div>
            ) : (
              <span className="text-xs text-slate-400">Sin atención al público</span>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}
