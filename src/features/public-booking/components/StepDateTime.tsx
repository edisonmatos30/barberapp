import { useMemo } from 'react';
import { CalendarX2 } from 'lucide-react';
import type { BusinessHour } from '@/services/supabase/types';
import type { AvailableSlot, PublicTenantInfo } from '../types';
import {
  formatSlotTimeInZone,
  getSlotHourInZone,
  useAvailableSlots,
} from '../hooks/usePublicBooking';
import { addDays, toLocalDateKey } from '@/utils/dates';
import { Spinner } from '@/components/ui/Spinner';
import { cn } from '@/utils/cn';

interface Props {
  tenant: PublicTenantInfo;
  businessHours: BusinessHour[];
  selectedServiceIds: string[];
  selectedStaffId: string | null;
  selectedDateKey: string;
  selectedSlot: AvailableSlot | null;
  onSelectDateKey: (dateKey: string) => void;
  onSelectSlot: (slot: AvailableSlot) => void;
}

const WEEKDAY_SHORT = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'];

export function StepDateTime({
  tenant,
  businessHours,
  selectedServiceIds,
  selectedStaffId,
  selectedDateKey,
  selectedSlot,
  onSelectDateKey,
  onSelectSlot,
}: Props) {
  const maxAdvanceDays = tenant.booking_settings?.max_advance_days ?? 30;
  const closedDays = useMemo(
    () => new Set(businessHours.filter((bh) => bh.is_closed).map((bh) => bh.day_of_week)),
    [businessHours]
  );

  const today = useMemo(() => new Date(), []);
  const minDateKey = toLocalDateKey(today);
  const maxDateKey = toLocalDateKey(addDays(today, maxAdvanceDays));

  const quickDates = useMemo(() => {
    const count = Math.min(14, Math.max(7, maxAdvanceDays));
    return Array.from({ length: count }, (_, i) => {
      const date = addDays(today, i);
      const key = toLocalDateKey(date);
      const isClosed = closedDays.has(date.getDay());
      return { date, key, isClosed };
    });
  }, [today, maxAdvanceDays, closedDays]);

  const { data: slots = [], isLoading } = useAvailableSlots({
    slug: tenant.slug,
    serviceIds: selectedServiceIds,
    dateKey: selectedDateKey,
    staffId: selectedStaffId,
  });

  const groupedSlots = useMemo(() => {
    const morning: AvailableSlot[] = [];
    const afternoon: AvailableSlot[] = [];
    const evening: AvailableSlot[] = [];

    for (const slot of slots) {
      const hour = getSlotHourInZone(slot.slot_start, tenant.timezone);
      if (hour < 12) morning.push(slot);
      else if (hour < 17) afternoon.push(slot);
      else evening.push(slot);
    }

    return [
      { label: 'Mañana', items: morning },
      { label: 'Tarde', items: afternoon },
      { label: 'Noche', items: evening },
    ].filter((g) => g.items.length > 0);
  }, [slots, tenant.timezone]);

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-lg font-bold text-slate-900 dark:text-white">
          3. Selecciona fecha y hora
        </h2>
        <p className="text-sm text-slate-500 dark:text-slate-400">
          Horarios en tiempo real ({tenant.timezone}).
        </p>
      </div>

      {/* Selector rápido horizontal de fechas */}
      <div className="flex gap-2 overflow-x-auto pb-1">
        {quickDates.map((d) => {
          const isSelected = selectedDateKey === d.key;
          return (
            <button
              key={d.key}
              type="button"
              disabled={d.isClosed}
              onClick={() => onSelectDateKey(d.key)}
              className={cn(
                'flex min-w-[64px] shrink-0 flex-col items-center rounded-2xl border px-3 py-2.5 transition-all',
                d.isClosed && 'cursor-not-allowed opacity-40',
                isSelected
                  ? 'border-brand-600 bg-brand-600 text-white shadow-sm'
                  : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200'
              )}
            >
              <span className="text-[11px] font-medium uppercase">
                {WEEKDAY_SHORT[d.date.getDay()]}
              </span>
              <span className="mt-0.5 text-base font-bold">{d.date.getDate()}</span>
              <span className="text-[10px] opacity-75">
                {d.date.toLocaleDateString('es-DO', { month: 'short' })}
              </span>
            </button>
          );
        })}
      </div>

      {/* Selector de calendario nativo para fechas posteriores */}
      <div className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 dark:border-slate-800 dark:bg-slate-900">
        <span className="text-xs font-medium text-slate-600 dark:text-slate-400">
          Otra fecha:
        </span>
        <input
          type="date"
          min={minDateKey}
          max={maxDateKey}
          value={selectedDateKey}
          onChange={(e) => e.target.value && onSelectDateKey(e.target.value)}
          className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-medium text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
        />
      </div>

      {/* Slots disponibles */}
      {isLoading ? (
        <div className="flex justify-center py-10">
          <Spinner size="lg" className="text-brand-600" />
        </div>
      ) : groupedSlots.length === 0 ? (
        <div className="flex flex-col items-center gap-2 rounded-2xl border border-dashed border-slate-200 p-8 text-center dark:border-slate-800">
          <CalendarX2 className="h-8 w-8 text-slate-300 dark:text-slate-700" />
          <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
            No hay horarios disponibles para esta fecha
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Prueba seleccionar otro día o cambiar el profesional a &quot;Cualquiera disponible&quot;.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {groupedSlots.map((group) => (
            <div key={group.label} className="space-y-2">
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                {group.label}
              </p>
              <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
                {group.items.map((slot) => {
                  const isSelected = selectedSlot?.slot_start === slot.slot_start;
                  return (
                    <button
                      key={slot.slot_start}
                      type="button"
                      onClick={() => onSelectSlot(slot)}
                      className={cn(
                        'rounded-xl border px-2.5 py-2.5 text-center text-xs font-semibold transition-all',
                        isSelected
                          ? 'border-brand-600 bg-brand-600 text-white shadow-sm'
                          : 'border-slate-200 bg-white text-slate-800 hover:border-brand-400 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200'
                      )}
                    >
                      {formatSlotTimeInZone(slot.slot_start, tenant.timezone)}
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
