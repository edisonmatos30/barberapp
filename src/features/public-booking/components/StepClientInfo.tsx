import { Calendar, Clock, User } from 'lucide-react';
import type {
  AvailableSlot,
  PublicService,
  PublicStaffMember,
  PublicTenantInfo,
} from '../types';
import { formatDateInZone, formatSlotTimeInZone } from '../hooks/usePublicBooking';
import { formatCurrency } from '@/utils/currencies';
import { Input } from '@/components/ui/Input';

interface Props {
  tenant: PublicTenantInfo;
  selectedServices: PublicService[];
  selectedStaff: PublicStaffMember | null;
  selectedSlot: AvailableSlot;
  clientName: string;
  clientWhatsapp: string;
  clientNotes: string;
  onClientNameChange: (v: string) => void;
  onClientWhatsappChange: (v: string) => void;
  onClientNotesChange: (v: string) => void;
}

export function StepClientInfo({
  tenant,
  selectedServices,
  selectedStaff,
  selectedSlot,
  clientName,
  clientWhatsapp,
  clientNotes,
  onClientNameChange,
  onClientWhatsappChange,
  onClientNotesChange,
}: Props) {
  const totalPrice = selectedServices.reduce((sum, s) => sum + Number(s.price), 0);
  const totalDuration = selectedServices.reduce((sum, s) => sum + s.duration_minutes, 0);

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-lg font-bold text-slate-900 dark:text-white">
          4. Tus datos para confirmar
        </h2>
        <p className="text-sm text-slate-500 dark:text-slate-400">
          Sin crear cuentas ni contraseñas. Solo tu nombre y WhatsApp.
        </p>
      </div>

      {/* Resumen de la cita */}
      <div className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
        <div className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300">
          <Calendar className="h-4 w-4 text-brand-600" />
          <span className="capitalize font-medium">
            {formatDateInZone(selectedSlot.slot_start, tenant.timezone)}
          </span>
          <span>·</span>
          <span className="font-bold text-slate-900 dark:text-white">
            {formatSlotTimeInZone(selectedSlot.slot_start, tenant.timezone)}
          </span>
        </div>

        <div className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300">
          <User className="h-4 w-4 text-brand-600" />
          <span>{selectedStaff ? selectedStaff.full_name : 'Cualquiera disponible'}</span>
          <span>·</span>
          <Clock className="h-3.5 w-3.5" />
          <span>{totalDuration} min</span>
        </div>

        <div className="border-t border-slate-100 pt-2.5 dark:border-slate-800">
          <div className="space-y-1">
            {selectedServices.map((s) => (
              <div key={s.id} className="flex justify-between text-xs">
                <span className="text-slate-700 dark:text-slate-300">{s.name}</span>
                <span className="font-medium text-slate-900 dark:text-white">
                  {formatCurrency(Number(s.price), tenant)}
                </span>
              </div>
            ))}
          </div>
          <div className="mt-2 flex justify-between border-t border-slate-100 pt-2 text-sm font-bold dark:border-slate-800">
            <span>Total estimado</span>
            <span className="text-brand-600 dark:text-brand-400">
              {formatCurrency(totalPrice, tenant)}
            </span>
          </div>
        </div>
      </div>

      {/* Formulario sin login */}
      <div className="space-y-4 rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
        <Input
          label="Tu nombre completo"
          required
          placeholder="Ej. María Gómez"
          value={clientName}
          onChange={(e) => onClientNameChange(e.target.value)}
        />

        <Input
          label="Número de WhatsApp"
          type="tel"
          required
          placeholder="Ej. 18095551234"
          value={clientWhatsapp}
          onChange={(e) => onClientWhatsappChange(e.target.value)}
          hint="Lo usaremos para enviarte tu recordatorio de cita."
        />

        <div className="space-y-1.5">
          <label className="block text-sm font-medium text-slate-700 dark:text-slate-300">
            Comentarios o preferencias (opcional)
          </label>
          <textarea
            rows={2}
            value={clientNotes}
            onChange={(e) => onClientNotesChange(e.target.value)}
            placeholder="Ej. Prefiero corte con tijera, llegaré 5 min antes..."
            className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
          />
        </div>
      </div>
    </div>
  );
}
