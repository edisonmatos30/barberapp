import { ChevronLeft, ChevronRight, Plus } from 'lucide-react';
import type { Profile } from '@/services/supabase/types';
import { Button } from '@/components/ui/Button';
import {
  formatFullDateEs,
  getWeekDates,
  type CalendarViewMode,
} from '@/utils/dates';
import { cn } from '@/utils/cn';

interface Props {
  view: CalendarViewMode;
  anchorDate: Date;
  staffFilterId: string;
  staffList: Profile[];
  canManage: boolean;
  onViewChange: (view: CalendarViewMode) => void;
  onNavigate: (direction: -1 | 0 | 1) => void;
  onStaffFilterChange: (staffId: string) => void;
  onNewAppointment: () => void;
}

const VIEW_OPTIONS: Array<{ id: CalendarViewMode; label: string }> = [
  { id: 'day', label: 'Día' },
  { id: 'week', label: 'Semana' },
  { id: 'month', label: 'Mes' },
];

export function CalendarHeader({
  view,
  anchorDate,
  staffFilterId,
  staffList,
  canManage,
  onViewChange,
  onNavigate,
  onStaffFilterChange,
  onNewAppointment,
}: Props) {
  const getTitle = () => {
    if (view === 'day') {
      return formatFullDateEs(anchorDate);
    }
    if (view === 'week') {
      const days = getWeekDates(anchorDate);
      const start = days[0].toLocaleDateString('es-DO', { day: 'numeric', month: 'short' });
      const end = days[6].toLocaleDateString('es-DO', {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
      });
      return `${start} — ${end}`;
    }
    return anchorDate.toLocaleDateString('es-DO', { month: 'long', year: 'numeric' });
  };

  return (
    <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
      {/* Navegación de fecha */}
      <div className="flex flex-wrap items-center gap-2">
        <Button size="sm" variant="outline" onClick={() => onNavigate(0)}>
          Hoy
        </Button>
        <div className="flex items-center rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
          <button
            type="button"
            onClick={() => onNavigate(-1)}
            aria-label="Anterior"
            className="p-2 text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => onNavigate(1)}
            aria-label="Siguiente"
            className="p-2 text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>
        <h1 className="text-base font-bold capitalize text-slate-900 dark:text-white sm:text-lg">
          {getTitle()}
        </h1>
      </div>

      {/* Controles derecha */}
      <div className="flex flex-wrap items-center gap-2">
        {canManage && staffList.length > 0 && (
          <select
            value={staffFilterId}
            onChange={(e) => onStaffFilterChange(e.target.value)}
            aria-label="Filtrar por profesional"
            className="h-9 rounded-xl border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 focus:border-brand-500 focus:outline-none dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200"
          >
            <option value="all">Todos los profesionales</option>
            {staffList.map((s) => (
              <option key={s.id} value={s.id}>
                {s.full_name}
              </option>
            ))}
          </select>
        )}

        <div className="inline-flex rounded-xl border border-slate-200 bg-white p-1 dark:border-slate-800 dark:bg-slate-900">
          {VIEW_OPTIONS.map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => onViewChange(opt.id)}
              className={cn(
                'rounded-lg px-3 py-1 text-xs font-medium transition-colors',
                view === opt.id
                  ? 'bg-brand-600 text-white'
                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
              )}
            >
              {opt.label}
            </button>
          ))}
        </div>

        {canManage && (
          <Button size="sm" onClick={onNewAppointment}>
            <Plus className="h-4 w-4" />
            Nueva cita
          </Button>
        )}
      </div>
    </div>
  );
}
