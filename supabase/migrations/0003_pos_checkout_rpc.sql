-- ============================================================================
-- RPC Atómica de Cobro POS: Ventas, Items, Inventario, Comisiones y Pagos
-- ============================================================================

CREATE OR REPLACE FUNCTION public.process_pos_checkout(
  p_tenant_id UUID,
  p_appointment_id UUID DEFAULT NULL,
  p_client_id UUID DEFAULT NULL,
  p_cash_session_id UUID DEFAULT NULL,
  p_discount_amount NUMERIC(12,2) DEFAULT 0,
  p_tax_amount NUMERIC(12,2) DEFAULT 0,
  p_notes TEXT DEFAULT NULL,
  p_items JSONB DEFAULT '[]'::jsonb,
  p_payments JSONB DEFAULT '[]'::jsonb
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_currency_code TEXT;
  v_subtotal NUMERIC(12,2) := 0;
  v_discount NUMERIC(12,2) := GREATEST(COALESCE(p_discount_amount, 0), 0);
  v_tax NUMERIC(12,2) := GREATEST(COALESCE(p_tax_amount, 0), 0);
  v_total NUMERIC(12,2) := 0;
  v_payments_sum NUMERIC(12,2) := 0;
  v_sale_id UUID;
  v_sale_item_id UUID;
  v_item JSONB;
  v_payment JSONB;
  v_item_type public.sale_item_type;
  v_qty INT;
  v_unit_price NUMERIC(12,2);
  v_comm_amount NUMERIC(12,2);
  v_staff_id UUID;
  v_product_id UUID;
  v_service_id UUID;
  v_pay_amount NUMERIC(12,2);
  v_pay_method public.payment_method;
  v_final_sale public.sales%ROWTYPE;
BEGIN
  IF NOT (
    public.is_super_admin()
    OR (public.get_my_tenant_id() = p_tenant_id AND public.is_admin_or_cashier())
  ) THEN
    RAISE EXCEPTION 'No autorizado para registrar cobros en este negocio';
  END IF;

  IF p_items IS NULL OR jsonb_typeof(p_items) <> 'array' OR jsonb_array_length(p_items) = 0 THEN
    RAISE EXCEPTION 'Debe agregar al menos un servicio o producto al cobro';
  END IF;

  IF p_appointment_id IS NOT NULL AND EXISTS (
    SELECT 1 FROM public.sales
    WHERE appointment_id = p_appointment_id AND status <> 'voided'
  ) THEN
    RAISE EXCEPTION 'Esta cita ya tiene un cobro registrado';
  END IF;

  SELECT currency_code INTO v_currency_code
  FROM public.tenants
  WHERE id = p_tenant_id;

  IF v_currency_code IS NULL THEN
    RAISE EXCEPTION 'Negocio no encontrado';
  END IF;

  -- Calcular subtotal
  FOR v_item IN SELECT * FROM jsonb_array_elements(p_items) LOOP
    v_qty := GREATEST(COALESCE((v_item->>'quantity')::INT, 1), 1);
    v_unit_price := GREATEST(COALESCE((v_item->>'unit_price')::NUMERIC(12,2), 0), 0);
    v_subtotal := v_subtotal + (v_qty * v_unit_price);
  END LOOP;

  v_total := GREATEST(v_subtotal - v_discount + v_tax, 0);

  -- Calcular suma de pagos recibidos en este checkout
  IF p_payments IS NOT NULL AND jsonb_typeof(p_payments) = 'array' THEN
    FOR v_payment IN SELECT * FROM jsonb_array_elements(p_payments) LOOP
      v_pay_amount := COALESCE((v_payment->>'amount')::NUMERIC(12,2), 0);
      IF v_pay_amount > 0 THEN
        v_payments_sum := v_payments_sum + v_pay_amount;
      END IF;
    END LOOP;
  END IF;

  -- Si queda saldo pendiente (fiado/parcial), exigir cliente asignado
  IF v_payments_sum < v_total AND p_client_id IS NULL THEN
    RAISE EXCEPTION 'Para dejar saldo pendiente (fiado) debes seleccionar un cliente';
  END IF;

  -- Insertar cabecera de venta
  INSERT INTO public.sales (
    tenant_id,
    appointment_id,
    client_id,
    cash_register_session_id,
    currency_code,
    subtotal,
    discount_amount,
    tax_amount,
    total_amount,
    paid_amount,
    status,
    notes,
    created_by
  )
  VALUES (
    p_tenant_id,
    p_appointment_id,
    p_client_id,
    p_cash_session_id,
    v_currency_code,
    v_subtotal,
    v_discount,
    v_tax,
    v_total,
    0,
    CASE WHEN v_total = 0 THEN 'paid'::public.sale_status ELSE 'pending'::public.sale_status END,
    NULLIF(trim(COALESCE(p_notes, '')), ''),
    auth.uid()
  )
  RETURNING id INTO v_sale_id;

  -- Insertar detalle, descontar inventario y generar comisiones automáticas
  FOR v_item IN SELECT * FROM jsonb_array_elements(p_items) LOOP
    v_item_type := (v_item->>'item_type')::public.sale_item_type;
    v_qty := GREATEST(COALESCE((v_item->>'quantity')::INT, 1), 1);
    v_unit_price := GREATEST(COALESCE((v_item->>'unit_price')::NUMERIC(12,2), 0), 0);
    v_comm_amount := GREATEST(COALESCE((v_item->>'commission_amount')::NUMERIC(12,2), 0), 0);
    v_staff_id := NULLIF(v_item->>'staff_id', '')::UUID;
    v_product_id := NULLIF(v_item->>'product_id', '')::UUID;
    v_service_id := NULLIF(v_item->>'service_id', '')::UUID;

    INSERT INTO public.sale_items (
      tenant_id,
      sale_id,
      item_type,
      service_id,
      product_id,
      staff_id,
      description,
      quantity,
      unit_price,
      commission_amount
    )
    VALUES (
      p_tenant_id,
      v_sale_id,
      v_item_type,
      CASE WHEN v_item_type = 'service' THEN v_service_id ELSE NULL END,
      CASE WHEN v_item_type = 'product' THEN v_product_id ELSE NULL END,
      v_staff_id,
      COALESCE(NULLIF(trim(COALESCE(v_item->>'description', '')), ''), 'Concepto'),
      v_qty,
      v_unit_price,
      v_comm_amount
    )
    RETURNING id INTO v_sale_item_id;

    -- Descuento automático de inventario al vender producto
    IF v_item_type = 'product' AND v_product_id IS NOT NULL THEN
      INSERT INTO public.inventory_movements (
        tenant_id,
        product_id,
        movement_type,
        quantity_change,
        unit_price,
        sale_id,
        notes,
        created_by
      )
      VALUES (
        p_tenant_id,
        v_product_id,
        'sale',
        -v_qty,
        v_unit_price,
        v_sale_id,
        'Venta en caja POS',
        auth.uid()
      );
    END IF;

    -- Comisión automática para el profesional por servicio realizado
    IF v_item_type = 'service' AND v_staff_id IS NOT NULL AND v_comm_amount > 0 THEN
      INSERT INTO public.commissions (
        tenant_id,
        staff_id,
        appointment_id,
        sale_id,
        sale_item_id,
        base_amount,
        commission_amount,
        status,
        earned_at
      )
      VALUES (
        p_tenant_id,
        v_staff_id,
        p_appointment_id,
        v_sale_id,
        v_sale_item_id,
        v_qty * v_unit_price,
        v_comm_amount,
        'pending',
        now()
      );
    END IF;
  END LOOP;

  -- Registrar pagos (el trigger sync_sale_payment_totals actualiza paid_amount y status)
  IF p_payments IS NOT NULL AND jsonb_typeof(p_payments) = 'array' THEN
    FOR v_payment IN SELECT * FROM jsonb_array_elements(p_payments) LOOP
      v_pay_amount := COALESCE((v_payment->>'amount')::NUMERIC(12,2), 0);
      IF v_pay_amount > 0 THEN
        v_pay_method := COALESCE(NULLIF(v_payment->>'payment_method', ''), 'cash')::public.payment_method;
        INSERT INTO public.payments (
          tenant_id,
          sale_id,
          client_id,
          cash_register_session_id,
          currency_code,
          amount,
          payment_method,
          is_debt_payment,
          reference_number,
          notes,
          received_by
        )
        VALUES (
          p_tenant_id,
          v_sale_id,
          p_client_id,
          p_cash_session_id,
          v_currency_code,
          v_pay_amount,
          v_pay_method,
          false,
          NULLIF(trim(COALESCE(v_payment->>'reference_number', '')), ''),
          NULLIF(trim(COALESCE(v_payment->>'notes', '')), ''),
          auth.uid()
        );
      END IF;
    END LOOP;
  END IF;

  -- Marcar la cita como completada al procesarse el cobro
  IF p_appointment_id IS NOT NULL THEN
    UPDATE public.appointments
    SET status = 'completed'
    WHERE id = p_appointment_id AND tenant_id = p_tenant_id;
  END IF;

  SELECT * INTO v_final_sale FROM public.sales WHERE id = v_sale_id;

  RETURN jsonb_build_object(
    'sale_id', v_final_sale.id,
    'total_amount', v_final_sale.total_amount,
    'paid_amount', v_final_sale.paid_amount,
    'balance_due', v_final_sale.balance_due,
    'status', v_final_sale.status
  );
END;
$$;

GRANT EXECUTE ON FUNCTION public.process_pos_checkout(
  UUID, UUID, UUID, UUID, NUMERIC, NUMERIC, TEXT, JSONB, JSONB
) TO authenticated;
