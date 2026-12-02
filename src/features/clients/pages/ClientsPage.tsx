import { useMemo, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { MessageCircle, Plus, Search, Sparkles, Users } from 'lucide-react';
import { supabase } from '@/services/supabase/client';
import type { Client, ClientCrmSummary } from '@/services/supabase/types';
import { renderWhatsAppTemplate, sendWhatsAppAndLog } from '@/services/whatsapp';
import { useAuth } from '@/features/auth/context/AuthContext';
import { Card, CardContent } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Badge } from '@/components/ui/Badge';
import { Spinner } from '@/components/ui/Spinner';
import { CurrencyDisplay } from '@/components/shared/CurrencyDisplay';
import { formatCurrency } from '@/utils/currencies';
import { cn } from '@/utils/cn';
import { ClientFormModal } from '../components/ClientFormModal';
import { ClientDetailDrawer } from '../components/ClientDetailDrawer';

export function ClientsPage() {
  const { activeTenant, user } = useAuth();
  const queryClient = useQueryClient();

  const [search, setSearch] = useState('');
  const [filterMode, setFilterMode] = useState<'all' | 'debt'>('all');
  const [formOpen, setFormOpen] = useState(false);
  const [editingClient, setEditingClient] = useState<Client | null>(null);
  const [selectedClient, setSelectedClient] = useState<ClientCrmSummary | null>(null);

  const tenantId = activeTenant?.id;

  const { data: clients = [], isLoading } = useQuery({
    queryKey: ['clients', 'crm', tenantId],
    enabled: Boolean(tenantId),
    queryFn: async () => {
      const { data, error } = await supabase
        .from('client_crm_summary')
        .select('*')
        .eq('tenant_id', tenantId!)
        .eq('is_active', true)
        .order('full_name', { ascending: true });
      if (error) throw error;
      return (data as ClientCrmSummary[]) || [];
    },
  });

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return clients.filter((c) => {
      const matchesDebt = filterMode === 'all' || Number(c.pending_balance) > 0;
      const matchesSearch =
        !q ||
        c.full_name.toLowerCase().includes(q) ||
        (c.whatsapp_phone || '').toLowerCase().includes(q) ||
        (c.phone || '').toLowerCase().includes(q) ||
        (c.preferences_notes || '').toLowerCase().includes(q) ||
        (c.tags || []).some((t) => t.toLowerCase().includes(q));
      return matchesDebt && matchesSearch;
    });
  }, [clients, search, filterMode]);

  if (!activeTenant) return null;

  const totalDebt = clients.reduce((sum, c) => sum + Number(c.pending_balance || 0), 0);
  const clientsWithDebt = clients.filter((c) => Number(c.pending_balance || 0) > 0).length;

  const handleDebtReminder = async (
    e: React.MouseEvent,
    client: ClientCrmSummary
  ) => {
    e.stopPropagation();
    const phone = client.whatsapp_phone || client.phone || '';
    if (!phone) return;
    const template =
      activeTenant.whatsapp_templates?.debt_reminder ||
      'Hola {cliente}, te recordamos que tienes un saldo pendiente de {monto} en {negocio}.';
    const messageBody = renderWhatsAppTemplate(template, {
      cliente: client.full_name,
      monto: formatCurrency(Number(client.pending_balance), activeTenant),
      negocio: activeTenant.name,
    });
    await sendWhatsAppAndLog({
      phone,
      messageBody,
      templateKey: 'debt_reminder',
      tenantId: activeTenant.id,
      clientId: client.id,
      sentBy: user?.id ?? null,
    });
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white">
            Clientes (CRM)
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Directorio, historial de visitas, notas de preferencias y cuentas por cobrar.
          </p>
        </div>
        <Button
          onClick={() => {
            setEditingClient(null);
            setFormOpen(true);
          }}
        >
          <Plus className="h-4 w-4" />
          Nuevo cliente
        </Button>
      </div>

      {/* KPIs CRM */}
      <div className="grid gap-3 sm:grid-cols-3">
        <Card>
          <CardContent className="p-4">
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Total Clientes
            </p>
            <p className="mt-1 text-2xl font-bold text-slate-900 dark:text-white">
              {clients.length}
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Clientes con Saldo Pendiente
            </p>
            <p className="mt-1 text-2xl font-bold text-amber-600 dark:text-amber-400">
              {clientsWithDebt}
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Total por Cobrar
            </p>
            <CurrencyDisplay
              amount={totalDebt}
              className="mt-1 block text-2xl font-bold text-rose-600 dark:text-rose-400"
            />
          </CardContent>
        </Card>
      </div>

      {/* Buscador y filtros */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3.5 top-3 h-4 w-4 text-slate-400" />
          <Input
            placeholder="Buscar por nombre, WhatsApp, notas o etiquetas..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="pl-10"
          />
        </div>
        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => setFilterMode('all')}
            className={cn(
              'rounded-xl px-3.5 py-2 text-xs font-medium transition-colors',
              filterMode === 'all'
                ? 'bg-brand-600 text-white'
                : 'border border-slate-200 bg-white text-slate-700 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300'
            )}
          >
            Todos ({clients.length})
          </button>
          <button
            type="button"
            onClick={() => setFilterMode('debt')}
            className={cn(
              'rounded-xl px-3.5 py-2 text-xs font-medium transition-colors',
              filterMode === 'debt'
                ? 'bg-rose-600 text-white'
                : 'border border-slate-200 bg-white text-slate-700 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300'
            )}
          >
            Con saldo ({clientsWithDebt})
          </button>
        </div>
      </div>

      {/* Listado */}
      {isLoading ? (
        <div className="flex justify-center py-12">
          <Spinner size="lg" className="text-brand-600" />
        </div>
      ) : filtered.length === 0 ? (
        <Card>
          <CardContent className="flex flex-col items-center gap-2 p-8 text-center">
            <Users className="h-8 w-8 text-slate-300 dark:text-slate-700" />
            <p className="text-sm text-slate-500 dark:text-slate-400">
              No se encontraron clientes con ese criterio.
            </p>
          </CardContent>
        </Card>
      ) : (
        <div className="grid gap-3">
          {filtered.map((client) => {
            const hasDebt = Number(client.pending_balance) > 0;
            const phone = client.whatsapp_phone || client.phone;
            return (
              <Card
                key={client.id}
                onClick={() => setSelectedClient(client)}
                className="cursor-pointer transition-colors hover:border-brand-300 dark:hover:border-brand-700"
              >
                <CardContent className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="font-semibold text-slate-900 dark:text-white">
                        {client.full_name}
                      </h2>
                      {hasDebt && (
                        <Badge variant="danger">
                          Debe <CurrencyDisplay amount={Number(client.pending_balance)} className="ml-1" />
                        </Badge>
                      )}
                      {(client.tags || []).map((tag) => (
                        <Badge key={tag} variant="neutral">
                          {tag}
                        </Badge>
                      ))}
                    </div>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      {phone || 'Sin teléfono'} · {client.total_appointments} citas · Gastado:{' '}
                      <CurrencyDisplay amount={Number(client.total_spent)} className="font-medium" />
                    </p>
                    {client.preferences_notes && (
                      <p className="inline-flex items-center gap-1 text-xs text-amber-700 dark:text-amber-300">
                        <Sparkles className="h-3 w-3 shrink-0" />
                        <span className="line-clamp-1">{client.preferences_notes}</span>
                      </p>
                    )}
                  </div>

                  <div className="flex items-center gap-2">
                    {hasDebt && phone && (
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={(e) => void handleDebtReminder(e, client)}
                      >
                        <MessageCircle className="h-3.5 w-3.5 text-emerald-600" />
                        Recordar saldo
                      </Button>
                    )}
                    <Button size="sm" variant="ghost">
                      Ver ficha
                    </Button>
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}

      <ClientFormModal
        open={formOpen}
        client={editingClient}
        onClose={() => setFormOpen(false)}
        onSaved={() => {
          void queryClient.invalidateQueries({ queryKey: ['clients', 'crm', activeTenant.id] });
          void queryClient.invalidateQueries({ queryKey: ['calendar', 'resources', activeTenant.id] });
        }}
      />

      <ClientDetailDrawer
        client={selectedClient}
        onClose={() => setSelectedClient(null)}
        onEdit={(c) => {
          setSelectedClient(null);
          setEditingClient(c);
          setFormOpen(true);
        }}
      />
    </div>
  );
}
