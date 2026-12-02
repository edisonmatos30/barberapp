import { useEffect, useState, type FormEvent } from 'react';
import { supabase } from '@/services/supabase/client';
import {
  PRODUCT_TYPE_LABELS,
  type Product,
  type ProductType,
} from '@/services/supabase/types';
import { useAuth } from '@/features/auth/context/AuthContext';
import { Modal } from '@/components/ui/Modal';
import { Input } from '@/components/ui/Input';
import { Select } from '@/components/ui/Select';
import { Button } from '@/components/ui/Button';

interface Props {
  open: boolean;
  product: Product | null;
  onClose: () => void;
  onSaved: () => void;
}

export function ProductFormModal({ open, product, onClose, onSaved }: Props) {
  const { activeTenant, user } = useAuth();

  const [sku, setSku] = useState('');
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [productType, setProductType] = useState<ProductType>('retail');
  const [costPrice, setCostPrice] = useState('0');
  const [salePrice, setSalePrice] = useState('0');
  const [initialStock, setInitialStock] = useState('0');
  const [minStockAlert, setMinStockAlert] = useState('5');
  const [unit, setUnit] = useState('unidad');
  const [isActive, setIsActive] = useState(true);

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setError(null);
    if (product) {
      setSku(product.sku || '');
      setName(product.name);
      setDescription(product.description || '');
      setProductType(product.product_type);
      setCostPrice(String(product.cost_price));
      setSalePrice(String(product.sale_price));
      setInitialStock(String(product.stock_quantity));
      setMinStockAlert(String(product.min_stock_alert));
      setUnit(product.unit || 'unidad');
      setIsActive(product.is_active);
    } else {
      setSku('');
      setName('');
      setDescription('');
      setProductType('retail');
      setCostPrice('0');
      setSalePrice('0');
      setInitialStock('0');
      setMinStockAlert('5');
      setUnit('unidad');
      setIsActive(true);
    }
  }, [open, product]);

  if (!activeTenant) return null;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!name.trim()) {
      setError('El nombre del producto es obligatorio.');
      return;
    }

    setSaving(true);
    try {
      const parsedCost = Math.max(0, Number(costPrice) || 0);
      const parsedSale = Math.max(0, Number(salePrice) || 0);
      const parsedMinAlert = Math.max(0, Math.floor(Number(minStockAlert) || 0));

      if (product) {
        const { error: updErr } = await supabase
          .from('products')
          .update({
            sku: sku.trim() || null,
            name: name.trim(),
            description: description.trim() || null,
            product_type: productType,
            cost_price: parsedCost,
            sale_price: parsedSale,
            min_stock_alert: parsedMinAlert,
            unit: unit.trim() || 'unidad',
            is_active: isActive,
          })
          .eq('id', product.id)
          .eq('tenant_id', activeTenant.id);
        if (updErr) throw updErr;
      } else {
        const parsedInitStock = Math.max(0, Math.floor(Number(initialStock) || 0));
        const { data: created, error: insErr } = await supabase
          .from('products')
          .insert({
            tenant_id: activeTenant.id,
            sku: sku.trim() || null,
            name: name.trim(),
            description: description.trim() || null,
            product_type: productType,
            cost_price: parsedCost,
            sale_price: parsedSale,
            stock_quantity: 0,
            min_stock_alert: parsedMinAlert,
            unit: unit.trim() || 'unidad',
            is_active: isActive,
          })
          .select('id')
          .single();
        if (insErr) throw insErr;

        if (parsedInitStock > 0) {
          const { error: movErr } = await supabase.from('inventory_movements').insert({
            tenant_id: activeTenant.id,
            product_id: (created as { id: string }).id,
            movement_type: 'purchase',
            quantity_change: parsedInitStock,
            unit_cost: parsedCost,
            notes: 'Inventario inicial',
            created_by: user?.id || null,
          });
          if (movErr) throw movErr;
        }
      }

      onSaved();
      onClose();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'No se pudo guardar el producto.';
      if (msg.includes('idx_products_tenant_sku_unique') || msg.includes('23505')) {
        setError('Ya existe otro producto con ese código SKU.');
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
      title={product ? `Editar: ${product.name}` : 'Nuevo Producto / Insumo'}
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {error && (
          <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm text-rose-700 dark:border-rose-900/50 dark:bg-rose-950/50 dark:text-rose-300">
            {error}
          </div>
        )}

        <div className="grid gap-3 sm:grid-cols-2">
          <Input
            label="Nombre del producto"
            required
            placeholder="Ej. Cera Mate Barbería 100g"
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
          <Select
            label="Tipo de producto"
            value={productType}
            onChange={(e) => setProductType(e.target.value as ProductType)}
          >
            {(Object.keys(PRODUCT_TYPE_LABELS) as ProductType[]).map((key) => (
              <option key={key} value={key}>
                {PRODUCT_TYPE_LABELS[key]}
              </option>
            ))}
          </Select>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <Input
            label="Código / SKU (opcional)"
            placeholder="CER-001"
            value={sku}
            onChange={(e) => setSku(e.target.value)}
          />
          <Input
            label="Unidad de medida"
            placeholder="unidad, frasco, ml, caja"
            value={unit}
            onChange={(e) => setUnit(e.target.value)}
          />
        </div>

        <Input
          label="Descripción (opcional)"
          value={description}
          onChange={(e) => setDescription(e.target.value)}
        />

        <div className="grid gap-3 sm:grid-cols-2">
          <Input
            label={`Costo unitario (${activeTenant.currency_symbol})`}
            type="number"
            min="0"
            step="0.01"
            value={costPrice}
            onChange={(e) => setCostPrice(e.target.value)}
          />
          <Input
            label={`Precio de venta (${activeTenant.currency_symbol})`}
            type="number"
            min="0"
            step="0.01"
            value={salePrice}
            onChange={(e) => setSalePrice(e.target.value)}
          />
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          {!product && (
            <Input
              label="Stock inicial"
              type="number"
              min="0"
              step="1"
              value={initialStock}
              onChange={(e) => setInitialStock(e.target.value)}
            />
          )}
          <Input
            label="Alerta de stock mínimo"
            type="number"
            min="0"
            step="1"
            value={minStockAlert}
            onChange={(e) => setMinStockAlert(e.target.value)}
          />
        </div>

        <label className="flex cursor-pointer items-center justify-between rounded-xl border border-slate-200 p-3 dark:border-slate-800">
          <span className="text-sm font-medium text-slate-700 dark:text-slate-300">
            Producto activo
          </span>
          <input
            type="checkbox"
            checked={isActive}
            onChange={(e) => setIsActive(e.target.checked)}
            className="h-4 w-4 rounded border-slate-300 text-brand-600"
          />
        </label>

        <div className="flex justify-end gap-2 border-t border-slate-100 pt-4 dark:border-slate-800">
          <Button type="button" variant="outline" onClick={onClose}>
            Cancelar
          </Button>
          <Button type="submit" loading={saving}>
            {product ? 'Guardar cambios' : 'Crear producto'}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
