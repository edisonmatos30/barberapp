import { useMemo, useState } from 'react';
import { Check, Clock } from 'lucide-react';
import type { PublicCategory, PublicService, PublicTenantInfo } from '../types';
import { formatCurrency } from '@/utils/currencies';
import { cn } from '@/utils/cn';

interface Props {
  tenant: PublicTenantInfo;
  categories: PublicCategory[];
  services: PublicService[];
  selectedServiceIds: string[];
  onToggleService: (id: string) => void;
}

export function StepServices({
  tenant,
  categories,
  services,
  selectedServiceIds,
  onToggleService,
}: Props) {
  const [activeCategoryId, setActiveCategoryId] = useState<string>('all');

  const filtered = useMemo(() => {
    if (activeCategoryId === 'all') return services;
    return services.filter((s) => s.category_id === activeCategoryId);
  }, [services, activeCategoryId]);

  return (
    <div className="space-y-4">
      <div>
        <h2 className="text-lg font-bold text-slate-900 dark:text-white">
          1. Elige tus servicios
        </h2>
        <p className="text-sm text-slate-500 dark:text-slate-400">
          Puedes seleccionar uno o varios servicios para tu cita.
        </p>
      </div>

      {categories.length > 0 && (
        <div className="flex gap-2 overflow-x-auto pb-1">
          <button
            type="button"
            onClick={() => setActiveCategoryId('all')}
            className={cn(
              'shrink-0 rounded-full px-3.5 py-1.5 text-xs font-medium transition-colors',
              activeCategoryId === 'all'
                ? 'bg-brand-600 text-white'
                : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300'
            )}
          >
            Todos
          </button>
          {categories.map((cat) => (
            <button
              key={cat.id}
              type="button"
              onClick={() => setActiveCategoryId(cat.id)}
              className={cn(
                'shrink-0 rounded-full px-3.5 py-1.5 text-xs font-medium transition-colors',
                activeCategoryId === cat.id
                  ? 'bg-brand-600 text-white'
                  : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300'
              )}
            >
              {cat.name}
            </button>
          ))}
        </div>
      )}

      {filtered.length === 0 ? (
        <p className="rounded-2xl border border-dashed border-slate-200 p-6 text-center text-sm text-slate-500 dark:border-slate-800">
          No hay servicios disponibles en esta categoría.
        </p>
      ) : (
        <div className="space-y-2.5">
          {filtered.map((service) => {
            const isSelected = selectedServiceIds.includes(service.id);
            return (
              <button
                key={service.id}
                type="button"
                onClick={() => onToggleService(service.id)}
                className={cn(
                  'flex w-full items-center justify-between gap-3 rounded-2xl border p-4 text-left transition-all',
                  isSelected
                    ? 'border-brand-600 bg-brand-50/70 ring-2 ring-brand-500/20 dark:border-brand-400 dark:bg-brand-950/50'
                    : 'border-slate-200 bg-white hover:border-slate-300 dark:border-slate-800 dark:bg-slate-900 dark:hover:border-slate-700'
                )}
              >
                <div className="min-w-0 flex-1 space-y-1">
                  <p className="font-semibold text-slate-900 dark:text-white">
                    {service.name}
                  </p>
                  {service.description && (
                    <p className="line-clamp-2 text-xs text-slate-500 dark:text-slate-400">
                      {service.description}
                    </p>
                  )}
                  <p className="inline-flex items-center gap-1 text-xs text-slate-500 dark:text-slate-400">
                    <Clock className="h-3.5 w-3.5" />
                    {service.duration_minutes} min
                  </p>
                </div>

                <div className="flex items-center gap-3">
                  <span className="text-sm font-bold text-slate-900 dark:text-white">
                    {formatCurrency(Number(service.price), tenant)}
                  </span>
                  <div
                    className={cn(
                      'flex h-6 w-6 shrink-0 items-center justify-center rounded-full border transition-colors',
                      isSelected
                        ? 'border-brand-600 bg-brand-600 text-white'
                        : 'border-slate-300 dark:border-slate-700'
                    )}
                  >
                    {isSelected && <Check className="h-3.5 w-3.5" />}
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
