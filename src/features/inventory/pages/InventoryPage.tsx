import { useMemo, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { AlertTriangle, ArrowUpDown, Package, Pencil, Plus, Search } from 'lucide-react';
import { supabase } from '@/services/supabase/client';
import { PRODUCT_TYPE_LABELS, type Product } from '@/services/supabase/types';
import { useAuth } from '@/features/auth/context/AuthContext';
import { Card, CardContent } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Badge } from '@/components/ui/Badge';
import { Spinner } from '@/components/ui/Spinner';
import { CurrencyDisplay } from '@/components/shared/CurrencyDisplay';
import { cn } from '@/utils/cn';
import { ProductFormModal } from '../components/ProductFormModal';
import { StockMovementModal } from '../components/StockMovementModal';

export function InventoryPage() {
  const { activeTenant } = useAuth();
  const queryClient = useQueryClient();

  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<'all' | 'retail' | 'internal_supply' | 'low'>('all');
  const [formOpen, setFormOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [kardexProduct, setKardexProduct] = useState<Product | null>(null);

  const tenantId = activeTenant?.id;

  const { data: products = [], isLoading } = useQuery({
    queryKey: ['inventory', 'products', tenantId],
    enabled: Boolean(tenantId),
    queryFn: async () => {
      const { data, error } = await supabase
        .from('products')
        .select('*')
        .eq('tenant_id', tenantId!)
        .order('name', { ascending: true });
      if (error) throw error;
      return (data as Product[]) || [];
    },
  });

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return products.filter((p) => {
      const isLow = p.is_active && p.stock_quantity <= p.min_stock_alert;
      const matchesFilter =
        filter === 'all' ||
        (filter === 'low' ? isLow : p.product_type === filter);
      const matchesSearch =
        !q ||
        p.name.toLowerCase().includes(q) ||
        (p.sku || '').toLowerCase().includes(q);
      return matchesFilter && matchesSearch;
    });
  }, [products, search, filter]);

  if (!activeTenant) return null;

  const lowStockCount = products.filter(
    (p) => p.is_active && p.stock_quantity <= p.min_stock_alert
  ).length;
  const totalCostValue = products.reduce(
    (sum, p) => sum + Math.max(0, p.stock_quantity) * Number(p.cost_price),
    0
  );
  const totalRetailValue = products
    .filter((p) => p.product_type === 'retail')
    .reduce((sum, p) => sum + Math.max(0, p.stock_quantity) * Number(p.sale_price), 0);

  const invalidate = () => {
    void queryClient.invalidateQueries({ queryKey: ['inventory', 'products', activeTenant.id] });
    void queryClient.invalidateQueries({ queryKey: ['pos', 'resources', activeTenant.id] });
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white">Inventario</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Productos de venta al público, insumos internos y alertas automáticas de stock mínimo.
          </p>
        </div>
        <Button
          onClick={() => {
            setEditingProduct(null);
            setFormOpen(true);
          }}
        >
          <Plus className="h-4 w-4" />
          Nuevo producto
        </Button>
      </div>

      {/* KPIs */}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardContent className="p-4">
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Productos Activos
            </p>
            <p className="mt-1 text-2xl font-bold text-slate-900 dark:text-white">
              {products.filter((p) => p.is_active).length}
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Alertas de Stock Bajo
            </p>
            <p
              className={cn(
                'mt-1 text-2xl font-bold',
                lowStockCount > 0 ? 'text-rose-600 dark:text-rose-400' : 'text-emerald-600'
              )}
            >
              {lowStockCount}
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Valor en Costo
            </p>
            <CurrencyDisplay
              amount={totalCostValue}
              className="mt-1 block text-2xl font-bold text-slate-900 dark:text-white"
            />
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Potencial Venta Retail
            </p>
            <CurrencyDisplay
              amount={totalRetailValue}
              className="mt-1 block text-2xl font-bold text-brand-600 dark:text-brand-400"
            />
          </CardContent>
        </Card>
      </div>

      {/* Buscador y filtros */}
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3.5 top-3 h-4 w-4 text-slate-400" />
          <Input
            placeholder="Buscar por nombre o SKU..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="pl-10"
          />
        </div>
        <div className="flex flex-wrap gap-2">
          {[
            { id: 'all', label: 'Todos' },
            { id: 'retail', label: 'Venta al público' },
            { id: 'internal_supply', label: 'Insumos internos' },
            { id: 'low', label: `Stock bajo (${lowStockCount})` },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFilter(tab.id as typeof filter)}
              className={cn(
                'rounded-xl px-3 py-2 text-xs font-medium transition-colors',
                filter === tab.id
                  ? 'bg-brand-600 text-white'
                  : 'border border-slate-200 bg-white text-slate-700 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300'
              )}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Lista */}
      {isLoading ? (
        <div className="flex justify-center py-12">
          <Spinner size="lg" className="text-brand-600" />
        </div>
      ) : filtered.length === 0 ? (
        <Card>
          <CardContent className="flex flex-col items-center gap-2 p-8 text-center">
            <Package className="h-8 w-8 text-slate-300 dark:text-slate-700" />
            <p className="text-sm text-slate-500 dark:text-slate-400">
              No hay productos para mostrar con los filtros actuales.
            </p>
          </CardContent>
        </Card>
      ) : (
        <div className="grid gap-3">
          {filtered.map((product) => {
            const isLow = product.is_active && product.stock_quantity <= product.min_stock_alert;
            return (
              <Card key={product.id} className={cn(!product.is_active && 'opacity-60')}>
                <CardContent className="flex flex-col gap-4 p-4 sm:flex-row sm:items-center sm:justify-between">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="font-semibold text-slate-900 dark:text-white">
                        {product.name}
                      </h2>
                      <Badge
                        variant={product.product_type === 'retail' ? 'brand' : 'neutral'}
                      >
                        {PRODUCT_TYPE_LABELS[product.product_type]}
                      </Badge>
                      {isLow && (
                        <Badge variant="danger">
                          <AlertTriangle className="mr-1 h-3 w-3" />
                          Stock bajo
                        </Badge>
                      )}
                      {!product.is_active && <Badge variant="warning">Inactivo</Badge>}
                    </div>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      {product.sku ? `SKU: ${product.sku} · ` : ''}
                      Costo: <CurrencyDisplay amount={Number(product.cost_price)} /> · Venta:{' '}
                      <CurrencyDisplay amount={Number(product.sale_price)} className="font-semibold" />{' '}
                      · Mínimo: {product.min_stock_alert} {product.unit}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-3 sm:justify-end">
                    <div className="text-right">
                      <p
                        className={cn(
                          'text-lg font-bold',
                          isLow
                            ? 'text-rose-600 dark:text-rose-400'
                            : 'text-slate-900 dark:text-white'
                        )}
                      >
                        {product.stock_quantity} {product.unit}
                      </p>
                    </div>
                    <div className="flex gap-1.5">
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => setKardexProduct(product)}
                      >
                        <ArrowUpDown className="h-3.5 w-3.5" />
                        Stock
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        aria-label="Editar producto"
                        onClick={() => {
                          setEditingProduct(product);
                          setFormOpen(true);
                        }}
                      >
                        <Pencil className="h-4 w-4" />
                      </Button>
                    </div>
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}

      <ProductFormModal
        open={formOpen}
        product={editingProduct}
        onClose={() => setFormOpen(false)}
        onSaved={invalidate}
      />

      <StockMovementModal
        product={kardexProduct}
        onClose={() => setKardexProduct(null)}
        onSaved={invalidate}
      />
    </div>
  );
}
