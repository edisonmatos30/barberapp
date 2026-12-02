import { CalendarPlus, CheckCircle2, MessageCircle, RotateCcw } from 'lucide-react';
import type {
  BookingConfirmationResult,
  PublicService,
  PublicStaffMember,
  PublicTenantInfo,
} from '../types';
import {
  buildGoogleCalendarUrl,
  formatDateInZone,
  formatSlotTimeInZone,
} from '../hooks/usePublicBooking';
import { buildWhatsAppUrl } from '@/services/whatsapp';
import { formatCurrency } from '@/utils/currencies';
import { Card, CardContent } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';

interface Props {
  tenant: PublicTenantInfo;
  result: BookingConfirmationResult;
  selectedServices: PublicService[];
  staffList: PublicStaffMember[];
  clientName: string;
  onBookAnother: () => void;
}

export function BookingConfirmation({
  tenant,
  result,
  selectedServices,
  staffList,
  clientName,
  onBookAnother,
}: Props) {
  const assignedStaff = staffList.find((s) => s.id === result.staff_id);
  const serviceNames = selectedServices.map((s) => s.name).join(', ');
  const formattedDate = formatDateInZone(result.start_at, tenant.timezone);
  const formattedTime = formatSlotTimeInZone(result.start_at, tenant.timezone);

  const gcalUrl = buildGoogleCalendarUrl({
    title: `${serviceNames} — ${tenant.name}`,
    startIso: result.start_at,
    endIso: result.end_at,
    details: `Profesional: ${assignedStaff?.full_name || 'Asignado'}\nTotal: ${formatCurrency(Number(result.total_amount), tenant)}`,
    location: tenant.address,
  });

  const whatsappConfirmUrl = tenant.whatsapp_number
    ? buildWhatsAppUrl(
        tenant.whatsapp_number,
        `Hola ${tenant.name}, acabo de agendar mi cita (${serviceNames}) a nombre de ${clientName} para el ${formattedDate} a las ${formattedTime}.`
      )
    : null;

  return (
    <Card>
      <CardContent className="space-y-6 p-6 text-center sm:p-8">
        <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-emerald-50 text-emerald-600 dark:bg-emerald-950/60 dark:text-emerald-400">
          <CheckCircle2 className="h-9 w-9" />
        </div>

        <div className="space-y-2">
          <Badge variant={result.status === 'confirmed' ? 'success' : 'warning'}>
            {result.status === 'confirmed'
              ? 'Cita Confirmada'
              : 'Reserva Recibida (Pendiente de confirmación)'}
          </Badge>
          <h2 className="text-2xl font-bold text-slate-900 dark:text-white">
            ¡Listo, {clientName}!
          </h2>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Tu cita en <strong>{tenant.name}</strong> ha quedado registrada.
          </p>
        </div>

        <div className="space-y-2 rounded-2xl border border-slate-200 bg-slate-50 p-4 text-left text-sm dark:border-slate-800 dark:bg-slate-950/60">
          <div className="flex justify-between gap-2">
            <span className="text-slate-500">Fecha y hora:</span>
            <span className="text-right font-semibold capitalize text-slate-900 dark:text-white">
              {formattedDate}, {formattedTime}
            </span>
          </div>
          <div className="flex justify-between gap-2">
            <span className="text-slate-500">Servicios:</span>
            <span className="text-right font-medium text-slate-900 dark:text-white">
              {serviceNames}
            </span>
          </div>
          {assignedStaff && (
            <div className="flex justify-between gap-2">
              <span className="text-slate-500">Profesional:</span>
              <span className="font-medium text-slate-900 dark:text-white">
                {assignedStaff.full_name}
              </span>
            </div>
          )}
          <div className="flex justify-between gap-2 border-t border-slate-200 pt-2 dark:border-slate-800">
            <span className="font-medium text-slate-600 dark:text-slate-300">Total:</span>
            <span className="font-bold text-brand-600 dark:text-brand-400">
              {formatCurrency(Number(result.total_amount), tenant)}
            </span>
          </div>
        </div>

        <div className="flex flex-col gap-2.5 sm:flex-row">
          <a href={gcalUrl} target="_blank" rel="noreferrer" className="flex-1">
            <Button variant="outline" className="w-full">
              <CalendarPlus className="h-4 w-4" />
              Agregar a Google Calendar
            </Button>
          </a>
          {whatsappConfirmUrl && (
            <a href={whatsappConfirmUrl} target="_blank" rel="noreferrer" className="flex-1">
              <Button variant="primary" className="w-full">
                <MessageCircle className="h-4 w-4" />
                Escribir al WhatsApp
              </Button>
            </a>
          )}
        </div>

        <button
          type="button"
          onClick={onBookAnother}
          className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200"
        >
          <RotateCcw className="h-3.5 w-3.5" />
          Hacer otra reserva
        </button>
      </CardContent>
    </Card>
  );
}
