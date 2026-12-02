-- >>> supabase\migrations\0001_initial_schema.sql
-- ============================================================================
-- AgendaPro SaaS Multi-Tenant — Migración Inicial Completa
-- Incluye: Multi-Tenant estricto (RLS), Multi-Moneda, RBAC, Agenda sin solapamientos,
-- Portal Público por RPC, Inventario, POS, Comisiones, Cuentas por Cobrar,
-- WhatsApp logs y Plataforma Super Admin (Suscripciones + Auditoría de Soporte).
-- ============================================================================

-- 0. EXTENSIONES
CREATE EXTENSION IF NOT EXISTS pgcrypto;
CREATE EXTENSION IF NOT EXISTS btree_gist;

-- ============================================================================
-- 1. TIPOS ENUMERADOS (ENUMS)
-- ============================================================================
CREATE TYPE public.user_role AS ENUM ('admin', 'staff', 'cashier');

CREATE TYPE public.business_type AS ENUM (
  'barbershop',
  'beauty_salon',
  'aesthetics',
  'nail_studio',
  'spa',
  'other'
);

CREATE TYPE public.appointment_status AS ENUM (
  'pending',
  'confirmed',
  'in_progress',
  'completed',
  'cancelled',
  'no_show'
);

CREATE TYPE public.appointment_source AS ENUM (
  'internal',
  'public_portal',
  'whatsapp'
);

CREATE TYPE public.commission_type AS ENUM ('percentage', 'fixed');

CREATE TYPE public.commission_status AS ENUM ('pending', 'approved', 'paid', 'voided');

CREATE TYPE public.payment_method AS ENUM ('cash', 'card', 'transfer', 'other');

CREATE TYPE public.sale_status AS ENUM ('pending', 'partial', 'paid', 'voided');

CREATE TYPE public.sale_item_type AS ENUM ('service', 'product');

CREATE TYPE public.product_type AS ENUM ('retail', 'internal_supply');

CREATE TYPE public.inventory_movement_type AS ENUM (
  'purchase',
  'sale',
  'internal_use',
  'adjustment',
  'return'
);

CREATE TYPE public.expense_category AS ENUM (
  'rent',
  'utilities',
  'supplies',
  'payroll',
  'commissions',
  'marketing',
  'maintenance',
  'other'
);

CREATE TYPE public.cash_session_status AS ENUM ('open', 'closed');

CREATE TYPE public.subscription_status AS ENUM (
  'trialing',
  'active',
  'past_due',
  'suspended',
  'cancelled'
);

CREATE TYPE public.billing_cycle AS ENUM ('monthly', 'yearly', 'custom');

-- ============================================================================
-- 2. TABLAS DE PLATAFORMA (SUPER ADMIN & SUSCRIPCIONES SAAS)
-- ============================================================================

-- 2.1 Administradores de Plataforma (aislados de profiles por seguridad)
CREATE TABLE public.platform_admins (
  user_id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  full_name TEXT NOT NULL,
  email TEXT NOT NULL UNIQUE,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 2.2 Catálogo de Planes SaaS
CREATE TABLE public.subscription_plans (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  code TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  description TEXT,
  price_monthly NUMERIC(12,2) NOT NULL DEFAULT 0 CHECK (price_monthly >= 0),
  price_yearly NUMERIC(12,2) NOT NULL DEFAULT 0 CHECK (price_yearly >= 0),
  currency_code TEXT NOT NULL DEFAULT 'USD',
  max_staff INT CHECK (max_staff IS NULL OR max_staff > 0),
  max_monthly_appointments INT CHECK (max_monthly_appointments IS NULL OR max_monthly_appointments > 0),
  features JSONB NOT NULL DEFAULT '{
    "public_booking": true,
    "inventory": true,
    "accounts_receivable": true,
    "whatsapp_reminders": true,
    "custom_branding": false
  }'::jsonb,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ============================================================================
-- 3. TABLAS PRINCIPALES MULTI-TENANT
-- ============================================================================

-- 3.1 Tenants (Negocios)
CREATE TABLE public.tenants (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  slug TEXT NOT NULL UNIQUE CHECK (slug ~ '^[a-z0-9]+(?:-[a-z0-9]+)*$'),
  business_type public.business_type NOT NULL DEFAULT 'barbershop',
  logo_url TEXT,
  phone TEXT,
  whatsapp_number TEXT,
  email TEXT,
  address TEXT,
  timezone TEXT NOT NULL DEFAULT 'America/Santo_Domingo',
  currency_code TEXT NOT NULL DEFAULT 'USD',
  currency_symbol TEXT NOT NULL DEFAULT '$',
  locale TEXT NOT NULL DEFAULT 'es-DO',
  onboarding_completed BOOLEAN NOT NULL DEFAULT false,
  booking_settings JSONB NOT NULL DEFAULT '{
    "slot_interval_minutes": 15,
    "min_advance_minutes": 60,
    "max_advance_days": 30,
    "allow_any_staff": true,
    "auto_confirm": false
  }'::jsonb,
  whatsapp_templates JSONB NOT NULL DEFAULT '{
    "reminder": "Hola {cliente}, te recordamos tu cita de {servicio} el {fecha} a las {hora} con {profesional} en {negocio}. ¡Te esperamos!",
    "confirmation": "Hola {cliente}, tu cita de {servicio} el {fecha} a las {hora} en {negocio} ha sido confirmada.",
    "debt_reminder": "Hola {cliente}, te recordamos que tienes un saldo pendiente de {monto} en {negocio}."
  }'::jsonb,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 3.2 Suscripción actual de cada Tenant
CREATE TABLE public.tenant_subscriptions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL UNIQUE REFERENCES public.tenants(id) ON DELETE CASCADE,
  plan_id UUID NOT NULL REFERENCES public.subscription_plans(id) ON DELETE RESTRICT,
  status public.subscription_status NOT NULL DEFAULT 'trialing',
  billing_cycle public.billing_cycle NOT NULL DEFAULT 'monthly',
  trial_ends_at TIMESTAMPTZ,
  current_period_start TIMESTAMPTZ NOT NULL DEFAULT now(),
  current_period_end TIMESTAMPTZ NOT NULL,
  custom_price NUMERIC(12,2) CHECK (custom_price IS NULL OR custom_price >= 0),
  admin_notes TEXT,
  updated_by UUID REFERENCES public.platform_admins(user_id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 3.3 Pagos de Suscripción
CREATE TABLE public.subscription_payments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  subscription_id UUID NOT NULL REFERENCES public.tenant_subscriptions(id) ON DELETE CASCADE,
  amount NUMERIC(12,2) NOT NULL CHECK (amount > 0),
  currency_code TEXT NOT NULL DEFAULT 'USD',
  payment_method TEXT NOT NULL DEFAULT 'transfer',
  reference_number TEXT,
  period_start TIMESTAMPTZ NOT NULL,
  period_end TIMESTAMPTZ NOT NULL,
  notes TEXT,
  recorded_by UUID REFERENCES public.platform_admins(user_id) ON DELETE SET NULL,
  paid_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 3.4 Bitácora de Auditoría de Soporte
CREATE TABLE public.support_audit_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  admin_user_id UUID NOT NULL REFERENCES public.platform_admins(user_id) ON DELETE RESTRICT,
  target_tenant_id UUID REFERENCES public.tenants(id) ON DELETE SET NULL,
  action TEXT NOT NULL,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 3.5 Perfiles de Usuario y Roles por Tenant (1:1 con auth.users)
CREATE TABLE public.profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  role public.user_role NOT NULL DEFAULT 'staff',
  full_name TEXT NOT NULL,
  email TEXT NOT NULL,
  phone TEXT,
  avatar_url TEXT,
  specialty TEXT,
  calendar_color TEXT NOT NULL DEFAULT '#4F46E5',
  is_bookable BOOLEAN NOT NULL DEFAULT true,
  default_commission_type public.commission_type NOT NULL DEFAULT 'percentage',
  default_commission_value NUMERIC(12,2) NOT NULL DEFAULT 0 CHECK (default_commission_value >= 0),
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 3.6 Horarios del Negocio (0 = Domingo ... 6 = Sábado)
CREATE TABLE public.business_hours (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  day_of_week SMALLINT NOT NULL CHECK (day_of_week BETWEEN 0 AND 6),
  is_closed BOOLEAN NOT NULL DEFAULT false,
  open_time TIME,
  close_time TIME,
  break_start TIME,
  break_end TIME,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, day_of_week),
  CONSTRAINT chk_business_hours_valid CHECK (
    is_closed = true OR (
      open_time IS NOT NULL AND close_time IS NOT NULL AND open_time < close_time
      AND (
        (break_start IS NULL AND break_end IS NULL) OR
        (break_start IS NOT NULL AND break_end IS NOT NULL
         AND break_start >= open_time AND break_end <= close_time AND break_start < break_end)
      )
    )
  )
);

-- 3.7 Horarios Individuales por Profesional
CREATE TABLE public.staff_schedules (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  staff_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  day_of_week SMALLINT NOT NULL CHECK (day_of_week BETWEEN 0 AND 6),
  is_working BOOLEAN NOT NULL DEFAULT true,
  start_time TIME,
  end_time TIME,
  break_start TIME,
  break_end TIME,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, staff_id, day_of_week),
  CONSTRAINT chk_staff_schedule_valid CHECK (
    is_working = false OR (
      start_time IS NOT NULL AND end_time IS NOT NULL AND start_time < end_time
      AND (
        (break_start IS NULL AND break_end IS NULL) OR
        (break_start IS NOT NULL AND break_end IS NOT NULL
         AND break_start >= start_time AND break_end <= end_time AND break_start < break_end)
      )
    )
  )
);

-- 3.8 Excepciones de Horario / Bloqueos
CREATE TABLE public.schedule_exceptions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  staff_id UUID REFERENCES public.profiles(id) ON DELETE CASCADE,
  start_at TIMESTAMPTZ NOT NULL,
  end_at TIMESTAMPTZ NOT NULL,
  reason TEXT,
  created_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CHECK (end_at > start_at)
);

-- 3.9 Categorías de Servicios
CREATE TABLE public.service_categories (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  sort_order INT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, name)
);

-- 3.10 Servicios
CREATE TABLE public.services (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  category_id UUID REFERENCES public.service_categories(id) ON DELETE SET NULL,
  name TEXT NOT NULL,
  description TEXT,
  price NUMERIC(12,2) NOT NULL CHECK (price >= 0),
  duration_minutes INT NOT NULL CHECK (duration_minutes > 0),
  buffer_minutes INT NOT NULL DEFAULT 0 CHECK (buffer_minutes >= 0),
  commission_type public.commission_type NOT NULL DEFAULT 'percentage',
  commission_value NUMERIC(12,2) NOT NULL DEFAULT 0 CHECK (commission_value >= 0),
  color_hex TEXT,
  online_booking_enabled BOOLEAN NOT NULL DEFAULT true,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 3.11 Relación Profesional <-> Servicios
CREATE TABLE public.staff_services (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  staff_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  service_id UUID NOT NULL REFERENCES public.services(id) ON DELETE CASCADE,
  custom_duration_minutes INT CHECK (custom_duration_minutes IS NULL OR custom_duration_minutes > 0),
  custom_commission_type public.commission_type,
  custom_commission_value NUMERIC(12,2) CHECK (custom_commission_value IS NULL OR custom_commission_value >= 0),
  UNIQUE (tenant_id, staff_id, service_id)
);

-- 3.12 Clientes (CRM)
CREATE TABLE public.clients (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  full_name TEXT NOT NULL,
  phone TEXT,
  whatsapp_phone TEXT,
  email TEXT,
  birth_date DATE,
  preferences_notes TEXT,
  tags TEXT[] NOT NULL DEFAULT '{}',
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 3.13 Citas (Agenda)
CREATE TABLE public.appointments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  client_id UUID NOT NULL REFERENCES public.clients(id) ON DELETE RESTRICT,
  staff_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  start_at TIMESTAMPTZ NOT NULL,
  end_at TIMESTAMPTZ NOT NULL,
  status public.appointment_status NOT NULL DEFAULT 'pending',
  source public.appointment_source NOT NULL DEFAULT 'internal',
  client_notes TEXT,
  internal_notes TEXT,
  subtotal_amount NUMERIC(12,2) NOT NULL DEFAULT 0 CHECK (subtotal_amount >= 0),
  discount_amount NUMERIC(12,2) NOT NULL DEFAULT 0 CHECK (discount_amount >= 0),
  total_amount NUMERIC(12,2) NOT NULL DEFAULT 0 CHECK (total_amount >= 0),
  whatsapp_reminder_sent_at TIMESTAMPTZ,
  cancelled_reason TEXT,
  created_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CHECK (end_at > start_at),
  CONSTRAINT no_overlapping_staff_appointments
    EXCLUDE USING gist (
      tenant_id WITH =,
      staff_id WITH =,
      tstzrange(start_at, end_at, '[)') WITH &&
    )
    WHERE (status NOT IN ('cancelled', 'no_show'))
);

-- 3.14 Servicios incluidos en cada Cita
CREATE TABLE public.appointment_services (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  appointment_id UUID NOT NULL REFERENCES public.appointments(id) ON DELETE CASCADE,
  service_id UUID REFERENCES public.services(id) ON DELETE SET NULL,
  service_name_snapshot TEXT NOT NULL,
  duration_minutes INT NOT NULL CHECK (duration_minutes > 0),
  unit_price NUMERIC(12,2) NOT NULL CHECK (unit_price >= 0),
  commission_type public.commission_type NOT NULL,
  commission_value NUMERIC(12,2) NOT NULL CHECK (commission_value >= 0),
  calculated_commission NUMERIC(12,2) NOT NULL DEFAULT 0 CHECK (calculated_commission >= 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 3.15 Inventario: Productos
CREATE TABLE public.products (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  sku TEXT,
  name TEXT NOT NULL,
  description TEXT,
  product_type public.product_type NOT NULL DEFAULT 'retail',
  cost_price NUMERIC(12,2) NOT NULL DEFAULT 0 CHECK (cost_price >= 0),
  sale_price NUMERIC(12,2) NOT NULL DEFAULT 0 CHECK (sale_price >= 0),
  stock_quantity INT NOT NULL DEFAULT 0,
  min_stock_alert INT NOT NULL DEFAULT 5 CHECK (min_stock_alert >= 0),
  unit TEXT NOT NULL DEFAULT 'unidad',
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 3.16 Sesiones de Caja
CREATE TABLE public.cash_register_sessions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  opened_by UUID NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  closed_by UUID REFERENCES public.profiles(id) ON DELETE RESTRICT,
  opened_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  closed_at TIMESTAMPTZ,
  opening_balance NUMERIC(12,2) NOT NULL DEFAULT 0 CHECK (opening_balance >= 0),
  expected_cash NUMERIC(12,2),
  actual_cash NUMERIC(12,2),
  cash_difference NUMERIC(12,2),
  status public.cash_session_status NOT NULL DEFAULT 'open',
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 3.17 Ventas / Tickets POS (incluye snapshot currency_code)
CREATE TABLE public.sales (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  appointment_id UUID UNIQUE REFERENCES public.appointments(id) ON DELETE SET NULL,
  client_id UUID REFERENCES public.clients(id) ON DELETE SET NULL,
  cash_register_session_id UUID REFERENCES public.cash_register_sessions(id) ON DELETE SET NULL,
  currency_code TEXT NOT NULL DEFAULT 'USD',
  subtotal NUMERIC(12,2) NOT NULL DEFAULT 0 CHECK (subtotal >= 0),
  discount_amount NUMERIC(12,2) NOT NULL DEFAULT 0 CHECK (discount_amount >= 0),
  tax_amount NUMERIC(12,2) NOT NULL DEFAULT 0 CHECK (tax_amount >= 0),
  total_amount NUMERIC(12,2) NOT NULL DEFAULT 0 CHECK (total_amount >= 0),
  paid_amount NUMERIC(12,2) NOT NULL DEFAULT 0 CHECK (paid_amount >= 0),
  balance_due NUMERIC(12,2) GENERATED ALWAYS AS (GREATEST(total_amount - paid_amount, 0)) STORED,
  status public.sale_status NOT NULL DEFAULT 'pending',
  notes TEXT,
  created_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 3.18 Detalle de Ventas
CREATE TABLE public.sale_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  sale_id UUID NOT NULL REFERENCES public.sales(id) ON DELETE CASCADE,
  item_type public.sale_item_type NOT NULL,
  service_id UUID REFERENCES public.services(id) ON DELETE SET NULL,
  product_id UUID REFERENCES public.products(id) ON DELETE SET NULL,
  staff_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  description TEXT NOT NULL,
  quantity INT NOT NULL DEFAULT 1 CHECK (quantity > 0),
  unit_price NUMERIC(12,2) NOT NULL CHECK (unit_price >= 0),
  line_total NUMERIC(12,2) GENERATED ALWAYS AS (quantity * unit_price) STORED,
  commission_amount NUMERIC(12,2) NOT NULL DEFAULT 0 CHECK (commission_amount >= 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT chk_sale_item_ref CHECK (
    (item_type = 'service' AND product_id IS NULL) OR
    (item_type = 'product' AND service_id IS NULL)
  )
);

-- 3.19 Pagos y Abonos (incluye snapshot currency_code)
CREATE TABLE public.payments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  sale_id UUID NOT NULL REFERENCES public.sales(id) ON DELETE CASCADE,
  client_id UUID REFERENCES public.clients(id) ON DELETE SET NULL,
  cash_register_session_id UUID REFERENCES public.cash_register_sessions(id) ON DELETE SET NULL,
  currency_code TEXT NOT NULL DEFAULT 'USD',
  amount NUMERIC(12,2) NOT NULL CHECK (amount > 0),
  payment_method public.payment_method NOT NULL DEFAULT 'cash',
  is_debt_payment BOOLEAN NOT NULL DEFAULT false,
  reference_number TEXT,
  notes TEXT,
  paid_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  received_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 3.20 Movimientos de Inventario
CREATE TABLE public.inventory_movements (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  product_id UUID NOT NULL REFERENCES public.products(id) ON DELETE CASCADE,
  movement_type public.inventory_movement_type NOT NULL,
  quantity_change INT NOT NULL CHECK (quantity_change <> 0),
  unit_cost NUMERIC(12,2),
  unit_price NUMERIC(12,2),
  sale_id UUID REFERENCES public.sales(id) ON DELETE SET NULL,
  notes TEXT,
  created_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 3.21 Gastos Operativos (incluye snapshot currency_code)
CREATE TABLE public.expenses (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  cash_register_session_id UUID REFERENCES public.cash_register_sessions(id) ON DELETE SET NULL,
  currency_code TEXT NOT NULL DEFAULT 'USD',
  category public.expense_category NOT NULL DEFAULT 'other',
  description TEXT NOT NULL,
  amount NUMERIC(12,2) NOT NULL CHECK (amount > 0),
  payment_method public.payment_method NOT NULL DEFAULT 'cash',
  expense_date DATE NOT NULL DEFAULT CURRENT_DATE,
  receipt_url TEXT,
  created_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 3.22 Comisiones de Profesionales
CREATE TABLE public.commissions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  staff_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  appointment_id UUID REFERENCES public.appointments(id) ON DELETE SET NULL,
  sale_id UUID REFERENCES public.sales(id) ON DELETE SET NULL,
  sale_item_id UUID REFERENCES public.sale_items(id) ON DELETE SET NULL,
  base_amount NUMERIC(12,2) NOT NULL CHECK (base_amount >= 0),
  commission_amount NUMERIC(12,2) NOT NULL CHECK (commission_amount >= 0),
  status public.commission_status NOT NULL DEFAULT 'pending',
  earned_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  paid_at TIMESTAMPTZ,
  expense_id UUID REFERENCES public.expenses(id) ON DELETE SET NULL,
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 3.23 Registro de Mensajes WhatsApp
CREATE TABLE public.whatsapp_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  appointment_id UUID REFERENCES public.appointments(id) ON DELETE SET NULL,
  client_id UUID REFERENCES public.clients(id) ON DELETE SET NULL,
  phone_number TEXT NOT NULL,
  template_key TEXT NOT NULL,
  message_body TEXT NOT NULL,
  channel TEXT NOT NULL DEFAULT 'wa_me_link',
  external_message_id TEXT,
  delivery_status TEXT NOT NULL DEFAULT 'triggered',
  sent_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ============================================================================
-- 4. ÍNDICES DE RENDIMIENTO
-- ============================================================================
CREATE INDEX idx_tenant_subs_status ON public.tenant_subscriptions(status, current_period_end);
CREATE INDEX idx_sub_payments_tenant ON public.subscription_payments(tenant_id, paid_at DESC);
CREATE INDEX idx_support_audit_created ON public.support_audit_logs(created_at DESC);
CREATE INDEX idx_support_audit_tenant ON public.support_audit_logs(target_tenant_id, created_at DESC);

CREATE INDEX idx_profiles_tenant ON public.profiles(tenant_id);
CREATE INDEX idx_profiles_tenant_bookable ON public.profiles(tenant_id, is_bookable) WHERE is_active = true;

CREATE INDEX idx_services_tenant_active ON public.services(tenant_id, is_active);
CREATE INDEX idx_staff_services_lookup ON public.staff_services(tenant_id, staff_id, service_id);

CREATE INDEX idx_clients_tenant_name ON public.clients(tenant_id, full_name);
CREATE UNIQUE INDEX idx_clients_tenant_whatsapp_unique
  ON public.clients(tenant_id, whatsapp_phone)
  WHERE whatsapp_phone IS NOT NULL AND whatsapp_phone <> '';

CREATE INDEX idx_appointments_tenant_start ON public.appointments(tenant_id, start_at);
CREATE INDEX idx_appointments_tenant_staff_start ON public.appointments(tenant_id, staff_id, start_at);
CREATE INDEX idx_appointments_tenant_client ON public.appointments(tenant_id, client_id);
CREATE INDEX idx_appointments_tenant_status ON public.appointments(tenant_id, status);

CREATE INDEX idx_schedule_exceptions_lookup ON public.schedule_exceptions(tenant_id, staff_id, start_at, end_at);

CREATE INDEX idx_products_tenant_stock ON public.products(tenant_id, is_active, stock_quantity);
CREATE UNIQUE INDEX idx_products_tenant_sku_unique
  ON public.products(tenant_id, sku)
  WHERE sku IS NOT NULL AND sku <> '';

CREATE INDEX idx_sales_tenant_created ON public.sales(tenant_id, created_at DESC);
CREATE INDEX idx_sales_tenant_receivables ON public.sales(tenant_id, client_id, status) WHERE status IN ('pending', 'partial');
CREATE INDEX idx_payments_tenant_paid_at ON public.payments(tenant_id, paid_at DESC);
CREATE INDEX idx_payments_session ON public.payments(cash_register_session_id);

CREATE INDEX idx_expenses_tenant_date ON public.expenses(tenant_id, expense_date DESC);
CREATE INDEX idx_commissions_tenant_staff_earned ON public.commissions(tenant_id, staff_id, earned_at DESC);

CREATE UNIQUE INDEX idx_one_open_cash_session_per_tenant
  ON public.cash_register_sessions(tenant_id)
  WHERE status = 'open';

-- ============================================================================
-- 5. FUNCIONES HELPER DE SEGURIDAD Y TRIGGERS
-- ============================================================================

CREATE OR REPLACE FUNCTION public.is_super_admin()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.platform_admins
    WHERE user_id = auth.uid() AND is_active = true
  );
$$;

CREATE OR REPLACE FUNCTION public.get_my_tenant_id()
RETURNS UUID
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT tenant_id FROM public.profiles WHERE id = auth.uid() AND is_active = true LIMIT 1;
$$;

CREATE OR REPLACE FUNCTION public.get_my_role()
RETURNS public.user_role
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT role FROM public.profiles WHERE id = auth.uid() AND is_active = true LIMIT 1;
$$;

CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT public.get_my_role() = 'admin';
$$;

CREATE OR REPLACE FUNCTION public.is_admin_or_cashier()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT public.get_my_role() IN ('admin', 'cashier');
$$;

CREATE OR REPLACE FUNCTION public.is_tenant_subscription_active(p_tenant_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.tenants t
    LEFT JOIN public.tenant_subscriptions ts ON ts.tenant_id = t.id
    WHERE t.id = p_tenant_id
      AND t.is_active = true
      AND (ts.id IS NULL OR ts.status IN ('trialing', 'active', 'past_due'))
  );
$$;

CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_subscription_plans_updated_at BEFORE UPDATE ON public.subscription_plans FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE TRIGGER trg_tenant_subscriptions_updated_at BEFORE UPDATE ON public.tenant_subscriptions FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE TRIGGER trg_tenants_updated_at BEFORE UPDATE ON public.tenants FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE TRIGGER trg_profiles_updated_at BEFORE UPDATE ON public.profiles FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE TRIGGER trg_business_hours_updated_at BEFORE UPDATE ON public.business_hours FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE TRIGGER trg_staff_schedules_updated_at BEFORE UPDATE ON public.staff_schedules FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE TRIGGER trg_services_updated_at BEFORE UPDATE ON public.services FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE TRIGGER trg_clients_updated_at BEFORE UPDATE ON public.clients FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE TRIGGER trg_appointments_updated_at BEFORE UPDATE ON public.appointments FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE TRIGGER trg_products_updated_at BEFORE UPDATE ON public.products FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE TRIGGER trg_cash_sessions_updated_at BEFORE UPDATE ON public.cash_register_sessions FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE TRIGGER trg_sales_updated_at BEFORE UPDATE ON public.sales FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE TRIGGER trg_expenses_updated_at BEFORE UPDATE ON public.expenses FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE OR REPLACE FUNCTION public.apply_inventory_movement()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  UPDATE public.products
  SET stock_quantity = stock_quantity + NEW.quantity_change
  WHERE id = NEW.product_id AND tenant_id = NEW.tenant_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Producto no encontrado en el tenant';
  END IF;

  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_inventory_movement_apply
AFTER INSERT ON public.inventory_movements
FOR EACH ROW EXECUTE FUNCTION public.apply_inventory_movement();

CREATE OR REPLACE FUNCTION public.sync_sale_payment_totals()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_sale_id UUID;
  v_total_paid NUMERIC(12,2);
  v_sale_total NUMERIC(12,2);
  v_current_status public.sale_status;
BEGIN
  v_sale_id := COALESCE(NEW.sale_id, OLD.sale_id);

  SELECT COALESCE(SUM(amount), 0) INTO v_total_paid
  FROM public.payments
  WHERE sale_id = v_sale_id;

  SELECT total_amount, status INTO v_sale_total, v_current_status
  FROM public.sales
  WHERE id = v_sale_id;

  IF v_current_status <> 'voided' THEN
    UPDATE public.sales
    SET
      paid_amount = v_total_paid,
      status = CASE
        WHEN v_total_paid >= v_sale_total THEN 'paid'::public.sale_status
        WHEN v_total_paid > 0 THEN 'partial'::public.sale_status
        ELSE 'pending'::public.sale_status
      END
    WHERE id = v_sale_id;
  END IF;

  RETURN COALESCE(NEW, OLD);
END;
$$;

CREATE TRIGGER trg_payments_sync_sale
AFTER INSERT OR UPDATE OR DELETE ON public.payments
FOR EACH ROW EXECUTE FUNCTION public.sync_sale_payment_totals();

-- ============================================================================
-- 6. VISTAS RESUMEN
-- ============================================================================
CREATE OR REPLACE VIEW public.client_crm_summary
WITH (security_invoker = true)
AS
SELECT
  c.id,
  c.tenant_id,
  c.full_name,
  c.phone,
  c.whatsapp_phone,
  c.email,
  c.birth_date,
  c.preferences_notes,
  c.tags,
  c.is_active,
  c.created_at,
  COALESCE(s.total_spent, 0) AS total_spent,
  COALESCE(s.pending_balance, 0) AS pending_balance,
  COALESCE(a.total_appointments, 0) AS total_appointments,
  a.last_visit_at
FROM public.clients c
LEFT JOIN (
  SELECT
    client_id,
    SUM(paid_amount) FILTER (WHERE status <> 'voided') AS total_spent,
    SUM(balance_due) FILTER (WHERE status IN ('pending', 'partial')) AS pending_balance
  FROM public.sales
  GROUP BY client_id
) s ON s.client_id = c.id
LEFT JOIN (
  SELECT
    client_id,
    COUNT(*) FILTER (WHERE status <> 'cancelled') AS total_appointments,
    MAX(start_at) FILTER (WHERE status = 'completed') AS last_visit_at
  FROM public.appointments
  GROUP BY client_id
) a ON a.client_id = c.id;

-- ============================================================================
-- 7. ROW LEVEL SECURITY (RLS) - AISLAMIENTO ESTRICTO + RBAC + SUPER ADMIN
-- ============================================================================
ALTER TABLE public.platform_admins ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.subscription_plans ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tenant_subscriptions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.subscription_payments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.support_audit_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tenants ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.business_hours ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.staff_schedules ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.schedule_exceptions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.service_categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.services ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.staff_services ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.clients ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.appointments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.appointment_services ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.products ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.cash_register_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sales ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sale_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.payments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.inventory_movements ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.expenses ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.commissions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.whatsapp_logs ENABLE ROW LEVEL SECURITY;

-- 7.1 Plataforma Super Admin
CREATE POLICY "platform_admins_select" ON public.platform_admins
  FOR SELECT TO authenticated
  USING (user_id = auth.uid() OR public.is_super_admin());

CREATE POLICY "plans_select_authenticated" ON public.subscription_plans
  FOR SELECT TO authenticated USING (true);
CREATE POLICY "plans_manage_super_admin" ON public.subscription_plans
  FOR ALL TO authenticated
  USING (public.is_super_admin())
  WITH CHECK (public.is_super_admin());

CREATE POLICY "tenant_subs_select" ON public.tenant_subscriptions
  FOR SELECT TO authenticated
  USING (tenant_id = public.get_my_tenant_id() OR public.is_super_admin());
CREATE POLICY "tenant_subs_manage_super_admin" ON public.tenant_subscriptions
  FOR ALL TO authenticated
  USING (public.is_super_admin())
  WITH CHECK (public.is_super_admin());

CREATE POLICY "sub_payments_super_admin" ON public.subscription_payments
  FOR ALL TO authenticated
  USING (public.is_super_admin())
  WITH CHECK (public.is_super_admin());

CREATE POLICY "support_logs_super_admin" ON public.support_audit_logs
  FOR ALL TO authenticated
  USING (public.is_super_admin())
  WITH CHECK (public.is_super_admin());

-- 7.2 Tenants
CREATE POLICY "tenants_select_own_or_super" ON public.tenants
  FOR SELECT TO authenticated
  USING (id = public.get_my_tenant_id() OR public.is_super_admin());

CREATE POLICY "tenants_update_admin_or_super" ON public.tenants
  FOR UPDATE TO authenticated
  USING ((id = public.get_my_tenant_id() AND public.is_admin()) OR public.is_super_admin())
  WITH CHECK ((id = public.get_my_tenant_id() AND public.is_admin()) OR public.is_super_admin());

-- 7.3 Profiles
CREATE POLICY "profiles_select_tenant_or_super" ON public.profiles
  FOR SELECT TO authenticated
  USING (tenant_id = public.get_my_tenant_id() OR public.is_super_admin());

CREATE POLICY "profiles_insert_admin_or_super" ON public.profiles
  FOR INSERT TO authenticated
  WITH CHECK ((tenant_id = public.get_my_tenant_id() AND public.is_admin()) OR public.is_super_admin());

CREATE POLICY "profiles_update_admin_self_or_super" ON public.profiles
  FOR UPDATE TO authenticated
  USING (
    public.is_super_admin()
    OR (tenant_id = public.get_my_tenant_id() AND (public.is_admin() OR id = auth.uid()))
  )
  WITH CHECK (
    public.is_super_admin()
    OR (
      tenant_id = public.get_my_tenant_id()
      AND (public.is_admin() OR (id = auth.uid() AND role = public.get_my_role()))
    )
  );

CREATE POLICY "profiles_delete_admin_or_super" ON public.profiles
  FOR DELETE TO authenticated
  USING ((tenant_id = public.get_my_tenant_id() AND public.is_admin()) OR public.is_super_admin());

-- 7.4 Horarios y Excepciones
CREATE POLICY "business_hours_select" ON public.business_hours
  FOR SELECT TO authenticated USING (tenant_id = public.get_my_tenant_id() OR public.is_super_admin());
CREATE POLICY "business_hours_manage" ON public.business_hours
  FOR ALL TO authenticated
  USING ((tenant_id = public.get_my_tenant_id() AND public.is_admin()) OR public.is_super_admin())
  WITH CHECK ((tenant_id = public.get_my_tenant_id() AND public.is_admin()) OR public.is_super_admin());

CREATE POLICY "staff_schedules_select" ON public.staff_schedules
  FOR SELECT TO authenticated USING (tenant_id = public.get_my_tenant_id() OR public.is_super_admin());
CREATE POLICY "staff_schedules_manage" ON public.staff_schedules
  FOR ALL TO authenticated
  USING ((tenant_id = public.get_my_tenant_id() AND public.is_admin()) OR public.is_super_admin())
  WITH CHECK ((tenant_id = public.get_my_tenant_id() AND public.is_admin()) OR public.is_super_admin());

CREATE POLICY "schedule_exceptions_select" ON public.schedule_exceptions
  FOR SELECT TO authenticated USING (tenant_id = public.get_my_tenant_id() OR public.is_super_admin());
CREATE POLICY "schedule_exceptions_manage" ON public.schedule_exceptions
  FOR ALL TO authenticated
  USING ((tenant_id = public.get_my_tenant_id() AND public.is_admin_or_cashier()) OR public.is_super_admin())
  WITH CHECK ((tenant_id = public.get_my_tenant_id() AND public.is_admin_or_cashier()) OR public.is_super_admin());

-- 7.5 Servicios y Categorías
CREATE POLICY "service_categories_select" ON public.service_categories
  FOR SELECT TO authenticated USING (tenant_id = public.get_my_tenant_id() OR public.is_super_admin());
CREATE POLICY "service_categories_manage" ON public.service_categories
  FOR ALL TO authenticated
  USING ((tenant_id = public.get_my_tenant_id() AND public.is_admin()) OR public.is_super_admin())
  WITH CHECK ((tenant_id = public.get_my_tenant_id() AND public.is_admin()) OR public.is_super_admin());

CREATE POLICY "services_select" ON public.services
  FOR SELECT TO authenticated USING (tenant_id = public.get_my_tenant_id() OR public.is_super_admin());
CREATE POLICY "services_manage" ON public.services
  FOR ALL TO authenticated
  USING ((tenant_id = public.get_my_tenant_id() AND public.is_admin()) OR public.is_super_admin())
  WITH CHECK ((tenant_id = public.get_my_tenant_id() AND public.is_admin()) OR public.is_super_admin());

CREATE POLICY "staff_services_select" ON public.staff_services
  FOR SELECT TO authenticated USING (tenant_id = public.get_my_tenant_id() OR public.is_super_admin());
CREATE POLICY "staff_services_manage" ON public.staff_services
  FOR ALL TO authenticated
  USING ((tenant_id = public.get_my_tenant_id() AND public.is_admin()) OR public.is_super_admin())
  WITH CHECK ((tenant_id = public.get_my_tenant_id() AND public.is_admin()) OR public.is_super_admin());

-- 7.6 Clientes
CREATE POLICY "clients_select_rbac" ON public.clients
  FOR SELECT TO authenticated
  USING (
    public.is_super_admin()
    OR (
      tenant_id = public.get_my_tenant_id()
      AND (
        public.is_admin_or_cashier()
        OR EXISTS (
          SELECT 1 FROM public.appointments a
          WHERE a.client_id = clients.id
            AND a.staff_id = auth.uid()
            AND a.tenant_id = public.get_my_tenant_id()
        )
      )
    )
  );

CREATE POLICY "clients_insert" ON public.clients
  FOR INSERT TO authenticated
  WITH CHECK ((tenant_id = public.get_my_tenant_id() AND public.is_admin_or_cashier()) OR public.is_super_admin());

CREATE POLICY "clients_update" ON public.clients
  FOR UPDATE TO authenticated
  USING ((tenant_id = public.get_my_tenant_id() AND public.is_admin_or_cashier()) OR public.is_super_admin())
  WITH CHECK ((tenant_id = public.get_my_tenant_id() AND public.is_admin_or_cashier()) OR public.is_super_admin());

CREATE POLICY "clients_delete" ON public.clients
  FOR DELETE TO authenticated
  USING ((tenant_id = public.get_my_tenant_id() AND public.is_admin()) OR public.is_super_admin());

-- 7.7 Citas
CREATE POLICY "appointments_select_rbac" ON public.appointments
  FOR SELECT TO authenticated
  USING (
    public.is_super_admin()
    OR (tenant_id = public.get_my_tenant_id() AND (public.is_admin_or_cashier() OR staff_id = auth.uid()))
  );

CREATE POLICY "appointments_insert" ON public.appointments
  FOR INSERT TO authenticated
  WITH CHECK ((tenant_id = public.get_my_tenant_id() AND public.is_admin_or_cashier()) OR public.is_super_admin());

CREATE POLICY "appointments_update" ON public.appointments
  FOR UPDATE TO authenticated
  USING (
    public.is_super_admin()
    OR (tenant_id = public.get_my_tenant_id() AND (public.is_admin_or_cashier() OR staff_id = auth.uid()))
  )
  WITH CHECK (
    public.is_super_admin()
    OR (tenant_id = public.get_my_tenant_id() AND (public.is_admin_or_cashier() OR staff_id = auth.uid()))
  );

CREATE POLICY "appointments_delete" ON public.appointments
  FOR DELETE TO authenticated
  USING ((tenant_id = public.get_my_tenant_id() AND public.is_admin()) OR public.is_super_admin());

CREATE POLICY "appointment_services_select" ON public.appointment_services
  FOR SELECT TO authenticated
  USING (
    public.is_super_admin()
    OR (
      tenant_id = public.get_my_tenant_id()
      AND (
        public.is_admin_or_cashier()
        OR EXISTS (
          SELECT 1 FROM public.appointments a
          WHERE a.id = appointment_services.appointment_id AND a.staff_id = auth.uid()
        )
      )
    )
  );

CREATE POLICY "appointment_services_manage" ON public.appointment_services
  FOR ALL TO authenticated
  USING ((tenant_id = public.get_my_tenant_id() AND public.is_admin_or_cashier()) OR public.is_super_admin())
  WITH CHECK ((tenant_id = public.get_my_tenant_id() AND public.is_admin_or_cashier()) OR public.is_super_admin());

-- 7.8 Inventario
CREATE POLICY "products_select" ON public.products
  FOR SELECT TO authenticated
  USING ((tenant_id = public.get_my_tenant_id() AND public.is_admin_or_cashier()) OR public.is_super_admin());

CREATE POLICY "products_manage" ON public.products
  FOR ALL TO authenticated
  USING ((tenant_id = public.get_my_tenant_id() AND public.is_admin()) OR public.is_super_admin())
  WITH CHECK ((tenant_id = public.get_my_tenant_id() AND public.is_admin()) OR public.is_super_admin());

CREATE POLICY "inventory_movements_select" ON public.inventory_movements
  FOR SELECT TO authenticated
  USING ((tenant_id = public.get_my_tenant_id() AND public.is_admin()) OR public.is_super_admin());

CREATE POLICY "inventory_movements_insert" ON public.inventory_movements
  FOR INSERT TO authenticated
  WITH CHECK (
    public.is_super_admin()
    OR (
      tenant_id = public.get_my_tenant_id()
      AND (public.is_admin() OR (public.get_my_role() = 'cashier' AND movement_type = 'sale'))
    )
  );

-- 7.9 Finanzas & POS
CREATE POLICY "cash_sessions_manage" ON public.cash_register_sessions
  FOR ALL TO authenticated
  USING ((tenant_id = public.get_my_tenant_id() AND public.is_admin_or_cashier()) OR public.is_super_admin())
  WITH CHECK ((tenant_id = public.get_my_tenant_id() AND public.is_admin_or_cashier()) OR public.is_super_admin());

CREATE POLICY "sales_manage" ON public.sales
  FOR ALL TO authenticated
  USING ((tenant_id = public.get_my_tenant_id() AND public.is_admin_or_cashier()) OR public.is_super_admin())
  WITH CHECK ((tenant_id = public.get_my_tenant_id() AND public.is_admin_or_cashier()) OR public.is_super_admin());

CREATE POLICY "sale_items_manage" ON public.sale_items
  FOR ALL TO authenticated
  USING ((tenant_id = public.get_my_tenant_id() AND public.is_admin_or_cashier()) OR public.is_super_admin())
  WITH CHECK ((tenant_id = public.get_my_tenant_id() AND public.is_admin_or_cashier()) OR public.is_super_admin());

CREATE POLICY "payments_manage" ON public.payments
  FOR ALL TO authenticated
  USING ((tenant_id = public.get_my_tenant_id() AND public.is_admin_or_cashier()) OR public.is_super_admin())
  WITH CHECK ((tenant_id = public.get_my_tenant_id() AND public.is_admin_or_cashier()) OR public.is_super_admin());

CREATE POLICY "expenses_select" ON public.expenses
  FOR SELECT TO authenticated
  USING (
    public.is_super_admin()
    OR (
      tenant_id = public.get_my_tenant_id()
      AND (public.is_admin() OR (public.get_my_role() = 'cashier' AND expense_date = CURRENT_DATE))
    )
  );

CREATE POLICY "expenses_insert" ON public.expenses
  FOR INSERT TO authenticated
  WITH CHECK ((tenant_id = public.get_my_tenant_id() AND public.is_admin_or_cashier()) OR public.is_super_admin());

CREATE POLICY "expenses_update" ON public.expenses
  FOR UPDATE TO authenticated
  USING ((tenant_id = public.get_my_tenant_id() AND public.is_admin()) OR public.is_super_admin())
  WITH CHECK ((tenant_id = public.get_my_tenant_id() AND public.is_admin()) OR public.is_super_admin());

CREATE POLICY "expenses_delete" ON public.expenses
  FOR DELETE TO authenticated
  USING ((tenant_id = public.get_my_tenant_id() AND public.is_admin()) OR public.is_super_admin());

-- 7.10 Comisiones
CREATE POLICY "commissions_select" ON public.commissions
  FOR SELECT TO authenticated
  USING (
    public.is_super_admin()
    OR (tenant_id = public.get_my_tenant_id() AND (public.is_admin() OR staff_id = auth.uid()))
  );

CREATE POLICY "commissions_insert" ON public.commissions
  FOR INSERT TO authenticated
  WITH CHECK ((tenant_id = public.get_my_tenant_id() AND public.is_admin_or_cashier()) OR public.is_super_admin());

CREATE POLICY "commissions_update" ON public.commissions
  FOR UPDATE TO authenticated
  USING ((tenant_id = public.get_my_tenant_id() AND public.is_admin()) OR public.is_super_admin())
  WITH CHECK ((tenant_id = public.get_my_tenant_id() AND public.is_admin()) OR public.is_super_admin());

CREATE POLICY "commissions_delete" ON public.commissions
  FOR DELETE TO authenticated
  USING ((tenant_id = public.get_my_tenant_id() AND public.is_admin()) OR public.is_super_admin());

-- 7.11 WhatsApp Logs
CREATE POLICY "whatsapp_logs_select" ON public.whatsapp_logs
  FOR SELECT TO authenticated
  USING (
    public.is_super_admin()
    OR (tenant_id = public.get_my_tenant_id() AND (public.is_admin_or_cashier() OR sent_by = auth.uid()))
  );

CREATE POLICY "whatsapp_logs_insert" ON public.whatsapp_logs
  FOR INSERT TO authenticated
  WITH CHECK (tenant_id = public.get_my_tenant_id() OR public.is_super_admin());

-- ============================================================================
-- 8. RPCs DE ONBOARDING, SUPER ADMIN Y PORTAL PÚBLICO
-- ============================================================================

-- 8.1 Registrar Tenant + Dueño (Admin) + Trial 14 días + Horarios Base
CREATE OR REPLACE FUNCTION public.register_tenant_and_owner(
  p_business_name TEXT,
  p_slug TEXT,
  p_business_type public.business_type DEFAULT 'barbershop',
  p_owner_name TEXT DEFAULT NULL,
  p_whatsapp_number TEXT DEFAULT NULL,
  p_currency_code TEXT DEFAULT 'USD',
  p_currency_symbol TEXT DEFAULT '$',
  p_locale TEXT DEFAULT 'es-DO',
  p_timezone TEXT DEFAULT 'America/Santo_Domingo'
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_id UUID := auth.uid();
  v_user_email TEXT;
  v_user_meta_name TEXT;
  v_clean_slug TEXT;
  v_tenant_id UUID;
  v_trial_plan_id UUID;
  v_now TIMESTAMPTZ := now();
  v_day SMALLINT;
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Debe iniciar sesión para registrar un negocio';
  END IF;

  IF EXISTS (SELECT 1 FROM public.profiles WHERE id = v_user_id) THEN
    SELECT tenant_id INTO v_tenant_id FROM public.profiles WHERE id = v_user_id;
    RETURN jsonb_build_object('tenant_id', v_tenant_id, 'already_registered', true);
  END IF;

  SELECT email, COALESCE(raw_user_meta_data->>'full_name', split_part(email, '@', 1))
  INTO v_user_email, v_user_meta_name
  FROM auth.users
  WHERE id = v_user_id;

  v_clean_slug := lower(regexp_replace(trim(p_slug), '[^a-zA-Z0-9-]+', '-', 'g'));
  v_clean_slug := trim(BOTH '-' FROM v_clean_slug);

  IF v_clean_slug = '' THEN
    RAISE EXCEPTION 'El identificador URL (slug) no es válido';
  END IF;

  IF EXISTS (SELECT 1 FROM public.tenants WHERE slug = v_clean_slug) THEN
    RAISE EXCEPTION 'La URL pública "%", ya está en uso. Por favor elige otra.', v_clean_slug;
  END IF;

  INSERT INTO public.tenants (
    name, slug, business_type, whatsapp_number, email,
    timezone, currency_code, currency_symbol, locale, onboarding_completed
  )
  VALUES (
    trim(p_business_name), v_clean_slug, p_business_type,
    NULLIF(trim(COALESCE(p_whatsapp_number, '')), ''),
    v_user_email,
    COALESCE(NULLIF(trim(p_timezone), ''), 'America/Santo_Domingo'),
    COALESCE(NULLIF(upper(trim(p_currency_code)), ''), 'USD'),
    COALESCE(NULLIF(trim(p_currency_symbol), ''), '$'),
    COALESCE(NULLIF(trim(p_locale), ''), 'es-DO'),
    false
  )
  RETURNING id INTO v_tenant_id;

  INSERT INTO public.profiles (
    id, tenant_id, role, full_name, email, phone, is_bookable
  )
  VALUES (
    v_user_id,
    v_tenant_id,
    'admin',
    COALESCE(NULLIF(trim(COALESCE(p_owner_name, '')), ''), v_user_meta_name),
    v_user_email,
    NULLIF(trim(COALESCE(p_whatsapp_number, '')), ''),
    true
  );

  -- Horarios por defecto (Lunes a Sábado 09:00-19:00, Domingo cerrado)
  FOR v_day IN 0..6 LOOP
    INSERT INTO public.business_hours (tenant_id, day_of_week, is_closed, open_time, close_time)
    VALUES (
      v_tenant_id,
      v_day,
      (v_day = 0),
      CASE WHEN v_day = 0 THEN NULL ELSE '09:00'::TIME END,
      CASE WHEN v_day = 0 THEN NULL ELSE '19:00'::TIME END
    );
  END LOOP;

  -- Asignar plan Trial 14 días si existe en subscription_plans
  SELECT id INTO v_trial_plan_id FROM public.subscription_plans WHERE code = 'trial' LIMIT 1;
  IF v_trial_plan_id IS NULL THEN
    SELECT id INTO v_trial_plan_id FROM public.subscription_plans WHERE is_active = true ORDER BY price_monthly ASC LIMIT 1;
  END IF;

  IF v_trial_plan_id IS NOT NULL THEN
    INSERT INTO public.tenant_subscriptions (
      tenant_id, plan_id, status, billing_cycle, trial_ends_at, current_period_start, current_period_end
    )
    VALUES (
      v_tenant_id,
      v_trial_plan_id,
      'trialing',
      'monthly',
      v_now + interval '14 days',
      v_now,
      v_now + interval '14 days'
    );
  END IF;

  RETURN jsonb_build_object(
    'tenant_id', v_tenant_id,
    'slug', v_clean_slug,
    'already_registered', false
  );
END;
$$;

-- 8.2 Completar Onboarding Wizard (Perfil + Moneda + Horarios + Primer Servicio opcional)
CREATE OR REPLACE FUNCTION public.complete_tenant_onboarding(
  p_tenant_id UUID,
  p_name TEXT,
  p_slug TEXT,
  p_business_type public.business_type,
  p_whatsapp_number TEXT,
  p_currency_code TEXT,
  p_currency_symbol TEXT,
  p_locale TEXT,
  p_timezone TEXT,
  p_hours JSONB,
  p_first_service JSONB DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_clean_slug TEXT;
  v_hour JSONB;
  v_category_id UUID;
  v_service_name TEXT;
  v_service_price NUMERIC(12,2);
  v_service_duration INT;
  v_service_commission NUMERIC(12,2);
BEGIN
  IF NOT (
    public.is_super_admin()
    OR (public.get_my_tenant_id() = p_tenant_id AND public.is_admin())
  ) THEN
    RAISE EXCEPTION 'No autorizado para configurar este negocio';
  END IF;

  v_clean_slug := lower(regexp_replace(trim(p_slug), '[^a-zA-Z0-9-]+', '-', 'g'));
  v_clean_slug := trim(BOTH '-' FROM v_clean_slug);

  IF v_clean_slug = '' THEN
    RAISE EXCEPTION 'El slug del negocio es obligatorio';
  END IF;

  IF EXISTS (SELECT 1 FROM public.tenants WHERE slug = v_clean_slug AND id <> p_tenant_id) THEN
    RAISE EXCEPTION 'La URL pública "%", ya pertenece a otro negocio', v_clean_slug;
  END IF;

  UPDATE public.tenants
  SET
    name = trim(p_name),
    slug = v_clean_slug,
    business_type = p_business_type,
    whatsapp_number = NULLIF(trim(COALESCE(p_whatsapp_number, '')), ''),
    currency_code = upper(trim(p_currency_code)),
    currency_symbol = trim(p_currency_symbol),
    locale = trim(p_locale),
    timezone = trim(p_timezone),
    onboarding_completed = true
  WHERE id = p_tenant_id;

  IF jsonb_typeof(p_hours) = 'array' THEN
    FOR v_hour IN SELECT * FROM jsonb_array_elements(p_hours) LOOP
      INSERT INTO public.business_hours (
        tenant_id, day_of_week, is_closed, open_time, close_time, break_start, break_end
      )
      VALUES (
        p_tenant_id,
        (v_hour->>'day_of_week')::SMALLINT,
        COALESCE((v_hour->>'is_closed')::BOOLEAN, false),
        CASE WHEN COALESCE((v_hour->>'is_closed')::BOOLEAN, false) THEN NULL ELSE NULLIF(v_hour->>'open_time', '')::TIME END,
        CASE WHEN COALESCE((v_hour->>'is_closed')::BOOLEAN, false) THEN NULL ELSE NULLIF(v_hour->>'close_time', '')::TIME END,
        CASE WHEN COALESCE((v_hour->>'is_closed')::BOOLEAN, false) THEN NULL ELSE NULLIF(v_hour->>'break_start', '')::TIME END,
        CASE WHEN COALESCE((v_hour->>'is_closed')::BOOLEAN, false) THEN NULL ELSE NULLIF(v_hour->>'break_end', '')::TIME END
      )
      ON CONFLICT (tenant_id, day_of_week) DO UPDATE SET
        is_closed = EXCLUDED.is_closed,
        open_time = EXCLUDED.open_time,
        close_time = EXCLUDED.close_time,
        break_start = EXCLUDED.break_start,
        break_end = EXCLUDED.break_end;
    END LOOP;
  END IF;

  -- Primer servicio rápido opcional
  IF p_first_service IS NOT NULL AND NULLIF(trim(COALESCE(p_first_service->>'name', '')), '') IS NOT NULL THEN
    v_service_name := trim(p_first_service->>'name');
    v_service_price := COALESCE((p_first_service->>'price')::NUMERIC(12,2), 0);
    v_service_duration := GREATEST(COALESCE((p_first_service->>'duration_minutes')::INT, 30), 5);
    v_service_commission := GREATEST(COALESCE((p_first_service->>'commission_value')::NUMERIC(12,2), 0), 0);

    INSERT INTO public.service_categories (tenant_id, name, sort_order)
    VALUES (p_tenant_id, 'General', 1)
    ON CONFLICT (tenant_id, name) DO UPDATE SET sort_order = EXCLUDED.sort_order
    RETURNING id INTO v_category_id;

    INSERT INTO public.services (
      tenant_id, category_id, name, price, duration_minutes, commission_type, commission_value
    )
    VALUES (
      p_tenant_id, v_category_id, v_service_name, v_service_price, v_service_duration, 'percentage', v_service_commission
    );
  END IF;

  RETURN jsonb_build_object('success', true, 'tenant_id', p_tenant_id, 'slug', v_clean_slug);
END;
$$;

-- 8.3 Auditoría de Super Admin
CREATE OR REPLACE FUNCTION public.log_super_admin_action(
  p_target_tenant_id UUID,
  p_action TEXT,
  p_metadata JSONB DEFAULT '{}'::jsonb
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_log_id UUID;
BEGIN
  IF NOT public.is_super_admin() THEN
    RAISE EXCEPTION 'Acceso exclusivo de Super Admin';
  END IF;

  INSERT INTO public.support_audit_logs (admin_user_id, target_tenant_id, action, metadata)
  VALUES (auth.uid(), p_target_tenant_id, p_action, COALESCE(p_metadata, '{}'::jsonb))
  RETURNING id INTO v_log_id;

  RETURN v_log_id;
END;
$$;

-- 8.4 Portal Público: Catálogo por slug (bloqueado si suscripción suspendida/cancelada)
CREATE OR REPLACE FUNCTION public.get_public_tenant_info(p_slug TEXT)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_tenant public.tenants%ROWTYPE;
BEGIN
  SELECT * INTO v_tenant
  FROM public.tenants
  WHERE slug = lower(trim(p_slug));

  IF NOT FOUND THEN
    RETURN NULL;
  END IF;

  IF NOT public.is_tenant_subscription_active(v_tenant.id) THEN
    RETURN jsonb_build_object(
      'unavailable', true,
      'reason', 'suspended',
      'tenant_name', v_tenant.name
    );
  END IF;

  RETURN jsonb_build_object(
    'unavailable', false,
    'tenant', jsonb_build_object(
      'id', v_tenant.id,
      'name', v_tenant.name,
      'slug', v_tenant.slug,
      'business_type', v_tenant.business_type,
      'logo_url', v_tenant.logo_url,
      'phone', v_tenant.phone,
      'whatsapp_number', v_tenant.whatsapp_number,
      'address', v_tenant.address,
      'timezone', v_tenant.timezone,
      'currency_code', v_tenant.currency_code,
      'currency_symbol', v_tenant.currency_symbol,
      'locale', v_tenant.locale,
      'booking_settings', v_tenant.booking_settings
    ),
    'categories', COALESCE((
      SELECT jsonb_agg(jsonb_build_object('id', sc.id, 'name', sc.name, 'sort_order', sc.sort_order) ORDER BY sc.sort_order, sc.name)
      FROM public.service_categories sc
      WHERE sc.tenant_id = v_tenant.id
    ), '[]'::jsonb),
    'services', COALESCE((
      SELECT jsonb_agg(jsonb_build_object(
        'id', s.id,
        'category_id', s.category_id,
        'name', s.name,
        'description', s.description,
        'price', s.price,
        'duration_minutes', s.duration_minutes
      ) ORDER BY s.name)
      FROM public.services s
      WHERE s.tenant_id = v_tenant.id AND s.is_active = true AND s.online_booking_enabled = true
    ), '[]'::jsonb),
    'staff', COALESCE((
      SELECT jsonb_agg(jsonb_build_object(
        'id', p.id,
        'full_name', p.full_name,
        'avatar_url', p.avatar_url,
        'specialty', p.specialty,
        'calendar_color', p.calendar_color,
        'service_ids', COALESCE((
          SELECT jsonb_agg(ss.service_id)
          FROM public.staff_services ss
          WHERE ss.staff_id = p.id AND ss.tenant_id = v_tenant.id
        ), '[]'::jsonb)
      ) ORDER BY p.full_name)
      FROM public.profiles p
      WHERE p.tenant_id = v_tenant.id AND p.is_active = true AND p.is_bookable = true
    ), '[]'::jsonb),
    'business_hours', COALESCE((
      SELECT jsonb_agg(jsonb_build_object(
        'day_of_week', bh.day_of_week,
        'is_closed', bh.is_closed,
        'open_time', bh.open_time,
        'close_time', bh.close_time,
        'break_start', bh.break_start,
        'break_end', bh.break_end
      ) ORDER BY bh.day_of_week)
      FROM public.business_hours bh
      WHERE bh.tenant_id = v_tenant.id
    ), '[]'::jsonb)
  );
END;
$$;

-- 8.5 Motor de Disponibilidad
CREATE OR REPLACE FUNCTION public.get_available_slots(
  p_tenant_slug TEXT,
  p_service_ids UUID[],
  p_date DATE,
  p_staff_id UUID DEFAULT NULL
)
RETURNS TABLE (
  slot_start TIMESTAMPTZ,
  slot_end TIMESTAMPTZ,
  available_staff_ids UUID[]
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_tenant public.tenants%ROWTYPE;
  v_bh public.business_hours%ROWTYPE;
  v_dow SMALLINT;
  v_total_duration INT;
  v_slot_interval INT;
  v_min_advance_min INT;
  v_tz TEXT;
BEGIN
  SELECT * INTO v_tenant FROM public.tenants WHERE slug = lower(trim(p_tenant_slug)) AND is_active = true;
  IF NOT FOUND OR NOT public.is_tenant_subscription_active(v_tenant.id) THEN
    RETURN;
  END IF;

  v_tz := v_tenant.timezone;
  v_dow := EXTRACT(DOW FROM p_date)::SMALLINT;
  v_slot_interval := COALESCE((v_tenant.booking_settings->>'slot_interval_minutes')::INT, 15);
  v_min_advance_min := COALESCE((v_tenant.booking_settings->>'min_advance_minutes')::INT, 60);

  SELECT * INTO v_bh FROM public.business_hours WHERE tenant_id = v_tenant.id AND day_of_week = v_dow;
  IF NOT FOUND OR v_bh.is_closed THEN RETURN; END IF;

  SELECT COALESCE(SUM(duration_minutes + buffer_minutes), 0) INTO v_total_duration
  FROM public.services
  WHERE tenant_id = v_tenant.id AND id = ANY(p_service_ids) AND is_active = true;

  IF v_total_duration <= 0 THEN RETURN; END IF;

  RETURN QUERY
  WITH candidate_staff AS (
    SELECT
      p.id AS staff_id,
      GREATEST(v_bh.open_time, COALESCE(ss.start_time, v_bh.open_time)) AS work_start,
      LEAST(v_bh.close_time, COALESCE(ss.end_time, v_bh.close_time)) AS work_end,
      ss.break_start AS staff_break_start,
      ss.break_end AS staff_break_end
    FROM public.profiles p
    LEFT JOIN public.staff_schedules ss
      ON ss.staff_id = p.id AND ss.tenant_id = v_tenant.id AND ss.day_of_week = v_dow
    WHERE p.tenant_id = v_tenant.id
      AND p.is_active = true
      AND p.is_bookable = true
      AND (p_staff_id IS NULL OR p.id = p_staff_id)
      AND COALESCE(ss.is_working, true) = true
      AND (
        NOT EXISTS (SELECT 1 FROM public.staff_services ssv WHERE ssv.staff_id = p.id)
        OR (
          SELECT COUNT(DISTINCT ssv.service_id)
          FROM public.staff_services ssv
          WHERE ssv.staff_id = p.id AND ssv.service_id = ANY(p_service_ids)
        ) = array_length(p_service_ids, 1)
      )
  ),
  generated_slots AS (
    SELECT
      cs.staff_id,
      ((p_date + gs.slot_t) AT TIME ZONE v_tz) AS s_start,
      (((p_date + gs.slot_t) + make_interval(mins => v_total_duration)) AT TIME ZONE v_tz) AS s_end,
      gs.slot_t AS local_start,
      (gs.slot_t + make_interval(mins => v_total_duration))::TIME AS local_end,
      cs.staff_break_start,
      cs.staff_break_end
    FROM candidate_staff cs
    CROSS JOIN LATERAL (
      SELECT (t::TIME) AS slot_t
      FROM generate_series(
        (p_date + cs.work_start),
        (p_date + cs.work_end) - make_interval(mins => v_total_duration),
        make_interval(mins => v_slot_interval)
      ) AS t
    ) gs
    WHERE cs.work_start < cs.work_end
  ),
  valid_slots AS (
    SELECT g.staff_id, g.s_start, g.s_end
    FROM generated_slots g
    WHERE g.s_start >= (now() + make_interval(mins => v_min_advance_min))
      AND (
        v_bh.break_start IS NULL
        OR g.local_end <= v_bh.break_start
        OR g.local_start >= v_bh.break_end
      )
      AND (
        g.staff_break_start IS NULL
        OR g.local_end <= g.staff_break_start
        OR g.local_start >= g.staff_break_end
      )
      AND NOT EXISTS (
        SELECT 1 FROM public.schedule_exceptions se
        WHERE se.tenant_id = v_tenant.id
          AND (se.staff_id IS NULL OR se.staff_id = g.staff_id)
          AND tstzrange(se.start_at, se.end_at, '[)') && tstzrange(g.s_start, g.s_end, '[)')
      )
      AND NOT EXISTS (
        SELECT 1 FROM public.appointments a
        WHERE a.tenant_id = v_tenant.id
          AND a.staff_id = g.staff_id
          AND a.status NOT IN ('cancelled', 'no_show')
          AND tstzrange(a.start_at, a.end_at, '[)') && tstzrange(g.s_start, g.s_end, '[)')
      )
  )
  SELECT
    vs.s_start AS slot_start,
    vs.s_end AS slot_end,
    array_agg(vs.staff_id ORDER BY vs.staff_id) AS available_staff_ids
  FROM valid_slots vs
  GROUP BY vs.s_start, vs.s_end
  ORDER BY vs.s_start;
END;
$$;

-- 8.6 Crear Reserva desde el Portal Público
CREATE OR REPLACE FUNCTION public.create_public_booking(
  p_tenant_slug TEXT,
  p_service_ids UUID[],
  p_staff_id UUID,
  p_start_at TIMESTAMPTZ,
  p_client_name TEXT,
  p_client_whatsapp TEXT,
  p_client_notes TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_tenant public.tenants%ROWTYPE;
  v_clean_whatsapp TEXT;
  v_client_id UUID;
  v_assigned_staff_id UUID;
  v_total_duration INT;
  v_subtotal NUMERIC(12,2);
  v_end_at TIMESTAMPTZ;
  v_initial_status public.appointment_status;
  v_appointment_id UUID;
  v_slot_date DATE;
  v_available_staff UUID[];
BEGIN
  SELECT * INTO v_tenant FROM public.tenants WHERE slug = lower(trim(p_tenant_slug)) AND is_active = true;
  IF NOT FOUND OR NOT public.is_tenant_subscription_active(v_tenant.id) THEN
    RAISE EXCEPTION 'El portal de reservas de este negocio no está disponible en este momento';
  END IF;

  v_clean_whatsapp := regexp_replace(trim(p_client_whatsapp), '[^0-9]', '', 'g');
  IF length(v_clean_whatsapp) < 7 THEN
    RAISE EXCEPTION 'Número de WhatsApp inválido';
  END IF;

  SELECT COALESCE(SUM(duration_minutes), 0), COALESCE(SUM(price), 0)
  INTO v_total_duration, v_subtotal
  FROM public.services
  WHERE tenant_id = v_tenant.id AND id = ANY(p_service_ids) AND is_active = true AND online_booking_enabled = true;

  IF v_total_duration <= 0 THEN
    RAISE EXCEPTION 'Debe seleccionar al menos un servicio válido';
  END IF;

  v_slot_date := (p_start_at AT TIME ZONE v_tenant.timezone)::DATE;

  SELECT available_staff_ids INTO v_available_staff
  FROM public.get_available_slots(p_tenant_slug, p_service_ids, v_slot_date, p_staff_id)
  WHERE slot_start = p_start_at
  LIMIT 1;

  IF v_available_staff IS NULL OR array_length(v_available_staff, 1) IS NULL THEN
    RAISE EXCEPTION 'El horario seleccionado ya no está disponible';
  END IF;

  v_assigned_staff_id := COALESCE(p_staff_id, v_available_staff[1]);
  v_end_at := p_start_at + make_interval(mins => v_total_duration);
  v_initial_status := CASE
    WHEN COALESCE((v_tenant.booking_settings->>'auto_confirm')::BOOLEAN, false) THEN 'confirmed'::public.appointment_status
    ELSE 'pending'::public.appointment_status
  END;

  SELECT id INTO v_client_id
  FROM public.clients
  WHERE tenant_id = v_tenant.id AND whatsapp_phone = v_clean_whatsapp
  LIMIT 1;

  IF v_client_id IS NULL THEN
    INSERT INTO public.clients (tenant_id, full_name, phone, whatsapp_phone)
    VALUES (v_tenant.id, trim(p_client_name), v_clean_whatsapp, v_clean_whatsapp)
    RETURNING id INTO v_client_id;
  END IF;

  INSERT INTO public.appointments (
    tenant_id, client_id, staff_id, start_at, end_at, status, source,
    client_notes, subtotal_amount, total_amount
  )
  VALUES (
    v_tenant.id, v_client_id, v_assigned_staff_id, p_start_at, v_end_at,
    v_initial_status, 'public_portal', p_client_notes, v_subtotal, v_subtotal
  )
  RETURNING id INTO v_appointment_id;

  INSERT INTO public.appointment_services (
    tenant_id, appointment_id, service_id, service_name_snapshot,
    duration_minutes, unit_price, commission_type, commission_value, calculated_commission
  )
  SELECT
    v_tenant.id,
    v_appointment_id,
    s.id,
    s.name,
    COALESCE(ss.custom_duration_minutes, s.duration_minutes),
    s.price,
    COALESCE(ss.custom_commission_type, s.commission_type),
    COALESCE(ss.custom_commission_value, s.commission_value),
    CASE
      WHEN COALESCE(ss.custom_commission_type, s.commission_type) = 'percentage'
        THEN ROUND(s.price * COALESCE(ss.custom_commission_value, s.commission_value) / 100.0, 2)
      ELSE COALESCE(ss.custom_commission_value, s.commission_value)
    END
  FROM public.services s
  LEFT JOIN public.staff_services ss
    ON ss.service_id = s.id AND ss.staff_id = v_assigned_staff_id AND ss.tenant_id = v_tenant.id
  WHERE s.tenant_id = v_tenant.id AND s.id = ANY(p_service_ids);

  RETURN jsonb_build_object(
    'appointment_id', v_appointment_id,
    'status', v_initial_status,
    'start_at', p_start_at,
    'end_at', v_end_at,
    'total_amount', v_subtotal,
    'staff_id', v_assigned_staff_id
  );
END;
$$;

-- Permisos de ejecución de RPCs
GRANT EXECUTE ON FUNCTION public.register_tenant_and_owner(TEXT, TEXT, public.business_type, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT) TO authenticated;
GRANT EXECUTE ON FUNCTION public.complete_tenant_onboarding(UUID, TEXT, TEXT, public.business_type, TEXT, TEXT, TEXT, TEXT, TEXT, JSONB, JSONB) TO authenticated;
GRANT EXECUTE ON FUNCTION public.log_super_admin_action(UUID, TEXT, JSONB) TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_public_tenant_info(TEXT) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_available_slots(TEXT, UUID[], DATE, UUID) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.create_public_booking(TEXT, UUID[], UUID, TIMESTAMPTZ, TEXT, TEXT, TEXT) TO anon, authenticated;


-- >>> supabase\migrations\0002_seed_plans.sql
-- ============================================================================
-- Seed inicial de Planes de Suscripción SaaS
-- ============================================================================

INSERT INTO public.subscription_plans (
  code,
  name,
  description,
  price_monthly,
  price_yearly,
  currency_code,
  max_staff,
  max_monthly_appointments,
  features,
  is_active
)
VALUES
  (
    'trial',
    'Prueba Gratuita 14 Días',
    'Acceso completo para evaluar la plataforma durante 14 días.',
    0.00,
    0.00,
    'USD',
    5,
    300,
    '{"public_booking": true, "inventory": true, "accounts_receivable": true, "whatsapp_reminders": true, "custom_branding": false}'::jsonb,
    true
  ),
  (
    'starter',
    'Plan Emprendedor',
    'Ideal para barberías o estudios independientes con hasta 3 profesionales.',
    19.00,
    190.00,
    'USD',
    3,
    400,
    '{"public_booking": true, "inventory": true, "accounts_receivable": true, "whatsapp_reminders": true, "custom_branding": false}'::jsonb,
    true
  ),
  (
    'pro',
    'Plan Pro',
    'Para salones, barberías y centros de estética en crecimiento.',
    39.00,
    390.00,
    'USD',
    12,
    NULL,
    '{"public_booking": true, "inventory": true, "accounts_receivable": true, "whatsapp_reminders": true, "custom_branding": true}'::jsonb,
    true
  ),
  (
    'enterprise',
    'Plan Multi-Staff Ilimitado',
    'Profesionales y citas ilimitadas con soporte prioritario.',
    79.00,
    790.00,
    'USD',
    NULL,
    NULL,
    '{"public_booking": true, "inventory": true, "accounts_receivable": true, "whatsapp_reminders": true, "custom_branding": true}'::jsonb,
    true
  )
ON CONFLICT (code) DO NOTHING;


-- >>> supabase\migrations\0003_pos_checkout_rpc.sql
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


-- >>> supabase\migrations\0004_invitations_and_easy_super_admin.sql
-- ============================================================================
-- Migración 0004: Invitaciones de Equipo 100% SQL (sin Edge Functions)
-- y promoción rápida de Super Admin por correo desde SQL Editor
-- ============================================================================

-- 1. Tabla de invitaciones de equipo
CREATE TABLE IF NOT EXISTS public.team_invitations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  token TEXT NOT NULL UNIQUE DEFAULT encode(gen_random_bytes(16), 'hex'),
  email TEXT NOT NULL,
  full_name TEXT NOT NULL,
  role public.user_role NOT NULL DEFAULT 'staff',
  phone TEXT,
  specialty TEXT,
  calendar_color TEXT NOT NULL DEFAULT '#4F46E5',
  is_bookable BOOLEAN NOT NULL DEFAULT true,
  default_commission_type public.commission_type NOT NULL DEFAULT 'percentage',
  default_commission_value NUMERIC(12,2) NOT NULL DEFAULT 0 CHECK (default_commission_value >= 0),
  service_ids UUID[] NOT NULL DEFAULT '{}',
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'accepted', 'cancelled')),
  expires_at TIMESTAMPTZ NOT NULL DEFAULT (now() + interval '7 days'),
  invited_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  accepted_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_team_invitations_tenant_status
  ON public.team_invitations(tenant_id, status);

ALTER TABLE public.team_invitations ENABLE ROW LEVEL SECURITY;

CREATE POLICY "team_invitations_admin_or_super" ON public.team_invitations
  FOR ALL TO authenticated
  USING ((tenant_id = public.get_my_tenant_id() AND public.is_admin()) OR public.is_super_admin())
  WITH CHECK ((tenant_id = public.get_my_tenant_id() AND public.is_admin()) OR public.is_super_admin());

-- 2. RPC pública para mostrar los datos de la invitación antes de registrarse
CREATE OR REPLACE FUNCTION public.get_team_invitation_info(p_token TEXT)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_inv public.team_invitations%ROWTYPE;
  v_tenant public.tenants%ROWTYPE;
BEGIN
  SELECT * INTO v_inv
  FROM public.team_invitations
  WHERE token = trim(p_token)
  LIMIT 1;

  IF NOT FOUND THEN
    RETURN NULL;
  END IF;

  SELECT * INTO v_tenant FROM public.tenants WHERE id = v_inv.tenant_id;

  RETURN jsonb_build_object(
    'id', v_inv.id,
    'tenant_name', v_tenant.name,
    'business_type', v_tenant.business_type,
    'full_name', v_inv.full_name,
    'email', v_inv.email,
    'role', v_inv.role,
    'status', v_inv.status,
    'expires_at', v_inv.expires_at,
    'is_expired', (v_inv.expires_at <= now())
  );
END;
$$;

-- 3. RPC para aceptar la invitación con el usuario ya autenticado
CREATE OR REPLACE FUNCTION public.accept_team_invitation(p_token TEXT)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_id UUID := auth.uid();
  v_user_email TEXT;
  v_inv public.team_invitations%ROWTYPE;
  v_existing_profile public.profiles%ROWTYPE;
  v_max_staff INT;
  v_plan_name TEXT;
  v_active_count INT;
  v_service_id UUID;
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Debes iniciar sesión o crear tu contraseña para aceptar la invitación';
  END IF;

  SELECT * INTO v_inv
  FROM public.team_invitations
  WHERE token = trim(p_token)
  LIMIT 1;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Enlace de invitación no encontrado';
  END IF;

  IF v_inv.status = 'cancelled' THEN
    RAISE EXCEPTION 'Esta invitación fue cancelada por el administrador';
  END IF;

  IF v_inv.status = 'accepted' THEN
    SELECT * INTO v_existing_profile FROM public.profiles WHERE id = v_user_id;
    IF FOUND AND v_existing_profile.tenant_id = v_inv.tenant_id THEN
      RETURN jsonb_build_object(
        'success', true,
        'tenant_id', v_inv.tenant_id,
        'role', v_existing_profile.role
      );
    END IF;
    RAISE EXCEPTION 'Esta invitación ya fue utilizada';
  END IF;

  IF v_inv.expires_at <= now() THEN
    RAISE EXCEPTION 'Esta invitación ha expirado. Solicita un nuevo enlace al administrador.';
  END IF;

  SELECT * INTO v_existing_profile FROM public.profiles WHERE id = v_user_id;
  IF FOUND THEN
    IF v_existing_profile.tenant_id <> v_inv.tenant_id THEN
      RAISE EXCEPTION 'Tu cuenta ya pertenece a otro negocio en la plataforma';
    END IF;
    UPDATE public.team_invitations
    SET status = 'accepted', accepted_at = now()
    WHERE id = v_inv.id;

    RETURN jsonb_build_object(
      'success', true,
      'tenant_id', v_inv.tenant_id,
      'role', v_existing_profile.role
    );
  END IF;

  -- Validar límite de miembros del plan activo
  SELECT sp.max_staff, sp.name INTO v_max_staff, v_plan_name
  FROM public.tenant_subscriptions ts
  JOIN public.subscription_plans sp ON sp.id = ts.plan_id
  WHERE ts.tenant_id = v_inv.tenant_id
  LIMIT 1;

  IF v_max_staff IS NOT NULL THEN
    SELECT COUNT(*) INTO v_active_count
    FROM public.profiles
    WHERE tenant_id = v_inv.tenant_id AND is_active = true;

    IF v_active_count >= v_max_staff THEN
      RAISE EXCEPTION 'El negocio alcanzó el límite de % usuarios del plan %', v_max_staff, COALESCE(v_plan_name, 'actual');
    END IF;
  END IF;

  SELECT email INTO v_user_email FROM auth.users WHERE id = v_user_id;

  INSERT INTO public.profiles (
    id,
    tenant_id,
    role,
    full_name,
    email,
    phone,
    specialty,
    calendar_color,
    is_bookable,
    default_commission_type,
    default_commission_value,
    is_active
  )
  VALUES (
    v_user_id,
    v_inv.tenant_id,
    v_inv.role,
    v_inv.full_name,
    COALESCE(v_user_email, v_inv.email),
    v_inv.phone,
    v_inv.specialty,
    v_inv.calendar_color,
    v_inv.is_bookable,
    v_inv.default_commission_type,
    v_inv.default_commission_value,
    true
  );

  -- Inicializar horarios del profesional copiando los del negocio
  IF v_inv.is_bookable THEN
    INSERT INTO public.staff_schedules (
      tenant_id, staff_id, day_of_week, is_working, start_time, end_time, break_start, break_end
    )
    SELECT
      v_inv.tenant_id,
      v_user_id,
      bh.day_of_week,
      NOT bh.is_closed,
      CASE WHEN bh.is_closed THEN NULL ELSE bh.open_time END,
      CASE WHEN bh.is_closed THEN NULL ELSE bh.close_time END,
      CASE WHEN bh.is_closed THEN NULL ELSE bh.break_start END,
      CASE WHEN bh.is_closed THEN NULL ELSE bh.break_end END
    FROM public.business_hours bh
    WHERE bh.tenant_id = v_inv.tenant_id
    ON CONFLICT (tenant_id, staff_id, day_of_week) DO NOTHING;
  END IF;

  -- Asignar servicios preseleccionados en la invitación
  IF array_length(v_inv.service_ids, 1) IS NOT NULL THEN
    FOREACH v_service_id IN ARRAY v_inv.service_ids LOOP
      INSERT INTO public.staff_services (tenant_id, staff_id, service_id)
      VALUES (v_inv.tenant_id, v_user_id, v_service_id)
      ON CONFLICT (tenant_id, staff_id, service_id) DO NOTHING;
    END LOOP;
  END IF;

  UPDATE public.team_invitations
  SET status = 'accepted', accepted_at = now()
  WHERE id = v_inv.id;

  RETURN jsonb_build_object(
    'success', true,
    'tenant_id', v_inv.tenant_id,
    'role', v_inv.role
  );
END;
$$;

GRANT EXECUTE ON FUNCTION public.get_team_invitation_info(TEXT) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.accept_team_invitation(TEXT) TO authenticated;

-- 4. Helper de 1 línea para convertir cualquier correo en Super Admin desde el SQL Editor
CREATE OR REPLACE FUNCTION public.promote_super_admin_by_email(p_email TEXT)
RETURNS TEXT
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_id UUID;
  v_full_name TEXT;
  v_clean_email TEXT := lower(trim(p_email));
BEGIN
  SELECT id, COALESCE(raw_user_meta_data->>'full_name', split_part(email, '@', 1))
  INTO v_user_id, v_full_name
  FROM auth.users
  WHERE lower(email) = v_clean_email
  LIMIT 1;

  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'No existe ningún usuario registrado con el correo "%". Regístrate primero en la aplicación (/register) y vuelve a ejecutar esta línea.', v_clean_email;
  END IF;

  INSERT INTO public.platform_admins (user_id, full_name, email, is_active)
  VALUES (v_user_id, v_full_name, v_clean_email, true)
  ON CONFLICT (user_id) DO UPDATE SET
    is_active = true,
    email = EXCLUDED.email,
    full_name = EXCLUDED.full_name;

  RETURN format('Listo: %s (%s) ya es Super Admin activo.', v_full_name, v_clean_email);
END;
$$;

-- Seguridad: solo ejecutable desde el SQL Editor de Supabase (postgres / service_role)
REVOKE ALL ON FUNCTION public.promote_super_admin_by_email(TEXT) FROM PUBLIC, anon, authenticated;

