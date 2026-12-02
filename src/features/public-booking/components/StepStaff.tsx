import { useMemo } from 'react';
import { Check, Sparkles } from 'lucide-react';
import type { PublicStaffMember, PublicTenantInfo } from '../types';
import { cn } from '@/utils/cn';

interface Props {
  tenant: PublicTenantInfo;
  staff: PublicStaffMember[];
  selectedServiceIds: string[];
  selectedStaffId: string | null;
  onSelectStaff: (staffId: string | null) => void;
}

export function StepStaff({
  tenant,
  staff,
  selectedServiceIds,
  selectedStaffId,
  onSelectStaff,
}: Props) {
  const allowAny = tenant.booking_settings?.allow_any_staff ?? true;

  // Coincide con la lógica SQL: si service_ids está vacío, realiza todos los servicios
  const eligibleStaff = useMemo(() => {
    return staff.filter((member) => {
      if (!member.service_ids || member.service_ids.length === 0) return true;
      return selectedServiceIds.every((id) => member.service_ids.includes(id));
    });
  }, [staff, selectedServiceIds]);

  return (
    <div className="space-y-4">
      <div>
        <h2 className="text-lg font-bold text-slate-900 dark:text-white">
          2. Elige un profesional
        </h2>
        <p className="text-sm text-slate-500 dark:text-slate-400">
          Selecciona con quién deseas atenderte o deja que asignemos el primer espacio disponible.
        </p>
      </div>

      <div className="space-y-2.5">
        {allowAny && (
          <button
            type="button"
            onClick={() => onSelectStaff(null)}
            className={cn(
              'flex w-full items-center justify-between gap-3 rounded-2xl border p-4 text-left transition-all',
              selectedStaffId === null
                ? 'border-brand-600 bg-brand-50/70 ring-2 ring-brand-500/20 dark:border-brand-400 dark:bg-brand-950/50'
                : 'border-slate-200 bg-white hover:border-slate-300 dark:border-slate-800 dark:bg-slate-900'
            )}
          >
            <div className="flex items-center gap-3">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-brand-600 text-white">
                <Sparkles className="h-5 w-5" />
              </div>
              <div>
                <p className="font-semibold text-slate-900 dark:text-white">
                  Cualquiera disponible
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Muestra la mayor cantidad de horarios libres
                </p>
              </div>
            </div>
            <div
              className={cn(
                'flex h-6 w-6 shrink-0 items-center justify-center rounded-full border',
                selectedStaffId === null
                  ? 'border-brand-600 bg-brand-600 text-white'
                  : 'border-slate-300 dark:border-slate-700'
              )}
            >
              {selectedStaffId === null && <Check className="h-3.5 w-3.5" />}
            </div>
          </button>
        )}

        {eligibleStaff.length === 0 ? (
          <p className="rounded-2xl border border-dashed border-slate-200 p-6 text-center text-sm text-slate-500 dark:border-slate-800">
            No hay profesionales disponibles para la combinación seleccionada. Prueba elegir menos servicios o &quot;Cualquiera disponible&quot;.
          </p>
        ) : (
          eligibleStaff.map((member) => {
            const isSelected = selectedStaffId === member.id;
            return (
              <button
                key={member.id}
                type="button"
                onClick={() => onSelectStaff(member.id)}
                className={cn(
                  'flex w-full items-center justify-between gap-3 rounded-2xl border p-4 text-left transition-all',
                  isSelected
                    ? 'border-brand-600 bg-brand-50/70 ring-2 ring-brand-500/20 dark:border-brand-400 dark:bg-brand-950/50'
                    : 'border-slate-200 bg-white hover:border-slate-300 dark:border-slate-800 dark:bg-slate-900'
                )}
              >
                <div className="flex items-center gap-3">
                  <div
                    className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-sm font-bold text-white"
                    style={{ backgroundColor: member.calendar_color || '#4F46E5' }}
                  >
                    {member.full_name.slice(0, 2).toUpperCase()}
                  </div>
                  <div>
                    <p className="font-semibold text-slate-900 dark:text-white">
                      {member.full_name}
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      {member.specialty || 'Especialista'}
                    </p>
                  </div>
                </div>
                <div
                  className={cn(
                    'flex h-6 w-6 shrink-0 items-center justify-center rounded-full border',
                    isSelected
                      ? 'border-brand-600 bg-brand-600 text-white'
                      : 'border-slate-300 dark:border-slate-700'
                  )}
                >
                  {isSelected && <Check className="h-3.5 w-3.5" />}
                </div>
              </button>
            );
          })
        )}
      </div>
    </div>
  );
}
