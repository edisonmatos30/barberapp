import { useMemo, useState } from 'react';
import { useParams } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import { Check, ChevronLeft, ChevronRight, MapPin, Scissors } from 'lucide-react';
import { supabase } from '@/services/supabase/client';
import { BUSINESS_TYPE_LABELS } from '@/services/supabase/types';
import { normalizeWhatsAppPhone } from '@/services/whatsapp';
import { formatCurrency } from '@/utils/currencies';
import { toLocalDateKey } from '@/utils/dates';
import { cn } from '@/utils/cn';
import { Card, CardContent } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Spinner } from '@/components/ui/Spinner';
import { ThemeToggle } from '@/components/layout/ThemeToggle';
import type { AvailableSlot, BookingConfirmationResult } from '../types';
import { usePublicTenantInfo } from '../hooks/usePublicBooking';
import { StepServices } from '../components/StepServices';
import { StepStaff } from '../components/StepStaff';
import { StepDateTime } from '../components/StepDateTime';
import { StepClientInfo } from '../components/StepClientInfo';
import { BookingConfirmation } from '../components/BookingConfirmation';

const STEPS = ['Servicios', 'Profesional', 'Fecha y Hora', 'Tus Datos'];

export function PublicBookingPage() {
  const { slug } = useParams<{ slug: string }>();
  const queryClient = useQueryClient();

  const { data, isLoading } = usePublicTenantInfo(slug);

  const [step, setStep] = useState(0);
  const [selectedServiceIds, setSelectedServiceIds] = useState<string[]>([]);
  const [selectedStaffId, setSelectedStaffId] = useState<string | null>(null);
  const [selectedDateKey, setSelectedDateKey] = useState<string>(() => toLocalDateKey(new Date()));
  const [selectedSlot, setSelectedSlot] = useState<AvailableSlot | null>(null);

  const [clientName, setClientName] = useState('');
  const [clientWhatsapp, setClientWhatsapp] = useState('');
  const [clientNotes, setClientNotes] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmation, setConfirmation] = useState<BookingConfirmationResult | null>(null);

  const services = data?.services ?? [];
  const categories = data?.categories ?? [];
  const staff = data?.staff ?? [];
  const businessHours = data?.business_hours ?? [];

  const selectedServices = useMemo(
    () => services.filter((s) => selectedServiceIds.includes(s.id)),
    [services, selectedServiceIds]
  );

  const selectedStaff = useMemo(
    () => (selectedStaffId ? staff.find((m) => m.id === selectedStaffId) ?? null : null),
    [staff, selectedStaffId]
  );

  const totalPrice = selectedServices.reduce((sum, s) => sum + Number(s.price), 0);
  const totalDuration = selectedServices.reduce((sum, s) => sum + s.duration_minutes, 0);

  if (isLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 dark:bg-slate-950">
        <Spinner size="lg" className="text-brand-600" />
      </div>
    );
  }

  if (!data) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 p-4 dark:bg-slate-950">
        <Card className="w-full max-w-md text-center">
          <CardContent className="space-y-3 p-6">
            <h1 className="text-xl font-bold text-slate-900 dark:text-white">
              Negocio no encontrado
            </h1>
            <p className="text-sm text-slate-500 dark:text-slate-400">
              Verifica el enlace de reservas o solicita el link correcto al negocio.
            </p>
          </CardContent>
        </Card>
      </div>
    );
  }

  if (data.unavailable || !data.tenant) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 p-4 dark:bg-slate-950">
        <Card className="w-full max-w-md text-center">
          <CardContent className="space-y-3 p-6">
            <h1 className="text-xl font-bold text-slate-900 dark:text-white">
              {data.tenant_name || 'Portal temporalmente no disponible'}
            </h1>
            <p className="text-sm text-slate-500 dark:text-slate-400">
              Las reservas en línea de este negocio están pausadas temporalmente.
            </p>
          </CardContent>
        </Card>
      </div>
    );
  }

  const tenant = data.tenant;

  const handleToggleService = (id: string) => {
    setError(null);
    setSelectedSlot(null);
    setSelectedServiceIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const handleSelectStaff = (staffId: string | null) => {
    setError(null);
    setSelectedSlot(null);
    setSelectedStaffId(staffId);
  };

  const handleSelectDateKey = (dateKey: string) => {
    setError(null);
    setSelectedSlot(null);
    setSelectedDateKey(dateKey);
  };

  const handleNext = () => {
    setError(null);
    if (step === 0) {
      if (selectedServiceIds.length === 0) {
        setError('Selecciona al menos un servicio para continuar.');
        return;
      }
      // Si allow_any_staff está desactivado, preseleccionar el primer profesional elegible
      if (!tenant.booking_settings?.allow_any_staff && !selectedStaffId && staff.length > 0) {
        const eligible = staff.find(
          (m) =>
            m.service_ids.length === 0 ||
            selectedServiceIds.every((id) => m.service_ids.includes(id))
        );
        if (eligible) setSelectedStaffId(eligible.id);
      }
    }
    if (step === 1 && !tenant.booking_settings?.allow_any_staff && !selectedStaffId) {
      setError('Selecciona un profesional para continuar.');
      return;
    }
    if (step === 2 && !selectedSlot) {
      setError('Elige un horario disponible para continuar.');
      return;
    }
    setStep((s) => Math.min(s + 1, STEPS.length - 1));
  };

  const handleConfirmBooking = async () => {
    setError(null);
    if (!clientName.trim()) {
      setError('Ingresa tu nombre completo.');
      return;
    }
    const cleanWa = normalizeWhatsAppPhone(clientWhatsapp);
    if (cleanWa.length < 7) {
      setError('Ingresa un número de WhatsApp válido (incluyendo código de área/país).');
      return;
    }
    if (!selectedSlot) {
      setError('Selecciona un horario válido.');
      setStep(2);
      return;
    }

    setSubmitting(true);
    try {
      const { data: bookingRes, error: rpcErr } = await supabase.rpc('create_public_booking', {
        p_tenant_slug: tenant.slug,
        p_service_ids: selectedServiceIds,
        p_staff_id: selectedStaffId,
        p_start_at: selectedSlot.slot_start,
        p_client_name: clientName.trim(),
        p_client_whatsapp: cleanWa,
        p_client_notes: clientNotes.trim() || null,
      });

      if (rpcErr) throw rpcErr;

      await queryClient.invalidateQueries({ queryKey: ['public-booking', 'slots', tenant.slug] });
      setConfirmation(bookingRes as BookingConfirmationResult);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'No se pudo completar la reserva.';
      if (
        msg.toLowerCase().includes('disponible') ||
        msg.includes('no_overlapping_staff_appointments') ||
        msg.includes('23P01')
      ) {
        setError('Ese horario acaba de ser reservado. Por favor elige otro horario disponible.');
        setSelectedSlot(null);
        setStep(2);
        void queryClient.invalidateQueries({ queryKey: ['public-booking', 'slots', tenant.slug] });
      } else {
        setError(msg);
      }
    } finally {
      setSubmitting(false);
    }
  };

  const resetBooking = () => {
    setConfirmation(null);
    setStep(0);
    setSelectedServiceIds([]);
    setSelectedStaffId(null);
    setSelectedSlot(null);
    setClientName('');
    setClientWhatsapp('');
    setClientNotes('');
    setError(null);
  };

  return (
    <div className="min-h-screen bg-slate-50 pb-28 dark:bg-slate-950">
      {/* Cabecera del negocio */}
      <header className="border-b border-slate-200/80 bg-white/95 backdrop-blur-md dark:border-slate-800 dark:bg-slate-900/95">
        <div className="mx-auto flex max-w-2xl items-center justify-between px-4 py-4">
          <div className="flex min-w-0 items-center gap-3">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-brand-600 text-white shadow-xs">
              <Scissors className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <h1 className="truncate text-lg font-bold text-slate-900 dark:text-white">
                {tenant.name}
              </h1>
              <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                <span>{BUSINESS_TYPE_LABELS[tenant.business_type]}</span>
                {tenant.address && (
                  <span className="inline-flex items-center gap-1 truncate">
                    · <MapPin className="h-3 w-3 shrink-0" /> {tenant.address}
                  </span>
                )}
              </div>
            </div>
          </div>
          <ThemeToggle />
        </div>
      </header>

      <main className="mx-auto max-w-2xl space-y-5 px-4 pt-6">
        {confirmation ? (
          <BookingConfirmation
            tenant={tenant}
            result={confirmation}
            selectedServices={selectedServices}
            staffList={staff}
            clientName={clientName.trim()}
            onBookAnother={resetBooking}
          />
        ) : services.length === 0 ? (
          <Card>
            <CardContent className="p-8 text-center text-sm text-slate-500 dark:text-slate-400">
              Este negocio aún no tiene servicios publicados para reserva en línea.
            </CardContent>
          </Card>
        ) : (
          <>
            {/* Barra de progreso 4 pasos */}
            <div className="grid grid-cols-4 gap-2">
              {STEPS.map((label, idx) => (
                <div key={label} className="space-y-1">
                  <div
                    className={cn(
                      'h-1.5 rounded-full transition-colors',
                      idx <= step
                        ? 'bg-brand-600 dark:bg-brand-400'
                        : 'bg-slate-200 dark:bg-slate-800'
                    )}
                  />
                  <p
                    className={cn(
                      'truncate text-[11px] font-medium',
                      idx === step
                        ? 'text-brand-600 dark:text-brand-400'
                        : 'text-slate-400 dark:text-slate-500'
                    )}
                  >
                    {idx + 1}. {label}
                  </p>
                </div>
              ))}
            </div>

            {error && (
              <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700 dark:border-rose-900/50 dark:bg-rose-950/50 dark:text-rose-300">
                {error}
              </div>
            )}

            {step === 0 && (
              <StepServices
                tenant={tenant}
                categories={categories}
                services={services}
                selectedServiceIds={selectedServiceIds}
                onToggleService={handleToggleService}
              />
            )}

            {step === 1 && (
              <StepStaff
                tenant={tenant}
                staff={staff}
                selectedServiceIds={selectedServiceIds}
                selectedStaffId={selectedStaffId}
                onSelectStaff={handleSelectStaff}
              />
            )}

            {step === 2 && (
              <StepDateTime
                tenant={tenant}
                businessHours={businessHours}
                selectedServiceIds={selectedServiceIds}
                selectedStaffId={selectedStaffId}
                selectedDateKey={selectedDateKey}
                selectedSlot={selectedSlot}
                onSelectDateKey={handleSelectDateKey}
                onSelectSlot={(slot) => {
                  setError(null);
                  setSelectedSlot(slot);
                }}
              />
            )}

            {step === 3 && selectedSlot && (
              <StepClientInfo
                tenant={tenant}
                selectedServices={selectedServices}
                selectedStaff={selectedStaff}
                selectedSlot={selectedSlot}
                clientName={clientName}
                clientWhatsapp={clientWhatsapp}
                clientNotes={clientNotes}
                onClientNameChange={setClientName}
                onClientWhatsappChange={setClientWhatsapp}
                onClientNotesChange={setClientNotes}
              />
            )}
          </>
        )}
      </main>

      {/* Barra inferior fija estilo mobile-first */}
      {!confirmation && services.length > 0 && (
        <div className="pb-safe fixed inset-x-0 bottom-0 z-30 border-t border-slate-200 bg-white/95 backdrop-blur-md dark:border-slate-800 dark:bg-slate-900/95">
          <div className="mx-auto flex max-w-2xl items-center justify-between gap-3 px-4 py-3">
            <div className="min-w-0">
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {selectedServices.length} serv. · {totalDuration} min
              </p>
              <p className="text-base font-bold text-slate-900 dark:text-white">
                {formatCurrency(totalPrice, tenant)}
              </p>
            </div>

            <div className="flex items-center gap-2">
              {step > 0 && (
                <Button
                  type="button"
                  variant="outline"
                  disabled={submitting}
                  onClick={() => {
                    setError(null);
                    setStep((s) => Math.max(0, s - 1));
                  }}
                >
                  <ChevronLeft className="h-4 w-4" />
                  Atrás
                </Button>
              )}

              {step < STEPS.length - 1 ? (
                <Button type="button" onClick={handleNext}>
                  Continuar
                  <ChevronRight className="h-4 w-4" />
                </Button>
              ) : (
                <Button
                  type="button"
                  loading={submitting}
                  onClick={() => void handleConfirmBooking()}
                >
                  <Check className="h-4 w-4" />
                  Confirmar cita
                </Button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
