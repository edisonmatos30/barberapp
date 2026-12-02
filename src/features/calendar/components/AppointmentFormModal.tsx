import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { Plus, Search, UserPlus } from 'lucide-react';
import { supabase } from '@/services/supabase/client';
import {
  APPOINTMENT_STATUS_META,
  type Appointment,
  type AppointmentStatus,
  type Client,
  type Profile,
  type Service,
} from '@/services/supabase/types';
import { normalizeWhatsAppPhone } from '@/services/whatsapp';
import { useAuth } from '@/features/auth/context/AuthContext';
import { Modal } from '@/components/ui/Modal';
import { Input } from '@/components/ui/Input';
import { Select } from '@/components/ui/Select';
import { Button } from '@/components/ui/Button';
import { CurrencyDisplay } from '@/components/shared/CurrencyDisplay';
import {
  combineLocalDateAndTime,
  formatTime12h,
  formatTime24Input,
  toLocalDateKey,
} from '@/utils/dates';

interface Props {
  open: boolean;
  appointment: Appointment | null;
  defaultDateKey?: string;
  defaultTime?: string;
  defaultStaffId?: string;
  defaultClientId?: string;
  staffList: Profile[];
  services: Service[];
  clients: Client[];
  onClose: () => void;
  onSaved: () => void;
  onClientCreated: () => void;
}

const ALL_STATUSES: AppointmentStatus[] = [
  'pending',
  'confirmed',
  'in_progress',
  'completed',
  'cancelled',
  'no_show',
];

export function AppointmentFormModal({
  open,
  appointment,
  defaultDateKey,
  defaultTime,
  defaultStaffId,
  defaultClientId,
  staffList,
  services,
  clients,
  onClose,
  onSaved,
  onClientCreated,
}: Props) {
  const { activeTenant, user } = useAuth();

  const [clientId, setClientId] = useState('');
  const [clientSearch, setClientSearch] = useState('');
  const [showQuickClient, setShowQuickClient] = useState(false);
  const [quickName, setQuickName] = useState('');
  const [quickWhatsapp, setQuickWhatsapp] = useState('');
  const [creatingClient, setCreatingClient] = useState(false);

  const [staffId, setStaffId] = useState('');
  const [selectedServiceIds, setSelectedServiceIds] = useState<string[]>([]);
  const [dateKey, setDateKey] = useState(toLocalDateKey(new Date()));
  const [startTime, setStartTime] = useState('09:00');
  const [status, setStatus] = useState<AppointmentStatus>('confirmed');
  const [discount, setDiscount] = useState('0');
  const [clientNotes, setClientNotes] = useState('');
  const [internalNotes, setInternalNotes] = useState('');

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setError(null);
    setShowQuickClient(false);
    setClientSearch('');

    if (appointment) {
      setClientId(appointment.client_id);
      setStaffId(appointment.staff_id);
      setSelectedServiceIds(
        (appointment.appointment_services || [])
          .map((s) => s.service_id)
          .filter((id): id is string => Boolean(id))
      );
      const startDate = new Date(appointment.start_at);
      setDateKey(toLocalDateKey(startDate));
      setStartTime(formatTime24Input(startDate));
      setStatus(appointment.status);
      setDiscount(String(appointment.discount_amount || 0));
      setClientNotes(appointment.client_notes || '');
      setInternalNotes(appointment.internal_notes || '');
    } else {
      setClientId(defaultClientId || clients[0]?.id || '');
      setStaffId(defaultStaffId || staffList[0]?.id || '');
      setSelectedServiceIds(services[0]?.id ? [services[0].id] : []);
      setDateKey(defaultDateKey || toLocalDateKey(new Date()));
      setStartTime(defaultTime || '09:00');
      setStatus('confirmed');
      setDiscount('0');
      setClientNotes('');
      setInternalNotes('');
    }
  }, [
    open,
    appointment,
    defaultDateKey,
    defaultTime,
    defaultStaffId,
    defaultClientId,
    clients,
    staffList,
    services,
  ]);

  const filteredClients = useMemo(() => {
    const q = clientSearch.trim().toLowerCase();
    if (!q) return clients;
    return clients.filter(
      (c) =>
        c.full_name.toLowerCase().includes(q) ||
        (c.whatsapp_phone || '').includes(q) ||
        (c.phone || '').includes(q)
    );
  }, [clients, clientSearch]);

  const selectedServices = useMemo(
    () => services.filter((s) => selectedServiceIds.includes(s.id)),
    [services, selectedServiceIds]
  );

  const totalDuration = useMemo(() => {
    const sum = selectedServices.reduce((acc, s) => acc + s.duration_minutes, 0);
    return sum > 0 ? sum : 30;
  }, [selectedServices]);

  const subtotal = useMemo(
    () => selectedServices.reduce((acc, s) => acc + Number(s.price), 0),
    [selectedServices]
  );

  const parsedDiscount = Math.max(0, Number(discount) || 0);
  const totalAmount = Math.max(0, subtotal - parsedDiscount);

  const endDatePreview = useMemo(() => {
    const start = combineLocalDateAndTime(dateKey, startTime);
    return new Date(start.getTime() + totalDuration * 60000);
  }, [dateKey, startTime, totalDuration]);

  if (!activeTenant) return null;

  const toggleService = (id: string) => {
    setSelectedServiceIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const handleQuickCreateClient = async () => {
    if (!quickName.trim()) {
      setError('Ingresa el nombre del cliente rápido.');
      return;
    }
    setError(null);
    setCreatingClient(true);
    try {
      const cleanWa = normalizeWhatsAppPhone(quickWhatsapp);
      const { data, error: insErr } = await supabase
        .from('clients')
        .insert({
          tenant_id: activeTenant.id,
          full_name: quickName.trim(),
          whatsapp_phone: cleanWa || null,
          phone: cleanWa || null,
        })
        .select('*')
        .single();
      if (insErr) throw insErr;
      const created = data as Client;
      setClientId(created.id);
      setQuickName('');
      setQuickWhatsapp('');
      setShowQuickClient(false);
      onClientCreated();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo crear el cliente.');
    } finally {
      setCreatingClient(false);
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!clientId) {
      setError('Selecciona o crea un cliente para agendar la cita.');
      return;
    }
    if (!staffId) {
      setError('Selecciona un profesional.');
      return;
    }
    if (selectedServices.length === 0) {
      setError('Selecciona al menos un servicio.');
      return;
    }

    const startAt = combineLocalDateAndTime(dateKey, startTime);
    const endAt = new Date(startAt.getTime() + totalDuration * 60000);

    setSaving(true);
    try {
      let appointmentId = appointment?.id;

      const apptPayload = {
        tenant_id: activeTenant.id,
        client_id: clientId,
        staff_id: staffId,
        start_at: startAt.toISOString(),
        end_at: endAt.toISOString(),
        status,
        source: appointment?.source || ('internal' as const),
        client_notes: clientNotes.trim() || null,
        internal_notes: internalNotes.trim() || null,
        subtotal_amount: subtotal,
        discount_amount: parsedDiscount,
        total_amount: totalAmount,
        created_by: appointment?.created_by || user?.id || null,
      };

      if (appointment) {
        const { error: updErr } = await supabase
          .from('appointments')
          .update(apptPayload)
          .eq('id', appointment.id)
          .eq('tenant_id', activeTenant.id);
        if (updErr) throw updErr;

        await supabase
          .from('appointment_services')
          .delete()
          .eq('appointment_id', appointment.id)
          .eq('tenant_id', activeTenant.id);
      } else {
        const { data: inserted, error: insErr } = await supabase
          .from('appointments')
          .insert(apptPayload)
          .select('id')
          .single();
        if (insErr) throw insErr;
        appointmentId = (inserted as { id: string }).id;
      }

      const serviceRows = selectedServices.map((s) => {
        const calcCommission =
          s.commission_type === 'percentage'
            ? Math.round(Number(s.price) * Number(s.commission_value)) / 100
            : Number(s.commission_value);

        return {
          tenant_id: activeTenant.id,
          appointment_id: appointmentId!,
          service_id: s.id,
          service_name_snapshot: s.name,
          duration_minutes: s.duration_minutes,
          unit_price: Number(s.price),
          commission_type: s.commission_type,
          commission_value: Number(s.commission_value),
          calculated_commission: Number(calcCommission.toFixed(2)),
        };
      });

      const { error: svcErr } = await supabase
        .from('appointment_services')
        .insert(serviceRows);
      if (svcErr) throw svcErr;

      onSaved();
      onClose();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'No se pudo guardar la cita.';
      if (
        msg.includes('no_overlapping_staff_appointments') ||
        msg.includes('23P01') ||
        msg.toLowerCase().includes('exclusion')
      ) {
        setError(
          'El profesional seleccionado ya tiene otra cita en ese horario. Elige otra hora o profesional.'
        );
      } else {
        setError(msg);
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={appointment ? 'Reprogramar / Editar Cita' : 'Nueva Cita'}
      maxWidthClass="max-w-xl"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {error && (
          <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm text-rose-700 dark:border-rose-900/50 dark:bg-rose-950/50 dark:text-rose-300">
            {error}
          </div>
        )}

        {/* Cliente + creación rápida */}
        <div className="space-y-2 rounded-xl border border-slate-200 p-3.5 dark:border-slate-800">
          <div className="flex items-center justify-between gap-2">
            <span className="text-sm font-medium text-slate-700 dark:text-slate-300">
              Cliente
            </span>
            <button
              type="button"
              onClick={() => setShowQuickClient((v) => !v)}
              className="inline-flex items-center gap-1 text-xs font-medium text-brand-600 hover:text-brand-500 dark:text-brand-400"
            >
              <UserPlus className="h-3.5 w-3.5" />
              {showQuickClient ? 'Seleccionar existente' : 'Nuevo cliente rápido'}
            </button>
          </div>

          {showQuickClient ? (
            <div className="space-y-2.5 pt-1">
              <div className="grid gap-2.5 sm:grid-cols-2">
                <Input
                  placeholder="Nombre completo"
                  value={quickName}
                  onChange={(e) => setQuickName(e.target.value)}
                />
                <Input
                  placeholder="WhatsApp (ej. 18095551234)"
                  value={quickWhatsapp}
                  onChange={(e) => setQuickWhatsapp(e.target.value)}
                />
              </div>
              <Button
                type="button"
                size="sm"
                variant="outline"
                loading={creatingClient}
                onClick={() => void handleQuickCreateClient()}
              >
                <Plus className="h-3.5 w-3.5" />
                Guardar y seleccionar cliente
              </Button>
            </div>
          ) : (
            <div className="space-y-2">
              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                <input
                  type="text"
                  placeholder="Filtrar cliente por nombre o WhatsApp..."
                  value={clientSearch}
                  onChange={(e) => setClientSearch(e.target.value)}
                  className="h-9 w-full rounded-lg border border-slate-200 bg-slate-50 pl-9 pr-3 text-xs text-slate-800 focus:border-brand-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                />
              </div>
              <Select value={clientId} onChange={(e) => setClientId(e.target.value)}>
                <option value="">Selecciona un cliente...</option>
                {filteredClients.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.full_name} {c.whatsapp_phone ? `(${c.whatsapp_phone})` : ''}
                  </option>
                ))}
              </Select>
            </div>
          )}
        </div>

        {/* Profesional y Estado */}
        <div className="grid gap-3 sm:grid-cols-2">
          <Select
            label="Profesional"
            value={staffId}
            onChange={(e) => setStaffId(e.target.value)}
          >
            {staffList.map((s) => (
              <option key={s.id} value={s.id}>
                {s.full_name}
              </option>
            ))}
          </Select>

          <Select
            label="Estado"
            value={status}
            onChange={(e) => setStatus(e.target.value as AppointmentStatus)}
          >
            {ALL_STATUSES.map((st) => (
              <option key={st} value={st}>
                {APPOINTMENT_STATUS_META[st].label}
              </option>
            ))}
          </Select>
        </div>

        {/* Fecha y Hora */}
        <div className="grid gap-3 sm:grid-cols-2">
          <Input
            label="Fecha"
            type="date"
            required
            value={dateKey}
            onChange={(e) => setDateKey(e.target.value)}
          />
          <Input
            label="Hora de inicio"
            type="time"
            required
            value={startTime}
            onChange={(e) => setStartTime(e.target.value)}
            hint={`Termina aprox. ${formatTime12h(endDatePreview)} (${totalDuration} min)`}
          />
        </div>

        {/* Selección de Servicios */}
        <div className="space-y-2">
          <label className="block text-sm font-medium text-slate-700 dark:text-slate-300">
            Servicios ({selectedServices.length} seleccionados)
          </label>
          {services.length === 0 ? (
            <p className="text-xs text-amber-600">
              No hay servicios activos. Crea servicios primero en Configuración → Servicios.
            </p>
          ) : (
            <div className="grid max-h-44 gap-2 overflow-y-auto rounded-xl border border-slate-200 p-2.5 dark:border-slate-800 sm:grid-cols-2">
              {services.map((s) => {
                const checked = selectedServiceIds.includes(s.id);
                return (
                  <label
                    key={s.id}
                    className={`flex cursor-pointer items-center justify-between gap-2 rounded-lg border px-2.5 py-2 text-xs transition-colors ${
                      checked
                        ? 'border-brand-500 bg-brand-50/70 dark:bg-brand-950/50'
                        : 'border-slate-200 hover:bg-slate-50 dark:border-slate-800 dark:hover:bg-slate-800/50'
                    }`}
                  >
                    <div className="flex min-w-0 items-center gap-2">
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleService(s.id)}
                        className="h-3.5 w-3.5 rounded border-slate-300 text-brand-600"
                      />
                      <div className="min-w-0">
                        <p className="truncate font-medium text-slate-900 dark:text-white">
                          {s.name}
                        </p>
                        <p className="text-[11px] text-slate-500">{s.duration_minutes} min</p>
                      </div>
                    </div>
                    <CurrencyDisplay
                      amount={Number(s.price)}
                      className="shrink-0 font-semibold text-slate-800 dark:text-slate-200"
                    />
                  </label>
                );
              })}
            </div>
          )}
        </div>

        {/* Descuento y Notas */}
        <div className="grid gap-3 sm:grid-cols-2">
          <Input
            label={`Descuento (${activeTenant.currency_symbol})`}
            type="number"
            min="0"
            step="0.01"
            value={discount}
            onChange={(e) => setDiscount(e.target.value)}
          />
          <div className="flex flex-col justify-end rounded-xl bg-slate-50 px-3.5 py-2 dark:bg-slate-800/60">
            <span className="text-[11px] text-slate-500 dark:text-slate-400">Total estimado</span>
            <CurrencyDisplay
              amount={totalAmount}
              className="text-lg font-bold text-slate-900 dark:text-white"
            />
          </div>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <Input
            label="Notas para la cita"
            placeholder="Ej. Prefiere fade bajo"
            value={clientNotes}
            onChange={(e) => setClientNotes(e.target.value)}
          />
          <Input
            label="Notas internas"
            placeholder="Solo visible para el equipo"
            value={internalNotes}
            onChange={(e) => setInternalNotes(e.target.value)}
          />
        </div>

        <div className="flex justify-end gap-2 border-t border-slate-100 pt-4 dark:border-slate-800">
          <Button type="button" variant="outline" onClick={onClose}>
            Cancelar
          </Button>
          <Button type="submit" loading={saving}>
            {appointment ? 'Guardar cambios' : 'Agendar cita'}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
