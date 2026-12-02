import { useState } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import { Check, ChevronLeft, ChevronRight, Scissors } from 'lucide-react';
import { useAuth } from '@/features/auth/context/AuthContext';
import { supabase } from '@/services/supabase/client';
import type { BusinessHour } from '@/services/supabase/types';
import { Button } from '@/components/ui/Button';
import { Card, CardContent } from '@/components/ui/Card';
import { ThemeToggle } from '@/components/layout/ThemeToggle';
import {
  StepBusinessProfile,
  type BusinessProfileForm,
} from '../components/StepBusinessProfile';
import {
  StepRegionCurrency,
  type RegionCurrencyForm,
} from '../components/StepRegionCurrency';
import { DEFAULT_WEEKLY_HOURS, StepBaseHours } from '../components/StepBaseHours';
import { StepFirstService, type FirstServiceForm } from '../components/StepFirstService';
import { cn } from '@/utils/cn';

const STEPS = [
  'Negocio',
  'Moneda y Región',
  'Horarios',
  'Primer Servicio',
];

export function OnboardingWizardPage() {
  const { user, activeTenant, isSuperAdmin, isSupportMode, refreshAuth } = useAuth();
  const navigate = useNavigate();

  const [step, setStep] = useState(0);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [profileForm, setProfileForm] = useState<BusinessProfileForm>({
    name: activeTenant?.name || '',
    slug: activeTenant?.slug || '',
    slugTouched: Boolean(activeTenant?.slug),
    businessType: activeTenant?.business_type || 'barbershop',
    whatsappNumber: activeTenant?.whatsapp_number || '',
  });

  const [regionForm, setRegionForm] = useState<RegionCurrencyForm>({
    currency_code: activeTenant?.currency_code || 'DOP',
    currency_symbol: activeTenant?.currency_symbol || 'RD$',
    locale: activeTenant?.locale || 'es-DO',
    timezone: activeTenant?.timezone || 'America/Santo_Domingo',
  });

  const [hours, setHours] = useState<BusinessHour[]>(DEFAULT_WEEKLY_HOURS);

  const [serviceForm, setServiceForm] = useState<FirstServiceForm>({
    name: '',
    price: '500',
    duration_minutes: '30',
    commission_value: '50',
  });

  if (isSuperAdmin && !isSupportMode) {
    return <Navigate to="/super-admin" replace />;
  }

  if (activeTenant?.onboarding_completed) {
    return <Navigate to="/app" replace />;
  }

  const handleNext = () => {
    setError(null);
    if (step === 0) {
      if (!profileForm.name.trim()) {
        setError('Ingresa el nombre de tu negocio.');
        return;
      }
      if (!profileForm.slug.trim()) {
        setError('El enlace público (slug) es obligatorio.');
        return;
      }
    }
    if (step === 1) {
      if (!regionForm.currency_code.trim() || !regionForm.currency_symbol.trim()) {
        setError('Define el código y símbolo de moneda.');
        return;
      }
    }
    setStep((s) => Math.min(s + 1, STEPS.length - 1));
  };

  const handleFinish = async (skipService = false) => {
    setError(null);
    setSubmitting(true);
    try {
      let tenantId = activeTenant?.id;

      if (!tenantId) {
        const { data: regData, error: regErr } = await supabase.rpc(
          'register_tenant_and_owner',
          {
            p_business_name: profileForm.name.trim(),
            p_slug: profileForm.slug.trim(),
            p_business_type: profileForm.businessType,
            p_owner_name: (user?.user_metadata?.full_name as string | undefined) || null,
            p_whatsapp_number: profileForm.whatsappNumber.trim() || null,
            p_currency_code: regionForm.currency_code.trim(),
            p_currency_symbol: regionForm.currency_symbol.trim(),
            p_locale: regionForm.locale.trim(),
            p_timezone: regionForm.timezone,
          }
        );
        if (regErr) throw regErr;
        tenantId = (regData as { tenant_id: string }).tenant_id;
      }

      const firstServicePayload =
        !skipService && serviceForm.name.trim()
          ? {
              name: serviceForm.name.trim(),
              price: Number(serviceForm.price) || 0,
              duration_minutes: Number(serviceForm.duration_minutes) || 30,
              commission_value: Number(serviceForm.commission_value) || 0,
            }
          : null;

      const { error: compErr } = await supabase.rpc('complete_tenant_onboarding', {
        p_tenant_id: tenantId,
        p_name: profileForm.name.trim(),
        p_slug: profileForm.slug.trim(),
        p_business_type: profileForm.businessType,
        p_whatsapp_number: profileForm.whatsappNumber.trim() || null,
        p_currency_code: regionForm.currency_code.trim(),
        p_currency_symbol: regionForm.currency_symbol.trim(),
        p_locale: regionForm.locale.trim(),
        p_timezone: regionForm.timezone,
        p_hours: hours,
        p_first_service: firstServicePayload,
      });

      if (compErr) throw compErr;

      await refreshAuth();
      navigate('/app', { replace: true });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo completar la configuración.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 px-4 py-8 dark:bg-slate-950">
      <div className="mx-auto max-w-2xl space-y-6">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-brand-600 text-white">
              <Scissors className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-base font-bold text-slate-900 dark:text-white">
                Configuración Inicial
              </h1>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Paso {step + 1} de {STEPS.length}: {STEPS[step]}
              </p>
            </div>
          </div>
          <ThemeToggle />
        </div>

        {/* Stepper */}
        <div className="grid grid-cols-4 gap-2">
          {STEPS.map((label, idx) => (
            <div key={label} className="space-y-1.5">
              <div
                className={cn(
                  'h-1.5 rounded-full transition-colors',
                  idx <= step ? 'bg-brand-600 dark:bg-brand-400' : 'bg-slate-200 dark:bg-slate-800'
                )}
              />
              <p
                className={cn(
                  'hidden text-[11px] font-medium sm:block',
                  idx === step
                    ? 'text-brand-600 dark:text-brand-400'
                    : 'text-slate-400 dark:text-slate-500'
                )}
              >
                {label}
              </p>
            </div>
          ))}
        </div>

        <Card>
          <CardContent className="space-y-6 p-5 sm:p-6">
            {error && (
              <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm text-rose-700 dark:border-rose-900/50 dark:bg-rose-950/50 dark:text-rose-300">
                {error}
              </div>
            )}

            {step === 0 && (
              <StepBusinessProfile value={profileForm} onChange={setProfileForm} />
            )}
            {step === 1 && (
              <StepRegionCurrency value={regionForm} onChange={setRegionForm} />
            )}
            {step === 2 && <StepBaseHours hours={hours} onChange={setHours} />}
            {step === 3 && (
              <StepFirstService
                value={serviceForm}
                currencySymbol={regionForm.currency_symbol}
                onChange={setServiceForm}
              />
            )}

            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-4 dark:border-slate-800">
              <Button
                type="button"
                variant="outline"
                disabled={step === 0 || submitting}
                onClick={() => setStep((s) => Math.max(0, s - 1))}
              >
                <ChevronLeft className="h-4 w-4" />
                Atrás
              </Button>

              {step < STEPS.length - 1 ? (
                <Button type="button" onClick={handleNext}>
                  Siguiente
                  <ChevronRight className="h-4 w-4" />
                </Button>
              ) : (
                <div className="flex flex-wrap gap-2">
                  <Button
                    type="button"
                    variant="ghost"
                    disabled={submitting}
                    onClick={() => void handleFinish(true)}
                  >
                    Omitir y finalizar
                  </Button>
                  <Button
                    type="button"
                    loading={submitting}
                    onClick={() => void handleFinish(false)}
                  >
                    <Check className="h-4 w-4" />
                    Finalizar configuración
                  </Button>
                </div>
              )}
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
