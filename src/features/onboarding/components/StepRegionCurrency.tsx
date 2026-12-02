import {
  COMMON_TIMEZONES,
  COUNTRY_CURRENCY_PRESETS,
  formatCurrency,
  type CurrencyPreset,
} from '@/utils/currencies';
import { Input } from '@/components/ui/Input';
import { Select } from '@/components/ui/Select';
import { cn } from '@/utils/cn';

export interface RegionCurrencyForm {
  currency_code: string;
  currency_symbol: string;
  locale: string;
  timezone: string;
}

export function StepRegionCurrency({
  value,
  onChange,
}: {
  value: RegionCurrencyForm;
  onChange: (next: RegionCurrencyForm) => void;
}) {
  const applyPreset = (preset: CurrencyPreset) => {
    onChange({
      currency_code: preset.currency_code,
      currency_symbol: preset.currency_symbol,
      locale: preset.locale,
      timezone: preset.timezone,
    });
  };

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-lg font-semibold text-slate-900 dark:text-white">
          Moneda y Zona Horaria
        </h2>
        <p className="text-sm text-slate-500 dark:text-slate-400">
          Elige tu país o ajusta manualmente tu moneda. Podrás cambiarla cuando quieras en Configuración.
        </p>
      </div>

      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
        {COUNTRY_CURRENCY_PRESETS.slice(0, 9).map((preset) => {
          const isSelected =
            value.currency_code === preset.currency_code &&
            value.timezone === preset.timezone;
          return (
            <button
              key={preset.id}
              type="button"
              onClick={() => applyPreset(preset)}
              className={cn(
                'flex items-center gap-2 rounded-xl border px-3 py-2.5 text-left text-xs transition-all sm:text-sm',
                isSelected
                  ? 'border-brand-600 bg-brand-50 text-brand-800 ring-2 ring-brand-500/20 dark:border-brand-400 dark:bg-brand-950/60 dark:text-brand-200'
                  : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300'
              )}
            >
              <span className="text-lg">{preset.flag}</span>
              <div className="min-w-0">
                <p className="truncate font-medium">{preset.country}</p>
                <p className="text-[11px] opacity-75">
                  {preset.currency_symbol} ({preset.currency_code})
                </p>
              </div>
            </button>
          );
        })}
      </div>

      <div className="grid gap-3 sm:grid-cols-3">
        <Input
          label="Código ISO"
          maxLength={5}
          placeholder="DOP, USD, MXN"
          value={value.currency_code}
          onChange={(e) =>
            onChange({ ...value, currency_code: e.target.value.toUpperCase() })
          }
        />
        <Input
          label="Símbolo"
          maxLength={6}
          placeholder="RD$, $, €"
          value={value.currency_symbol}
          onChange={(e) => onChange({ ...value, currency_symbol: e.target.value })}
        />
        <Input
          label="Formato regional"
          placeholder="es-DO"
          value={value.locale}
          onChange={(e) => onChange({ ...value, locale: e.target.value })}
        />
      </div>

      <Select
        label="Zona horaria"
        value={value.timezone}
        onChange={(e) => onChange({ ...value, timezone: e.target.value })}
      >
        {COMMON_TIMEZONES.map((tz) => (
          <option key={tz} value={tz}>
            {tz}
          </option>
        ))}
      </Select>

      <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 text-sm dark:border-slate-800 dark:bg-slate-800/50">
        <span className="text-slate-500 dark:text-slate-400">Vista previa de precios: </span>
        <strong className="text-slate-900 dark:text-white">
          {formatCurrency(1250, value)}
        </strong>
      </div>
    </div>
  );
}
