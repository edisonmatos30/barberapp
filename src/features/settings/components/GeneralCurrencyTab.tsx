import { useState, type FormEvent } from 'react';
import { CalendarCog, Check, Coins, Info, Settings2 } from 'lucide-react';
import { useAuth } from '@/features/auth/context/AuthContext';
import { supabase } from '@/services/supabase/client';
import {
  BUSINESS_TYPE_LABELS,
  type BookingSettings,
  type BusinessType,
} from '@/services/supabase/types';
import {
  COMMON_TIMEZONES,
  COUNTRY_CURRENCY_PRESETS,
  formatCurrency,
  type CurrencyPreset,
} from '@/utils/currencies';
import { Button } from '@/components/ui/Button';
import { Card, CardContent, CardHeader } from '@/components/ui/Card';
import { Input } from '@/components/ui/Input';
import { Select } from '@/components/ui/Select';
import { Badge } from '@/components/ui/Badge';

export function GeneralCurrencyTab() {
  const { activeTenant, refreshAuth } = useAuth();

  const [name, setName] = useState(activeTenant?.name || '');
  const [businessType, setBusinessType] = useState<BusinessType>(
    activeTenant?.business_type || 'barbershop'
  );
  const [whatsappNumber, setWhatsappNumber] = useState(activeTenant?.whatsapp_number || '');
  const [phone, setPhone] = useState(activeTenant?.phone || '');
  const [address, setAddress] = useState(activeTenant?.address || '');

  const [currencyCode, setCurrencyCode] = useState(activeTenant?.currency_code || 'USD');
  const [currencySymbol, setCurrencySymbol] = useState(activeTenant?.currency_symbol || '$');
  const [locale, setLocale] = useState(activeTenant?.locale || 'es-DO');
  const [timezone, setTimezone] = useState(activeTenant?.timezone || 'America/Santo_Domingo');

  const [bookingSettings, setBookingSettings] = useState<BookingSettings>({
    slot_interval_minutes: activeTenant?.booking_settings?.slot_interval_minutes ?? 15,
    min_advance_minutes: activeTenant?.booking_settings?.min_advance_minutes ?? 60,
    max_advance_days: activeTenant?.booking_settings?.max_advance_days ?? 30,
    allow_any_staff: activeTenant?.booking_settings?.allow_any_staff ?? true,
    auto_confirm: activeTenant?.booking_settings?.auto_confirm ?? false,
  });

  const [saving, setSaving] = useState(false);
  const [savedMsg, setSavedMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  if (!activeTenant) return null;

  const applyPreset = (presetId: string) => {
    const found: CurrencyPreset | undefined = COUNTRY_CURRENCY_PRESETS.find(
      (p) => p.id === presetId
    );
    if (!found) return;
    setCurrencyCode(found.currency_code);
    setCurrencySymbol(found.currency_symbol);
    setLocale(found.locale);
    setTimezone(found.timezone);
  };

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    setSavedMsg(null);

    try {
      const { error: updateErr } = await supabase
        .from('tenants')
        .update({
          name: name.trim(),
          business_type: businessType,
          whatsapp_number: whatsappNumber.trim() || null,
          phone: phone.trim() || null,
          address: address.trim() || null,
          currency_code: currencyCode.trim().toUpperCase(),
          currency_symbol: currencySymbol.trim(),
          locale: locale.trim(),
          timezone,
          booking_settings: bookingSettings,
        })
        .eq('id', activeTenant.id);

      if (updateErr) throw updateErr;
      await refreshAuth();
      setSavedMsg('Configuración general, moneda y reservas guardadas.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error al guardar cambios.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={handleSave} className="space-y-6">
      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700 dark:border-rose-900/50 dark:bg-rose-950/50 dark:text-rose-300">
          {error}
        </div>
      )}
      {savedMsg && (
        <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-700 dark:border-emerald-900/50 dark:bg-emerald-950/50 dark:text-emerald-300">
          <Check className="h-4 w-4" />
          {savedMsg}
        </div>
      )}

      <Card>
        <CardHeader>
          <div className="flex items-center gap-2">
            <Settings2 className="h-4 w-4 text-brand-600" />
            <h2 className="text-base font-semibold text-slate-900 dark:text-white">
              Información del Negocio
            </h2>
          </div>
        </CardHeader>
        <CardContent className="grid gap-4 sm:grid-cols-2">
          <Input
            label="Nombre comercial"
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
          <Select
            label="Tipo de negocio"
            value={businessType}
            onChange={(e) => setBusinessType(e.target.value as BusinessType)}
          >
            {(Object.keys(BUSINESS_TYPE_LABELS) as BusinessType[]).map((key) => (
              <option key={key} value={key}>
                {BUSINESS_TYPE_LABELS[key]}
              </option>
            ))}
          </Select>
          <Input
            label="WhatsApp del negocio"
            value={whatsappNumber}
            onChange={(e) => setWhatsappNumber(e.target.value)}
            placeholder="18095551234"
          />
          <Input
            label="Teléfono fijo / alternativo"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            placeholder="809-555-1234"
          />
          <Input
            label="Dirección física"
            value={address}
            onChange={(e) => setAddress(e.target.value)}
            placeholder="Av. Principal #45, Local 2"
          />
          <Input
            label="URL Pública de Reservas"
            disabled
            value={`${window.location.origin}/${activeTenant.slug}/reservar`}
          />
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Coins className="h-4 w-4 text-brand-600" />
              <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                Moneda y Zona Horaria
              </h2>
            </div>
            <Badge variant="info">
              Vista previa:{' '}
              {formatCurrency(1500, {
                currency_code: currencyCode,
                currency_symbol: currencySymbol,
                locale,
              })}
            </Badge>
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          <Select
            label="Aplicar plantilla rápida por país"
            defaultValue=""
            onChange={(e) => applyPreset(e.target.value)}
          >
            <option value="" disabled>
              Selecciona un país para rellenar moneda y zona horaria...
            </option>
            {COUNTRY_CURRENCY_PRESETS.map((p) => (
              <option key={p.id} value={p.id}>
                {p.flag} {p.country} — {p.currency_symbol} ({p.currency_code})
              </option>
            ))}
          </Select>

          <div className="grid gap-4 sm:grid-cols-3">
            <Input
              label="Código ISO"
              required
              maxLength={5}
              value={currencyCode}
              onChange={(e) => setCurrencyCode(e.target.value.toUpperCase())}
            />
            <Input
              label="Símbolo"
              required
              maxLength={6}
              value={currencySymbol}
              onChange={(e) => setCurrencySymbol(e.target.value)}
            />
            <Input
              label="Locale numérico"
              required
              value={locale}
              onChange={(e) => setLocale(e.target.value)}
            />
          </div>

          <Select
            label="Zona horaria"
            value={timezone}
            onChange={(e) => setTimezone(e.target.value)}
          >
            {COMMON_TIMEZONES.map((tz) => (
              <option key={tz} value={tz}>
                {tz}
              </option>
            ))}
          </Select>

          <div className="flex items-start gap-2.5 rounded-xl bg-slate-50 p-3 text-xs text-slate-600 dark:bg-slate-800/60 dark:text-slate-300">
            <Info className="mt-0.5 h-4 w-4 shrink-0 text-brand-500" />
            <span>
              Puedes cambiar tu moneda cuando lo necesites. Los cobros, pagos y gastos pasados conservan su código de moneda original para proteger la integridad de tus reportes.
            </span>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <div className="flex items-center gap-2">
            <CalendarCog className="h-4 w-4 text-brand-600" />
            <h2 className="text-base font-semibold text-slate-900 dark:text-white">
              Reglas del Portal Público de Reservas
            </h2>
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-3">
            <Select
              label="Intervalo de horarios"
              value={String(bookingSettings.slot_interval_minutes)}
              onChange={(e) =>
                setBookingSettings((s) => ({
                  ...s,
                  slot_interval_minutes: Number(e.target.value),
                }))
              }
            >
              <option value="15">Cada 15 minutos</option>
              <option value="30">Cada 30 minutos</option>
              <option value="45">Cada 45 minutos</option>
              <option value="60">Cada 60 minutos</option>
            </Select>

            <Input
              label="Anticipación mínima (min)"
              type="number"
              min="0"
              step="15"
              value={String(bookingSettings.min_advance_minutes)}
              onChange={(e) =>
                setBookingSettings((s) => ({
                  ...s,
                  min_advance_minutes: Math.max(0, Number(e.target.value) || 0),
                }))
              }
            />

            <Input
              label="Máximo de días a futuro"
              type="number"
              min="1"
              max="365"
              value={String(bookingSettings.max_advance_days)}
              onChange={(e) =>
                setBookingSettings((s) => ({
                  ...s,
                  max_advance_days: Math.max(1, Number(e.target.value) || 30),
                }))
              }
            />
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <label className="flex cursor-pointer items-center justify-between rounded-xl border border-slate-200 p-3.5 dark:border-slate-800">
              <div>
                <p className="text-sm font-medium text-slate-900 dark:text-white">
                  Permitir &quot;Cualquiera disponible&quot;
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  El sistema asigna automáticamente al primer profesional libre.
                </p>
              </div>
              <input
                type="checkbox"
                checked={bookingSettings.allow_any_staff}
                onChange={(e) =>
                  setBookingSettings((s) => ({ ...s, allow_any_staff: e.target.checked }))
                }
                className="h-4 w-4 rounded border-slate-300 text-brand-600 focus:ring-brand-500"
              />
            </label>

            <label className="flex cursor-pointer items-center justify-between rounded-xl border border-slate-200 p-3.5 dark:border-slate-800">
              <div>
                <p className="text-sm font-medium text-slate-900 dark:text-white">
                  Auto-confirmar citas online
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Las reservas públicas entran confirmadas sin aprobación manual.
                </p>
              </div>
              <input
                type="checkbox"
                checked={bookingSettings.auto_confirm}
                onChange={(e) =>
                  setBookingSettings((s) => ({ ...s, auto_confirm: e.target.checked }))
                }
                className="h-4 w-4 rounded border-slate-300 text-brand-600 focus:ring-brand-500"
              />
            </label>
          </div>
        </CardContent>
      </Card>

      <div className="flex justify-end">
        <Button type="submit" loading={saving}>
          Guardar configuración general
        </Button>
      </div>
    </form>
  );
}
