import { useEffect, useState, type FormEvent } from 'react';
import { Check, CheckCircle2, Copy, MessageCircle } from 'lucide-react';
import { supabase } from '@/services/supabase/client';
import type {
  CommissionType,
  Profile,
  Service,
  TeamInvitation,
  UserRole,
} from '@/services/supabase/types';
import { ROLE_LABELS } from '@/services/supabase/types';
import { buildWhatsAppUrl } from '@/services/whatsapp';
import { useAuth } from '@/features/auth/context/AuthContext';
import { Modal } from '@/components/ui/Modal';
import { Input } from '@/components/ui/Input';
import { Select } from '@/components/ui/Select';
import { Button } from '@/components/ui/Button';

interface Props {
  open: boolean;
  member: Profile | null;
  services: Service[];
  onClose: () => void;
  onSaved: () => void;
}

const CALENDAR_COLORS = [
  '#4F46E5',
  '#0EA5E9',
  '#10B981',
  '#F59E0B',
  '#EC4899',
  '#8B5CF6',
  '#EF4444',
];

export function TeamMemberFormModal({ open, member, services, onClose, onSaved }: Props) {
  const { activeTenant, profile: currentUserProfile, user } = useAuth();

  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [role, setRole] = useState<UserRole>('staff');
  const [phone, setPhone] = useState('');
  const [specialty, setSpecialty] = useState('');
  const [calendarColor, setCalendarColor] = useState('#4F46E5');
  const [isBookable, setIsBookable] = useState(true);
  const [commissionType, setCommissionType] = useState<CommissionType>('percentage');
  const [commissionValue, setCommissionValue] = useState('50');
  const [isActive, setIsActive] = useState(true);

  const [selectedServiceIds, setSelectedServiceIds] = useState<string[]>([]);
  const [createdInvite, setCreatedInvite] = useState<TeamInvitation | null>(null);
  const [copiedLink, setCopiedLink] = useState(false);

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open || !activeTenant) return;
    setError(null);
    setCreatedInvite(null);
    setCopiedLink(false);

    if (member) {
      setFullName(member.full_name);
      setEmail(member.email);
      setRole(member.role);
      setPhone(member.phone || '');
      setSpecialty(member.specialty || '');
      setCalendarColor(member.calendar_color || '#4F46E5');
      setIsBookable(member.is_bookable);
      setCommissionType(member.default_commission_type);
      setCommissionValue(String(member.default_commission_value));
      setIsActive(member.is_active);

      void supabase
        .from('staff_services')
        .select('service_id')
        .eq('tenant_id', activeTenant.id)
        .eq('staff_id', member.id)
        .then(({ data }) => {
          setSelectedServiceIds((data || []).map((r: { service_id: string }) => r.service_id));
        });
    } else {
      setFullName('');
      setEmail('');
      setRole('staff');
      setPhone('');
      setSpecialty('');
      setCalendarColor('#4F46E5');
      setIsBookable(true);
      setCommissionType('percentage');
      setCommissionValue('50');
      setIsActive(true);
      setSelectedServiceIds([]);
    }
  }, [open, member, activeTenant]);

  if (!activeTenant) return null;

  const toggleServiceId = (serviceId: string) => {
    setSelectedServiceIds((prev) =>
      prev.includes(serviceId) ? prev.filter((id) => id !== serviceId) : [...prev, serviceId]
    );
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!fullName.trim()) {
      setError('El nombre completo es obligatorio.');
      return;
    }

    setSaving(true);
    try {
      if (member) {
        const { error: updErr } = await supabase
          .from('profiles')
          .update({
            full_name: fullName.trim(),
            role,
            phone: phone.trim() || null,
            specialty: specialty.trim() || null,
            calendar_color: calendarColor,
            is_bookable: isBookable,
            default_commission_type: commissionType,
            default_commission_value: Number(commissionValue) || 0,
            is_active: isActive,
          })
          .eq('id', member.id)
          .eq('tenant_id', activeTenant.id);

        if (updErr) throw updErr;

        const { error: delErr } = await supabase
          .from('staff_services')
          .delete()
          .eq('tenant_id', activeTenant.id)
          .eq('staff_id', member.id);
        if (delErr) throw delErr;

        if (isBookable && selectedServiceIds.length > 0) {
          const rows = selectedServiceIds.map((serviceId) => ({
            tenant_id: activeTenant.id,
            staff_id: member.id,
            service_id: serviceId,
          }));
          const { error: insErr } = await supabase.from('staff_services').insert(rows);
          if (insErr) throw insErr;
        }

        onSaved();
        onClose();
      } else {
        if (!email.trim()) {
          setError('Ingresa el correo electrónico de la persona a invitar.');
          setSaving(false);
          return;
        }

        const { data, error: invErr } = await supabase
          .from('team_invitations')
          .insert({
            tenant_id: activeTenant.id,
            email: email.trim().toLowerCase(),
            full_name: fullName.trim(),
            role,
            phone: phone.trim() || null,
            specialty: specialty.trim() || null,
            calendar_color: calendarColor,
            is_bookable: isBookable,
            default_commission_type: commissionType,
            default_commission_value: Number(commissionValue) || 0,
            service_ids: isBookable ? selectedServiceIds : [],
            invited_by: user?.id || null,
          })
          .select('*')
          .single();

        if (invErr) throw invErr;

        setCreatedInvite(data as TeamInvitation);
        onSaved();
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo procesar la solicitud.');
    } finally {
      setSaving(false);
    }
  };

  const isEditingSelf = Boolean(member && currentUserProfile?.id === member.id);
  const inviteUrl = createdInvite
    ? `${window.location.origin}/invitacion/${createdInvite.token}`
    : '';

  const handleCopyInvite = async () => {
    if (!inviteUrl) return;
    try {
      await navigator.clipboard.writeText(inviteUrl);
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 2000);
    } catch {
      // Ignore clipboard failure
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={
        createdInvite
          ? '¡Enlace de invitación listo!'
          : member
            ? `Editar: ${member.full_name}`
            : 'Invitar Miembro al Equipo'
      }
      description={
        createdInvite
          ? `Envía este enlace a ${createdInvite.full_name} para que cree su contraseña y entre a ${activeTenant.name}.`
          : member
            ? member.email
            : 'Genera un enlace único para que tu colaborador cree su acceso sin necesidad de Edge Functions.'
      }
    >
      {createdInvite ? (
        <div className="space-y-5">
          <div className="flex items-center gap-3 rounded-2xl border border-emerald-200 bg-emerald-50/70 p-4 dark:border-emerald-900/50 dark:bg-emerald-950/30">
            <CheckCircle2 className="h-6 w-6 shrink-0 text-emerald-600 dark:text-emerald-400" />
            <div className="text-sm text-emerald-900 dark:text-emerald-100">
              <p className="font-semibold">Invitación creada para {createdInvite.full_name}</p>
              <p className="text-xs opacity-80">
                Rol asignado: {ROLE_LABELS[createdInvite.role]} · Válida por 7 días
              </p>
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 font-mono text-xs break-all text-slate-700 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-300">
            {inviteUrl}
          </div>

          <div className="flex flex-col gap-2 sm:flex-row">
            <Button type="button" variant="outline" className="flex-1" onClick={handleCopyInvite}>
              {copiedLink ? <Check className="h-4 w-4 text-emerald-500" /> : <Copy className="h-4 w-4" />}
              {copiedLink ? 'Enlace copiado' : 'Copiar enlace'}
            </Button>
            <a
              href={buildWhatsAppUrl(
                createdInvite.phone || '',
                `Hola ${createdInvite.full_name}, te invito a unirte al equipo de ${activeTenant.name} como ${ROLE_LABELS[createdInvite.role]}. Crea tu acceso aquí: ${inviteUrl}`
              )}
              target="_blank"
              rel="noreferrer"
              className="flex-1"
            >
              <Button type="button" className="w-full">
                <MessageCircle className="h-4 w-4" />
                Enviar por WhatsApp
              </Button>
            </a>
          </div>

          <div className="flex justify-end border-t border-slate-100 pt-3 dark:border-slate-800">
            <Button type="button" variant="ghost" onClick={onClose}>
              Listo
            </Button>
          </div>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-4">
          {error && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm text-rose-700 dark:border-rose-900/50 dark:bg-rose-950/50 dark:text-rose-300">
              {error}
            </div>
          )}

          <div className="grid gap-3 sm:grid-cols-2">
            <Input
              label="Nombre completo"
              required
              placeholder="Ej. Marcos Díaz"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
            />

            <Select
              label="Rol en el sistema"
              value={role}
              disabled={isEditingSelf}
              onChange={(e) => {
                const nextRole = e.target.value as UserRole;
                setRole(nextRole);
                if (!member) {
                  setIsBookable(nextRole === 'staff');
                }
              }}
            >
              {(Object.keys(ROLE_LABELS) as UserRole[]).map((r) => (
                <option key={r} value={r}>
                  {ROLE_LABELS[r]}
                </option>
              ))}
            </Select>
          </div>

          {!member && (
            <Input
              label="Correo electrónico del colaborador"
              type="email"
              required
              placeholder="marcos@barberia.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          )}

          <div className="grid gap-3 sm:grid-cols-2">
            <Input
              label="WhatsApp / Teléfono"
              placeholder="18095550000"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
            />
            <Input
              label="Especialidad (ej. Barbero Senior)"
              placeholder="Cortes, Barba, Colorimetría..."
              value={specialty}
              onChange={(e) => setSpecialty(e.target.value)}
            />
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <Select
              label="Comisión base por defecto"
              value={commissionType}
              onChange={(e) => setCommissionType(e.target.value as CommissionType)}
            >
              <option value="percentage">Porcentaje (%)</option>
              <option value="fixed">Monto fijo ({activeTenant.currency_symbol})</option>
            </Select>
            <Input
              label={
                commissionType === 'percentage'
                  ? 'Valor (%)'
                  : `Monto (${activeTenant.currency_symbol})`
              }
              type="number"
              min="0"
              step="0.01"
              value={commissionValue}
              onChange={(e) => setCommissionValue(e.target.value)}
            />
          </div>

          <div>
            <label className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-300">
              Color en la agenda
            </label>
            <div className="flex flex-wrap gap-2">
              {CALENDAR_COLORS.map((hex) => (
                <button
                  key={hex}
                  type="button"
                  onClick={() => setCalendarColor(hex)}
                  style={{ backgroundColor: hex }}
                  aria-label={`Color ${hex}`}
                  className={`h-7 w-7 rounded-full transition-transform ${
                    calendarColor === hex
                      ? 'scale-110 ring-2 ring-slate-900 ring-offset-2 dark:ring-white'
                      : ''
                  }`}
                />
              ))}
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <label className="flex cursor-pointer items-center justify-between rounded-xl border border-slate-200 p-3 dark:border-slate-800">
              <div>
                <p className="text-sm font-medium text-slate-800 dark:text-slate-200">
                  Atiende citas
                </p>
                <p className="text-[11px] text-slate-500">Aparece en agenda y reservas online</p>
              </div>
              <input
                type="checkbox"
                checked={isBookable}
                onChange={(e) => setIsBookable(e.target.checked)}
                className="h-4 w-4 rounded border-slate-300 text-brand-600"
              />
            </label>

            {member && (
              <label className="flex cursor-pointer items-center justify-between rounded-xl border border-slate-200 p-3 dark:border-slate-800">
                <div>
                  <p className="text-sm font-medium text-slate-800 dark:text-slate-200">
                    Usuario activo
                  </p>
                  <p className="text-[11px] text-slate-500">Desactivar bloquea su acceso</p>
                </div>
                <input
                  type="checkbox"
                  disabled={isEditingSelf}
                  checked={isActive}
                  onChange={(e) => setIsActive(e.target.checked)}
                  className="h-4 w-4 rounded border-slate-300 text-brand-600"
                />
              </label>
            )}
          </div>

          {isBookable && services.length > 0 && (
            <div className="space-y-2 rounded-xl border border-slate-200 p-3.5 dark:border-slate-800">
              <div>
                <p className="text-sm font-medium text-slate-900 dark:text-white">
                  Servicios que realiza (opcional)
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Si no marcas ninguno, podrá realizar todos los servicios activos del negocio.
                </p>
              </div>
              <div className="grid max-h-40 gap-2 overflow-y-auto pt-1 sm:grid-cols-2">
                {services
                  .filter((s) => s.is_active)
                  .map((s) => (
                    <label
                      key={s.id}
                      className="flex cursor-pointer items-center gap-2 rounded-lg px-2 py-1 text-xs hover:bg-slate-50 dark:hover:bg-slate-800/60"
                    >
                      <input
                        type="checkbox"
                        checked={selectedServiceIds.includes(s.id)}
                        onChange={() => toggleServiceId(s.id)}
                        className="h-3.5 w-3.5 rounded border-slate-300 text-brand-600"
                      />
                      <span className="truncate text-slate-700 dark:text-slate-300">{s.name}</span>
                    </label>
                  ))}
              </div>
            </div>
          )}

          <div className="flex justify-end gap-2 border-t border-slate-100 pt-4 dark:border-slate-800">
            <Button type="button" variant="outline" onClick={onClose}>
              Cancelar
            </Button>
            <Button type="submit" loading={saving}>
              {member ? 'Guardar cambios' : 'Generar enlace de invitación'}
            </Button>
          </div>
        </form>
      )}
    </Modal>
  );
}
