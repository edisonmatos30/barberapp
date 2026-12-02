import { useState, type FormEvent } from 'react';
import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/services/supabase/client';
import {
  INVENTORY_MOVEMENT_LABELS,
  type InventoryMovement,
  type InventoryMovementType,
  type Product,
} from '@/services/supabase/types';
import { useAuth } from '@/features/auth/context/AuthContext';
import { Modal } from '@/components/ui/Modal';
import { Select } from '@/components/ui/Select';
import { Input } from '@/components/ui/Input';
import { Button } from '@/components/ui/Button';
import { Spinner } from '@/components/ui/Spinner';

interface Props {
  product: Product | null;
  onClose: () => void;
  onSaved: () => void;
}

export function StockMovementModal({ product, onClose, onSaved }: Props) {
  const { activeTenant, user } = useAuth();

  const [movementType, setMovementType] = useState<Exclude<InventoryMovementType, 'sale'>>('purchase');
  const [direction, setDirection] = useState<'in' | 'out'>('in');
  const [quantity, setQuantity] = useState('1');
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const { data: movements = [], isLoading } = useQuery({
    queryKey: ['inventory', 'movements', activeTenant?.id, product?.id],
    enabled: Boolean(activeTenant?.id && product?.id),
    queryFn: async () => {
      const { data, error: err } = await supabase
        .from('inventory_movements')
        .select('*')
        .eq('tenant_id', activeTenant!.id)
        .eq('product_id', product!.id)
        .order('created_at', { ascending: false })
        .limit(10);
      if (err) throw err;
      return (data as InventoryMovement[]) || [];
    },
  });

  if (!product || !activeTenant) return null;

  const handleTypeChange = (next: Exclude<InventoryMovementType, 'sale'>) => {
    setMovementType(next);
    if (next === 'purchase' || next === 'return') setDirection('in');
    if (next === 'internal_use') setDirection('out');
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    const qty = Math.floor(Number(quantity) || 0);
    if (qty <= 0) {
      setError('La cantidad debe ser mayor a 0.');
      return;
    }

    const signedChange = direction === 'in' ? qty : -qty;

    setSaving(true);
    try {
      const { error: insErr } = await supabase.from('inventory_movements').insert({
        tenant_id: activeTenant.id,
        product_id: product.id,
        movement_type: movementType,
        quantity_change: signedChange,
        unit_cost: product.cost_price,
        notes: notes.trim() || null,
        created_by: user?.id || null,
      });
      if (insErr) throw insErr;

      onSaved();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo registrar el movimiento.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open={Boolean(product)}
      onClose={onClose}
      title={`Stock / Kardex: ${product.name}`}
      description={`Existencia actual: ${product.stock_quantity} ${product.unit}`}
    >
      <div className="space-y-5">
        <form onSubmit={handleSubmit} className="space-y-4">
          {error && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm text-rose-700">
              {error}
            </div>
          )}

          <div className="grid gap-3 sm:grid-cols-2">
            <Select
              label="Tipo de movimiento"
              value={movementType}
              onChange={(e) =>
                handleTypeChange(e.target.value as Exclude<InventoryMovementType, 'sale'>)
              }
            >
              <option value="purchase">Compra / Reposición (+)</option>
              <option value="internal_use">Consumo / Uso interno (-)</option>
              <option value="return">Devolución (+)</option>
              <option value="adjustment">Ajuste manual</option>
            </Select>

            {movementType === 'adjustment' ? (
              <Select
                label="Dirección del ajuste"
                value={direction}
                onChange={(e) => setDirection(e.target.value as 'in' | 'out')}
              >
                <option value="in">Sumar al stock (+)</option>
                <option value="out">Restar del stock (-)</option>
              </Select>
            ) : (
              <Input
                label="Cantidad"
                type="number"
                min="1"
                step="1"
                required
                value={quantity}
                onChange={(e) => setQuantity(e.target.value)}
              />
            )}
          </div>

          {movementType === 'adjustment' && (
            <Input
              label="Cantidad"
              type="number"
              min="1"
              step="1"
              required
              value={quantity}
              onChange={(e) => setQuantity(e.target.value)}
            />
          )}

          <Input
            label="Motivo / Nota (opcional)"
            placeholder="Ej. Compra proveedor #12, uso en cabina..."
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
          />

          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={onClose}>
              Cancelar
            </Button>
            <Button type="submit" loading={saving}>
              Aplicar movimiento
            </Button>
          </div>
        </form>

        <div className="space-y-2 border-t border-slate-100 pt-4 dark:border-slate-800">
          <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
            Últimos movimientos (Kardex)
          </p>
          {isLoading ? (
            <div className="flex justify-center py-4">
              <Spinner size="sm" className="text-brand-600" />
            </div>
          ) : movements.length === 0 ? (
            <p className="text-xs text-slate-500">Sin movimientos registrados.</p>
          ) : (
            <div className="max-h-48 divide-y divide-slate-100 overflow-y-auto rounded-xl border border-slate-200 dark:divide-slate-800 dark:border-slate-800">
              {movements.map((m) => (
                <div key={m.id} className="flex items-center justify-between px-3 py-2 text-xs">
                  <div>
                    <p className="font-medium text-slate-900 dark:text-white">
                      {INVENTORY_MOVEMENT_LABELS[m.movement_type]}
                    </p>
                    <p className="text-[11px] text-slate-500">
                      {new Date(m.created_at).toLocaleString('es-DO')}
                      {m.notes ? ` · ${m.notes}` : ''}
                    </p>
                  </div>
                  <span
                    className={`font-bold ${
                      m.quantity_change > 0
                        ? 'text-emerald-600 dark:text-emerald-400'
                        : 'text-rose-600 dark:text-rose-400'
                    }`}
                  >
                    {m.quantity_change > 0 ? `+${m.quantity_change}` : m.quantity_change}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </Modal>
  );
}
