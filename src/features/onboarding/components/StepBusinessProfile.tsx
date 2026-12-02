import { BUSINESS_TYPE_LABELS, type BusinessType } from '@/services/supabase/types';
import { Input } from '@/components/ui/Input';
import { slugify } from '@/utils/slug';
import { cn } from '@/utils/cn';

export interface BusinessProfileForm {
  name: string;
  slug: string;
  slugTouched: boolean;
  businessType: BusinessType;
  whatsappNumber: string;
}

const BUSINESS_TYPES: BusinessType[] = [
  'barbershop',
  'beauty_salon',
  'aesthetics',
  'nail_studio',
  'spa',
  'other',
];

export function StepBusinessProfile({
  value,
  onChange,
}: {
  value: BusinessProfileForm;
  onChange: (next: BusinessProfileForm) => void;
}) {
  const handleNameChange = (name: string) => {
    onChange({
      ...value,
      name,
      slug: value.slugTouched ? value.slug : slugify(name),
    });
  };

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-lg font-semibold text-slate-900 dark:text-white">
          Datos de tu negocio
        </h2>
        <p className="text-sm text-slate-500 dark:text-slate-400">
          Personaliza el nombre y el enlace público donde reservarán tus clientes.
        </p>
      </div>

      <Input
        label="Nombre del negocio"
        required
        placeholder="Ej. Barbería Élite RD"
        value={value.name}
        onChange={(e) => handleNameChange(e.target.value)}
      />

      <div>
        <label className="mb-2 block text-sm font-medium text-slate-700 dark:text-slate-300">
          Tipo de negocio
        </label>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
          {BUSINESS_TYPES.map((type) => (
            <button
              key={type}
              type="button"
              onClick={() => onChange({ ...value, businessType: type })}
              className={cn(
                'rounded-xl border px-3 py-2.5 text-left text-sm font-medium transition-all',
                value.businessType === type
                  ? 'border-brand-600 bg-brand-50 text-brand-700 ring-2 ring-brand-500/20 dark:border-brand-400 dark:bg-brand-950/60 dark:text-brand-300'
                  : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300'
              )}
            >
              {BUSINESS_TYPE_LABELS[type]}
            </button>
          ))}
        </div>
      </div>

      <Input
        label="Enlace público de reservas (slug)"
        required
        placeholder="barberia-elite-rd"
        value={value.slug}
        onChange={(e) =>
          onChange({
            ...value,
            slug: slugify(e.target.value),
            slugTouched: true,
          })
        }
        hint={`Tus clientes reservarán en: ${window.location.origin}/${value.slug || 'tu-negocio'}/reservar`}
      />

      <Input
        label="Número de WhatsApp del negocio"
        type="tel"
        placeholder="Ej. 18095551234"
        value={value.whatsappNumber}
        onChange={(e) => onChange({ ...value, whatsappNumber: e.target.value })}
        hint="Incluye código de país sin signos (ej. 1809..., 521..., 34...)."
      />
    </div>
  );
}
