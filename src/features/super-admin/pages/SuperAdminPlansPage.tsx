import { useState, type FormEvent } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus } from 'lucide-react';
import { supabase } from '@/services/supabase/client';
import type { SubscriptionPlan } from '@/services/supabase/types';
import { Card, CardContent } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Modal } from '@/components/ui/Modal';
import { Input } from '@/components/ui/Input';
import { Spinner } from '@/components/ui/Spinner';

export function SuperAdminPlansPage() {
  const queryClient = useQueryClient();
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<SubscriptionPlan | null>(null);

  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [priceMonthly, setPriceMonthly] = useState('29');
  const [priceYearly, setPriceYearly] = useState('290');
  const [maxStaff, setMaxStaff] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const { data: plans = [], isLoading } = useQuery({
    queryKey: ['super-admin', 'plans'],
    queryFn: async () => {
      const { data, error: err } = await supabase
        .from('subscription_plans')
        .select('*')
        .order('price_monthly', { ascending: true });
      if (err) throw err;
      return (data as SubscriptionPlan[]) || [];
    },
  });

  const openCreate = () => {
    setEditing(null);
    setCode('');
    setName('');
    setDescription('');
    setPriceMonthly('29');
    setPriceYearly('290');
    setMaxStaff('');
    setError(null);
    setModalOpen(true);
  };

  const openEdit = (plan: SubscriptionPlan) => {
    setEditing(plan);
    setCode(plan.code);
    setName(plan.name);
    setDescription(plan.description || '');
    setPriceMonthly(String(plan.price_monthly));
    setPriceYearly(String(plan.price_yearly));
    setMaxStaff(plan.max_staff !== null ? String(plan.max_staff) : '');
    setError(null);
    setModalOpen(true);
  };

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      const payload = {
        code: code.trim().toLowerCase(),
        name: name.trim(),
        description: description.trim() || null,
        price_monthly: Number(priceMonthly) || 0,
        price_yearly: Number(priceYearly) || 0,
        max_staff: maxStaff.trim() ? Number(maxStaff) : null,
      };

      if (editing) {
        const { error: updErr } = await supabase
          .from('subscription_plans')
          .update(payload)
          .eq('id', editing.id);
        if (updErr) throw updErr;
      } else {
        const { error: insErr } = await supabase.from('subscription_plans').insert(payload);
        if (insErr) throw insErr;
      }

      await queryClient.invalidateQueries({ queryKey: ['super-admin', 'plans'] });
      setModalOpen(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error al guardar el plan.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white">
            Planes de Suscripción
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Configura tarifas mensuales, anuales y límites de profesionales.
          </p>
        </div>
        <Button onClick={openCreate}>
          <Plus className="h-4 w-4" />
          Nuevo plan
        </Button>
      </div>

      {isLoading ? (
        <div className="flex justify-center py-12">
          <Spinner size="lg" className="text-brand-600" />
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
          {plans.map((p) => (
            <Card key={p.id} className="flex flex-col justify-between">
              <CardContent className="space-y-3 p-5">
                <div className="flex items-center justify-between">
                  <Badge variant={p.is_active ? 'brand' : 'neutral'}>{p.code}</Badge>
                  <span className="text-xs text-slate-400">
                    {p.max_staff ? `Hasta ${p.max_staff} prof.` : 'Staff ilimitado'}
                  </span>
                </div>
                <div>
                  <h2 className="text-base font-bold text-slate-900 dark:text-white">{p.name}</h2>
                  {p.description && (
                    <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                      {p.description}
                    </p>
                  )}
                </div>
                <div className="pt-2">
                  <p className="text-2xl font-bold text-slate-900 dark:text-white">
                    ${p.price_monthly}
                    <span className="text-xs font-normal text-slate-500"> /mes</span>
                  </p>
                  <p className="text-xs text-slate-500">${p.price_yearly} /año</p>
                </div>
                <Button variant="outline" size="sm" className="w-full" onClick={() => openEdit(p)}>
                  Editar plan
                </Button>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? `Editar Plan: ${editing.name}` : 'Crear Plan SaaS'}
      >
        <form onSubmit={handleSave} className="space-y-4">
          {error && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm text-rose-700">
              {error}
            </div>
          )}
          <div className="grid gap-3 sm:grid-cols-2">
            <Input
              label="Código único"
              required
              disabled={Boolean(editing)}
              placeholder="pro"
              value={code}
              onChange={(e) => setCode(e.target.value)}
            />
            <Input
              label="Nombre"
              required
              placeholder="Plan Pro"
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
          </div>
          <Input
            label="Descripción"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
          />
          <div className="grid gap-3 sm:grid-cols-3">
            <Input
              label="Precio mensual ($)"
              type="number"
              min="0"
              step="0.01"
              required
              value={priceMonthly}
              onChange={(e) => setPriceMonthly(e.target.value)}
            />
            <Input
              label="Precio anual ($)"
              type="number"
              min="0"
              step="0.01"
              required
              value={priceYearly}
              onChange={(e) => setPriceYearly(e.target.value)}
            />
            <Input
              label="Máx. profesionales"
              type="number"
              min="1"
              placeholder="Ilimitado"
              value={maxStaff}
              onChange={(e) => setMaxStaff(e.target.value)}
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setModalOpen(false)}>
              Cancelar
            </Button>
            <Button type="submit" loading={saving}>
              Guardar plan
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
