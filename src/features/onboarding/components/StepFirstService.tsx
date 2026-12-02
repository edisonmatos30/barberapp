import { Input } from '@/components/ui/Input';

export interface FirstServiceForm {
  name: string;
  price: string;
  duration_minutes: string;
  commission_value: string;
}

export function StepFirstService({
  value,
  currencySymbol,
  onChange,
}: {
  value: FirstServiceForm;
  currencySymbol: string;
  onChange: (next: FirstServiceForm) => void;
}) {
  return (
    <div className="space-y-4">
      <div>
        <h2 className="text-lg font-semibold text-slate-900 dark:text-white">
          Tu primer servicio (opcional)
        </h2>
        <p className="text-sm text-slate-500 dark:text-slate-400">
          Crea un servicio inicial para probar de inmediato tu portal de reservas, o déjalo vacío para configurarlo después.
        </p>
      </div>

      <Input
        label="Nombre del servicio"
        placeholder="Ej. Corte Clásico + Barba"
        value={value.name}
        onChange={(e) => onChange({ ...value, name: e.target.value })}
      />

      <div className="grid gap-3 sm:grid-cols-3">
        <Input
          label={`Precio (${currencySymbol})`}
          type="number"
          min="0"
          step="0.01"
          placeholder="500"
          value={value.price}
          onChange={(e) => onChange({ ...value, price: e.target.value })}
        />
        <Input
          label="Duración (minutos)"
          type="number"
          min="5"
          step="5"
          placeholder="30"
          value={value.duration_minutes}
          onChange={(e) => onChange({ ...value, duration_minutes: e.target.value })}
        />
        <Input
          label="Comisión profesional (%)"
          type="number"
          min="0"
          max="100"
          placeholder="50"
          value={value.commission_value}
          onChange={(e) => onChange({ ...value, commission_value: e.target.value })}
        />
      </div>
    </div>
  );
}
