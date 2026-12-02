import { useMemo, useState, type FormEvent } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Clock,
  Globe,
  Pencil,
  Plus,
  Search,
  Tag,
  Trash2,
} from 'lucide-react';
import { supabase } from '@/services/supabase/client';
import type { Service, ServiceCategory } from '@/services/supabase/types';
import { useAuth } from '@/features/auth/context/AuthContext';
import { Button } from '@/components/ui/Button';
import { Card, CardContent } from '@/components/ui/Card';
import { Input } from '@/components/ui/Input';
import { Badge } from '@/components/ui/Badge';
import { Spinner } from '@/components/ui/Spinner';
import { CurrencyDisplay } from '@/components/shared/CurrencyDisplay';
import { formatCurrency } from '@/utils/currencies';
import { cn } from '@/utils/cn';
import { ServiceFormModal } from './ServiceFormModal';

export function ServicesManager() {
  const { activeTenant } = useAuth();
  const queryClient = useQueryClient();

  const [selectedCategoryId, setSelectedCategoryId] = useState<string>('all');
  const [search, setSearch] = useState('');
  const [newCategoryName, setNewCategoryName] = useState('');
  const [addingCategory, setAddingCategory] = useState(false);

  const [modalOpen, setModalOpen] = useState(false);
  const [editingService, setEditingService] = useState<Service | null>(null);
  const [error, setError] = useState<string | null>(null);

  const tenantId = activeTenant?.id;

  const { data: categories = [], isLoading: loadingCategories } = useQuery({
    queryKey: ['settings', 'categories', tenantId],
    enabled: Boolean(tenantId),
    queryFn: async () => {
      const { data, error: err } = await supabase
        .from('service_categories')
        .select('*')
        .eq('tenant_id', tenantId!)
        .order('sort_order', { ascending: true })
        .order('name', { ascending: true });
      if (err) throw err;
      return (data as ServiceCategory[]) || [];
    },
  });

  const { data: services = [], isLoading: loadingServices } = useQuery({
    queryKey: ['settings', 'services', tenantId],
    enabled: Boolean(tenantId),
    queryFn: async () => {
      const { data, error: err } = await supabase
        .from('services')
        .select('*, category:service_categories(*)')
        .eq('tenant_id', tenantId!)
        .order('name', { ascending: true });
      if (err) throw err;
      return (data as unknown as Service[]) || [];
    },
  });

  const filteredServices = useMemo(() => {
    const q = search.trim().toLowerCase();
    return services.filter((s) => {
      const matchesCat =
        selectedCategoryId === 'all' ||
        (selectedCategoryId === 'uncategorized'
          ? !s.category_id
          : s.category_id === selectedCategoryId);
      const matchesSearch =
        !q ||
        s.name.toLowerCase().includes(q) ||
        (s.description || '').toLowerCase().includes(q);
      return matchesCat && matchesSearch;
    });
  }, [services, selectedCategoryId, search]);

  if (!activeTenant) return null;

  const invalidateAll = () => {
    void queryClient.invalidateQueries({ queryKey: ['settings', 'categories', activeTenant.id] });
    void queryClient.invalidateQueries({ queryKey: ['settings', 'services', activeTenant.id] });
  };

  const handleAddCategory = async (e: FormEvent) => {
    e.preventDefault();
    if (!newCategoryName.trim()) return;
    setError(null);
    setAddingCategory(true);
    try {
      const { error: insErr } = await supabase.from('service_categories').insert({
        tenant_id: activeTenant.id,
        name: newCategoryName.trim(),
        sort_order: categories.length + 1,
      });
      if (insErr) throw insErr;
      setNewCategoryName('');
      invalidateAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo crear la categoría.');
    } finally {
      setAddingCategory(false);
    }
  };

  const handleDeleteCategory = async (cat: ServiceCategory) => {
    setError(null);
    const { error: delErr } = await supabase
      .from('service_categories')
      .delete()
      .eq('id', cat.id)
      .eq('tenant_id', activeTenant.id);
    if (delErr) {
      setError(delErr.message);
      return;
    }
    if (selectedCategoryId === cat.id) setSelectedCategoryId('all');
    invalidateAll();
  };

  const handleToggleActive = async (service: Service) => {
    setError(null);
    const { error: updErr } = await supabase
      .from('services')
      .update({ is_active: !service.is_active })
      .eq('id', service.id)
      .eq('tenant_id', activeTenant.id);
    if (updErr) {
      setError(updErr.message);
      return;
    }
    invalidateAll();
  };

  const handleDeleteService = async (service: Service) => {
    setError(null);
    const { error: delErr } = await supabase
      .from('services')
      .delete()
      .eq('id', service.id)
      .eq('tenant_id', activeTenant.id);
    if (delErr) {
      setError(delErr.message);
      return;
    }
    invalidateAll();
  };

  return (
    <div className="space-y-6">
      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700 dark:border-rose-900/50 dark:bg-rose-950/50 dark:text-rose-300">
          {error}
        </div>
      )}

      {/* Categorías */}
      <Card>
        <CardContent className="space-y-3 p-4 sm:p-5">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-2">
              <Tag className="h-4 w-4 text-brand-600" />
              <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                Categorías de Servicios
              </h2>
            </div>
            <form onSubmit={handleAddCategory} className="flex gap-2">
              <Input
                placeholder="Ej. Barbería, Uñas, Facial..."
                value={newCategoryName}
                onChange={(e) => setNewCategoryName(e.target.value)}
                className="h-9 sm:w-56"
              />
              <Button type="submit" size="sm" variant="outline" loading={addingCategory}>
                <Plus className="h-4 w-4" />
                Agregar
              </Button>
            </form>
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => setSelectedCategoryId('all')}
              className={cn(
                'rounded-full px-3 py-1 text-xs font-medium transition-colors',
                selectedCategoryId === 'all'
                  ? 'bg-brand-600 text-white'
                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300'
              )}
            >
              Todas ({services.length})
            </button>
            {categories.map((cat) => (
              <div
                key={cat.id}
                className={cn(
                  'inline-flex items-center gap-1 rounded-full px-3 py-1 text-xs font-medium transition-colors',
                  selectedCategoryId === cat.id
                    ? 'bg-brand-600 text-white'
                    : 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300'
                )}
              >
                <button type="button" onClick={() => setSelectedCategoryId(cat.id)}>
                  {cat.name}
                </button>
                <button
                  type="button"
                  onClick={() => void handleDeleteCategory(cat)}
                  title="Eliminar categoría"
                  className="ml-1 opacity-60 hover:opacity-100"
                >
                  ×
                </button>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>

      {/* Barra de búsqueda y creación */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3.5 top-3 h-4 w-4 text-slate-400" />
          <Input
            placeholder="Buscar servicio..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="pl-10"
          />
        </div>
        <Button
          onClick={() => {
            setEditingService(null);
            setModalOpen(true);
          }}
        >
          <Plus className="h-4 w-4" />
          Nuevo servicio
        </Button>
      </div>

      {/* Lista de servicios */}
      {loadingCategories || loadingServices ? (
        <div className="flex justify-center py-12">
          <Spinner size="lg" className="text-brand-600" />
        </div>
      ) : filteredServices.length === 0 ? (
        <Card>
          <CardContent className="p-8 text-center text-sm text-slate-500 dark:text-slate-400">
            No hay servicios registrados en esta vista. Crea el primero con &quot;Nuevo servicio&quot;.
          </CardContent>
        </Card>
      ) : (
        <div className="grid gap-3">
          {filteredServices.map((service) => (
            <Card key={service.id} className={cn(!service.is_active && 'opacity-65')}>
              <CardContent className="flex flex-col gap-4 p-4 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex items-start gap-3">
                  <span
                    className="mt-1.5 h-3 w-3 shrink-0 rounded-full"
                    style={{ backgroundColor: service.color_hex || '#4F46E5' }}
                  />
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="font-semibold text-slate-900 dark:text-white">
                        {service.name}
                      </h3>
                      {service.category && (
                        <Badge variant="neutral">{service.category.name}</Badge>
                      )}
                      {!service.is_active && <Badge variant="warning">Inactivo</Badge>}
                      {service.online_booking_enabled && (
                        <span
                          title="Disponible en portal público"
                          className="inline-flex items-center gap-1 text-[11px] text-emerald-600 dark:text-emerald-400"
                        >
                          <Globe className="h-3 w-3" />
                          Online
                        </span>
                      )}
                    </div>
                    {service.description && (
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        {service.description}
                      </p>
                    )}
                    <div className="flex flex-wrap items-center gap-3 text-xs text-slate-500 dark:text-slate-400">
                      <span className="inline-flex items-center gap-1">
                        <Clock className="h-3.5 w-3.5" />
                        {service.duration_minutes} min
                        {service.buffer_minutes > 0 ? ` (+${service.buffer_minutes} buffer)` : ''}
                      </span>
                      <span>
                        Comisión:{' '}
                        <strong>
                          {service.commission_type === 'percentage'
                            ? `${service.commission_value}%`
                            : formatCurrency(service.commission_value, activeTenant)}
                        </strong>
                      </span>
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 sm:justify-end">
                  <CurrencyDisplay
                    amount={service.price}
                    className="text-lg font-bold text-slate-900 dark:text-white"
                  />
                  <div className="flex items-center gap-1.5">
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => void handleToggleActive(service)}
                    >
                      {service.is_active ? 'Desactivar' : 'Activar'}
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      aria-label="Editar servicio"
                      onClick={() => {
                        setEditingService(service);
                        setModalOpen(true);
                      }}
                    >
                      <Pencil className="h-4 w-4" />
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      aria-label="Eliminar servicio"
                      onClick={() => void handleDeleteService(service)}
                      className="text-rose-600 hover:bg-rose-50 hover:text-rose-700 dark:hover:bg-rose-950/40"
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </div>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      <ServiceFormModal
        open={modalOpen}
        service={editingService}
        categories={categories}
        onClose={() => setModalOpen(false)}
        onSaved={invalidateAll}
      />
    </div>
  );
}
