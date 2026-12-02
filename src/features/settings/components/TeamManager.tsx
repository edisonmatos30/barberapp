import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  CalendarCheck,
  Check,
  Clock,
  Copy,
  MessageCircle,
  Pencil,
  Plus,
  Trash2,
  Users,
} from 'lucide-react';
import { supabase } from '@/services/supabase/client';
import type { Profile, Service, TeamInvitation, UserRole } from '@/services/supabase/types';
import { ROLE_LABELS } from '@/services/supabase/types';
import { buildWhatsAppUrl } from '@/services/whatsapp';
import { useAuth } from '@/features/auth/context/AuthContext';
import { Card, CardContent } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { Spinner } from '@/components/ui/Spinner';
import { formatCurrency } from '@/utils/currencies';
import { cn } from '@/utils/cn';
import { TeamMemberFormModal } from './TeamMemberFormModal';

const ROLE_BADGE_VARIANT: Record<UserRole, 'brand' | 'info' | 'success'> = {
  admin: 'brand',
  cashier: 'info',
  staff: 'success',
};

export function TeamManager() {
  const { activeTenant, activeSubscription } = useAuth();
  const queryClient = useQueryClient();

  const [modalOpen, setModalOpen] = useState(false);
  const [editingMember, setEditingMember] = useState<Profile | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const tenantId = activeTenant?.id;

  const { data: members = [], isLoading } = useQuery({
    queryKey: ['settings', 'team', tenantId],
    enabled: Boolean(tenantId),
    queryFn: async () => {
      const { data, error } = await supabase
        .from('profiles')
        .select('*')
        .eq('tenant_id', tenantId!)
        .order('role', { ascending: true })
        .order('full_name', { ascending: true });
      if (error) throw error;
      return (data as Profile[]) || [];
    },
  });

  const { data: invitations = [] } = useQuery({
    queryKey: ['settings', 'invitations', tenantId],
    enabled: Boolean(tenantId),
    queryFn: async () => {
      const { data, error } = await supabase
        .from('team_invitations')
        .select('*')
        .eq('tenant_id', tenantId!)
        .eq('status', 'pending')
        .order('created_at', { ascending: false });
      if (error) throw error;
      return (data as TeamInvitation[]) || [];
    },
  });

  const { data: services = [] } = useQuery({
    queryKey: ['settings', 'services', tenantId],
    enabled: Boolean(tenantId),
    queryFn: async () => {
      const { data, error } = await supabase
        .from('services')
        .select('*')
        .eq('tenant_id', tenantId!)
        .order('name', { ascending: true });
      if (error) throw error;
      return (data as Service[]) || [];
    },
  });

  if (!activeTenant) return null;

  const maxStaff = activeSubscription?.plan?.max_staff ?? null;
  const activeCount = members.filter((m) => m.is_active).length;

  const invalidate = () => {
    void queryClient.invalidateQueries({ queryKey: ['settings', 'team', activeTenant.id] });
    void queryClient.invalidateQueries({ queryKey: ['settings', 'invitations', activeTenant.id] });
    void queryClient.invalidateQueries({ queryKey: ['settings', 'bookable-staff', activeTenant.id] });
  };

  const handleCopyInvite = async (inv: TeamInvitation) => {
    const url = `${window.location.origin}/invitacion/${inv.token}`;
    try {
      await navigator.clipboard.writeText(url);
      setCopiedId(inv.id);
      setTimeout(() => setCopiedId(null), 2000);
    } catch {
      // Ignore clipboard failure
    }
  };

  const handleCancelInvite = async (id: string) => {
    await supabase
      .from('team_invitations')
      .update({ status: 'cancelled' })
      .eq('id', id)
      .eq('tenant_id', activeTenant.id);
    invalidate();
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap items-center gap-2">
          <Users className="h-5 w-5 text-brand-600" />
          <h2 className="text-lg font-semibold text-slate-900 dark:text-white">
            Equipo y Roles (RBAC)
          </h2>
          {maxStaff !== null && (
            <Badge variant={activeCount >= maxStaff ? 'warning' : 'neutral'}>
              {activeCount} / {maxStaff} usuarios activos
            </Badge>
          )}
        </div>
        <Button
          onClick={() => {
            setEditingMember(null);
            setModalOpen(true);
          }}
        >
          <Plus className="h-4 w-4" />
          Invitar usuario
        </Button>
      </div>

      {isLoading ? (
        <div className="flex justify-center py-12">
          <Spinner size="lg" className="text-brand-600" />
        </div>
      ) : members.length === 0 ? (
        <Card>
          <CardContent className="p-8 text-center text-sm text-slate-500">
            No hay miembros registrados en este negocio.
          </CardContent>
        </Card>
      ) : (
        <div className="grid gap-3">
          {members.map((member) => (
            <Card key={member.id} className={cn(!member.is_active && 'opacity-60')}>
              <CardContent className="flex flex-col gap-4 p-4 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex items-center gap-3.5">
                  <div
                    className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-sm font-bold text-white"
                    style={{ backgroundColor: member.calendar_color || '#4F46E5' }}
                  >
                    {member.full_name.slice(0, 2).toUpperCase()}
                  </div>
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="font-semibold text-slate-900 dark:text-white">
                        {member.full_name}
                      </p>
                      <Badge variant={ROLE_BADGE_VARIANT[member.role]}>
                        {ROLE_LABELS[member.role]}
                      </Badge>
                      {!member.is_active && <Badge variant="danger">Inactivo</Badge>}
                      {member.is_bookable && (
                        <span className="inline-flex items-center gap-1 text-[11px] text-emerald-600 dark:text-emerald-400">
                          <CalendarCheck className="h-3.5 w-3.5" />
                          Agendable
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      {member.email}
                      {member.specialty ? ` · ${member.specialty}` : ''}
                      {' · '}Comisión base:{' '}
                      <strong>
                        {member.default_commission_type === 'percentage'
                          ? `${member.default_commission_value}%`
                          : formatCurrency(member.default_commission_value, activeTenant)}
                      </strong>
                    </p>
                  </div>
                </div>

                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    setEditingMember(member);
                    setModalOpen(true);
                  }}
                >
                  <Pencil className="h-3.5 w-3.5" />
                  Editar / Servicios
                </Button>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      {/* Invitaciones pendientes */}
      {invitations.length > 0 && (
        <div className="space-y-3">
          <div className="flex items-center gap-2 text-sm font-semibold text-slate-700 dark:text-slate-300">
            <Clock className="h-4 w-4 text-amber-500" />
            Invitaciones pendientes ({invitations.length})
          </div>
          <div className="grid gap-3">
            {invitations.map((inv) => {
              const inviteUrl = `${window.location.origin}/invitacion/${inv.token}`;
              return (
                <Card key={inv.id}>
                  <CardContent className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-semibold text-slate-900 dark:text-white">
                          {inv.full_name}
                        </span>
                        <Badge variant={ROLE_BADGE_VARIANT[inv.role]}>
                          {ROLE_LABELS[inv.role]}
                        </Badge>
                        <Badge variant="warning">Pendiente</Badge>
                      </div>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        {inv.email} · Expira el{' '}
                        {new Date(inv.expires_at).toLocaleDateString('es-DO')}
                      </p>
                    </div>

                    <div className="flex flex-wrap gap-2">
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => void handleCopyInvite(inv)}
                      >
                        {copiedId === inv.id ? (
                          <Check className="h-3.5 w-3.5 text-emerald-500" />
                        ) : (
                          <Copy className="h-3.5 w-3.5" />
                        )}
                        {copiedId === inv.id ? 'Copiado' : 'Copiar link'}
                      </Button>
                      <a
                        href={buildWhatsAppUrl(
                          inv.phone || '',
                          `Hola ${inv.full_name}, únete a ${activeTenant.name} como ${ROLE_LABELS[inv.role]} entrando a este enlace: ${inviteUrl}`
                        )}
                        target="_blank"
                        rel="noreferrer"
                      >
                        <Button size="sm" variant="outline">
                          <MessageCircle className="h-3.5 w-3.5 text-emerald-600" />
                          WhatsApp
                        </Button>
                      </a>
                      <Button
                        size="sm"
                        variant="ghost"
                        aria-label="Cancelar invitación"
                        onClick={() => void handleCancelInvite(inv.id)}
                        className="text-rose-600 hover:bg-rose-50"
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </div>
                  </CardContent>
                </Card>
              );
            })}
          </div>
        </div>
      )}

      <TeamMemberFormModal
        open={modalOpen}
        member={editingMember}
        services={services}
        onClose={() => setModalOpen(false)}
        onSaved={invalidate}
      />
    </div>
  );
}
