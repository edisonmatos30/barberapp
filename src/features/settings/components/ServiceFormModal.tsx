import { useEffect, useState, type FormEvent } from 'react';
import { supabase } from '@/services/supabase/client';
import type { CommissionType, Service, ServiceCategory } from '@/services/supabase/types';
import { useAuth } from '@/features/auth/context/AuthContext';
import { Modal } from '@/components/ui/Modal';
import { Input } from '@/components/ui/Input';
import { Select } from '@/components/ui/Select';
import { Button } from '@/components/ui/Button';

interface Props {
  open: boolean;
  service: Service | null;
  categories: ServiceCategory[];
  onClose: () => void;
  onSaved: () => void;
}

const SERVICE_COLORS = ['#4F46E5', '#0EA5E9', '#10B981', '#F59E0B', '#EC4899', '#8B5CF6'];

export function ServiceFormModal({ open, service, categories, onClose, onSaved }: Props) {
  const { activeTenant } = useAuth();

  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [price, setPrice] = useState('0');
  const [durationMinutes, setDurationMinutes] = useState('30');
  const [bufferMinutes, setBufferMinutes] = useState('0');
  const [commissionType, setCommissionType] = useState<CommissionType>('percentage');
  const [commissionValue, setCommissionValue] = useState('50');
  const [colorHex, setColorHex] = useState('#4F46E5');
  const [onlineBookingEnabled, setOnlineBookingEnabled] = useState(true);
  const [isActive, setIsActive] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    if (service) {
      setName(service.name);
      setDescription(service.description || '');
      setCategoryId(service.category_id || '');
      setPrice(String(service.price));
      setDurationMinutes(String(service.duration_minutes));
      setBufferMinutes(String(service.buffer_minutes));
      setCommissionType(service.commission_type);
      setCommissionValue(String(service.commission_value));
      setColorHex(service.color_hex || '#4F46E5');
      setOnlineBookingEnabled(service.online_booking_enabled);
      setIsActive(service.is_active);
    } else {
      setName('');
      setDescription('');
      setCategoryId(categories[0]?.id || '');
      setPrice('');
      setDurationMinutes('30');
      setBufferMinutes('0');
      setCommissionType('percentage');
      setCommissionValue('50');
      setColorHex('#4F46E5');
      setOnlineBookingEnabled(true);
      setIsActive(true);
    }
    setError(null);
  }, [open, service, categories]);

  if (!activeTenant) return null;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);

    const parsedPrice = Number(price);
    const parsedDuration = Number(durationMinutes);
    const parsedBuffer = Number(bufferMinutes) || 0;
    const parsedCommission = Number(commissionValue) || 0;

    if (!name.trim()) {
      setError('El nombre del servicio es obligatorio.');
      return;
    }
    if (Number.isNaN(parsedPrice) || parsedPrice < 0) {
      setError('El precio debe ser un número válido mayor o igual a 0.');
      return;
    }
    if (Number.isNaN(parsedDuration) || parsedDuration <= 0) {
      setError('La duración debe ser mayor a 0 minutos.');
      return;
    }
    if (commissionType === 'percentage' && parsedCommission > 100) {
      setError('El porcentaje de comisión no puede superar 100%.');
      return;
    }

    setSaving(true);
    try {
      const payload = {
        tenant_id: activeTenant.id,
        category_id: categoryId || null,
        name: name.trim(),
        description: description.trim() || null,
        price: parsedPrice,
        duration_minutes: parsedDuration,
        buffer_minutes: parsedBuffer,
        commission_type: commissionType,
        commission_value: parsedCommission,
        color_hex: colorHex,
        online_booking_enabled: onlineBookingEnabled,
        is_active: isActive,
      };

      if (service) {
        const { error: updErr } = await supabase
          .from('services')
          .update(payload)
          .eq('id', service.id)
          .eq('tenant_id', activeTenant.id);
        if (updErr) throw updErr;
      } else {
        const { error: insErr } = await supabase.from('services').insert(payload);
        if (insErr) throw insErr;
      }

      onSaved();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo guardar el servicio.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={service ? `Editar: ${service.name}` : 'Nuevo Servicio'}
      description={`Moneda activa: ${activeTenant.currency_symbol} (${activeTenant.currency_code})`}
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {error && (
          <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm text-rose-700 dark:border-rose-900/50 dark:bg-rose-950/50 dark:text-rose-300">
            {error}
          </div>
        )}

        <div className="grid gap-3 sm:grid-cols-2">
          <Input
            label="Nombre del servicio"
            required
            placeholder="Ej. Corte Degradado + Barba"
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
          <Select
            label="Categoría"
            value={categoryId}
            onChange={(e) => setCategoryId(e.target.value)}
          >
            <option value="">Sin categoría</option>
            {categories.map((cat) => (
              <option key={cat.id} value={cat.id}>
                {cat.name}
              </option>
            ))}
          </Select>
        </div>

        <Input
          label="Descripción breve (visible en portal público)"
          placeholder="Incluye lavado y styling..."
          value={description}
          onChange={(e) => setDescription(e.target.value)}
        />

        <div className="grid gap-3 sm:grid-cols-3">
          <Input
            label={`Precio (${activeTenant.currency_symbol})`}
            type="number"
            min="0"
            step="0.01"
            required
            value={price}
            onChange={(e) => setPrice(e.target.value)}
          />
          <Input
            label="Duración (min)"
            type="number"
            min="5"
            step="5"
            required
            value={durationMinutes}
            onChange={(e) => setDurationMinutes(e.target.value)}
          />
          <Input
            label="Limpieza / Buffer (min)"
            type="number"
            min="0"
            step="5"
            value={bufferMinutes}
            onChange={(e) => setBufferMinutes(e.target.value)}
          />
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <Select
            label="Tipo de comisión profesional"
            value={commissionType}
            onChange={(e) => setCommissionType(e.target.value as CommissionType)}
          >
            <option value="percentage">Porcentaje (%)</option>
            <option value="fixed">Monto fijo ({activeTenant.currency_symbol})</option>
          </Select>
          <Input
            label={
              commissionType === 'percentage'
                ? 'Porcentaje de comisión (%)'
                : `Monto fijo (${activeTenant.currency_symbol})`
            }
            type="number"
            min="0"
            step="0.01"
            required
            value={commissionValue}
            onChange={(e) => setCommissionValue(e.target.value)}
          />
        </div>

        <div>
          <label className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-300">
            Color en agenda
          </label>
          <div className="flex flex-wrap gap-2">
            {SERVICE_COLORS.map((hex) => (
              <button
                key={hex}
                type="button"
                onClick={() => setColorHex(hex)}
                style={{ backgroundColor: hex }}
                aria-label={`Color ${hex}`}
                className={`h-7 w-7 rounded-full transition-transform ${
                  colorHex === hex ? 'scale-110 ring-2 ring-slate-900 ring-offset-2 dark:ring-white' : ''
                }`}
              />
            ))}
          </div>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <label className="flex cursor-pointer items-center justify-between rounded-xl border border-slate-200 p-3 dark:border-slate-800">
            <span className="text-sm font-medium text-slate-700 dark:text-slate-300">
              Reservas online
            </span>
            <input
              type="checkbox"
              checked={onlineBookingEnabled}
              onChange={(e) => setOnlineBookingEnabled(e.target.checked)}
              className="h-4 w-4 rounded border-slate-300 text-brand-600"
            />
          </label>
          <label className="flex cursor-pointer items-center justify-between rounded-xl border border-slate-200 p-3 dark:border-slate-800">
            <span className="text-sm font-medium text-slate-700 dark:text-slate-300">
              Servicio activo
            </span>
            <input
              type="checkbox"
              checked={isActive}
              onChange={(e) => setIsActive(e.target.checked)}
              className="h-4 w-4 rounded border-slate-300 text-brand-600"
            />
          </label>
        </div>

        <div className="flex justify-end gap-2 border-t border-slate-100 pt-4 dark:border-slate-800">
          <Button type="button" variant="outline" onClick={onClose}>
            Cancelar
          </Button>
          <Button type="submit" loading={saving}>
            {service ? 'Guardar cambios' : 'Crear servicio'}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
