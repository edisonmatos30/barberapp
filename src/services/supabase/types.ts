export type UserRole = 'admin' | 'staff' | 'cashier';

export type BusinessType =
  | 'barbershop'
  | 'beauty_salon'
  | 'aesthetics'
  | 'nail_studio'
  | 'spa'
  | 'other';

export type SubscriptionStatus =
  | 'trialing'
  | 'active'
  | 'past_due'
  | 'suspended'
  | 'cancelled';

export type BillingCycle = 'monthly' | 'yearly' | 'custom';

export interface BookingSettings {
  slot_interval_minutes: number;
  min_advance_minutes: number;
  max_advance_days: number;
  allow_any_staff: boolean;
  auto_confirm: boolean;
}

export interface WhatsAppTemplates {
  reminder: string;
  confirmation: string;
  debt_reminder: string;
}

export interface Tenant {
  id: string;
  name: string;
  slug: string;
  business_type: BusinessType;
  logo_url: string | null;
  phone: string | null;
  whatsapp_number: string | null;
  email: string | null;
  address: string | null;
  timezone: string;
  currency_code: string;
  currency_symbol: string;
  locale: string;
  onboarding_completed: boolean;
  booking_settings: BookingSettings;
  whatsapp_templates: WhatsAppTemplates;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface Profile {
  id: string;
  tenant_id: string;
  role: UserRole;
  full_name: string;
  email: string;
  phone: string | null;
  avatar_url: string | null;
  specialty: string | null;
  calendar_color: string;
  is_bookable: boolean;
  default_commission_type: 'percentage' | 'fixed';
  default_commission_value: number;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface BusinessHour {
  id?: string;
  tenant_id?: string;
  day_of_week: number;
  is_closed: boolean;
  open_time: string | null;
  close_time: string | null;
  break_start: string | null;
  break_end: string | null;
}

export interface PlatformAdmin {
  user_id: string;
  full_name: string;
  email: string;
  is_active: boolean;
  created_at: string;
}

export interface SubscriptionPlan {
  id: string;
  code: string;
  name: string;
  description: string | null;
  price_monthly: number;
  price_yearly: number;
  currency_code: string;
  max_staff: number | null;
  max_monthly_appointments: number | null;
  features: Record<string, boolean>;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface TenantSubscription {
  id: string;
  tenant_id: string;
  plan_id: string;
  status: SubscriptionStatus;
  billing_cycle: BillingCycle;
  trial_ends_at: string | null;
  current_period_start: string;
  current_period_end: string;
  custom_price: number | null;
  admin_notes: string | null;
  updated_by: string | null;
  created_at: string;
  updated_at: string;
  plan?: SubscriptionPlan | null;
}

export interface TenantWithSubscription extends Tenant {
  subscription: TenantSubscription | null;
}

export interface SupportAuditLog {
  id: string;
  admin_user_id: string;
  target_tenant_id: string | null;
  action: string;
  metadata: Record<string, unknown>;
  created_at: string;
  tenant?: { name: string; slug: string } | null;
  admin?: { full_name: string; email: string } | null;
}

export type CommissionType = 'percentage' | 'fixed';

export interface ServiceCategory {
  id: string;
  tenant_id: string;
  name: string;
  sort_order: number;
  created_at: string;
}

export interface Service {
  id: string;
  tenant_id: string;
  category_id: string | null;
  name: string;
  description: string | null;
  price: number;
  duration_minutes: number;
  buffer_minutes: number;
  commission_type: CommissionType;
  commission_value: number;
  color_hex: string | null;
  online_booking_enabled: boolean;
  is_active: boolean;
  created_at: string;
  updated_at: string;
  category?: ServiceCategory | null;
}

export interface StaffSchedule {
  id?: string;
  tenant_id?: string;
  staff_id: string;
  day_of_week: number;
  is_working: boolean;
  start_time: string | null;
  end_time: string | null;
  break_start: string | null;
  break_end: string | null;
}

export interface StaffService {
  id?: string;
  tenant_id: string;
  staff_id: string;
  service_id: string;
  custom_duration_minutes: number | null;
  custom_commission_type: CommissionType | null;
  custom_commission_value: number | null;
}

export interface ScheduleException {
  id: string;
  tenant_id: string;
  staff_id: string | null;
  start_at: string;
  end_at: string;
  reason: string | null;
  created_by: string | null;
  created_at: string;
  staff?: { full_name: string } | null;
}

export type AppointmentStatus =
  | 'pending'
  | 'confirmed'
  | 'in_progress'
  | 'completed'
  | 'cancelled'
  | 'no_show';

export type AppointmentSource = 'internal' | 'public_portal' | 'whatsapp';

export interface Client {
  id: string;
  tenant_id: string;
  full_name: string;
  phone: string | null;
  whatsapp_phone: string | null;
  email: string | null;
  birth_date: string | null;
  preferences_notes: string | null;
  tags: string[];
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface ClientCrmSummary extends Client {
  total_spent: number;
  pending_balance: number;
  total_appointments: number;
  last_visit_at: string | null;
}

export interface AppointmentServiceItem {
  id: string;
  tenant_id: string;
  appointment_id: string;
  service_id: string | null;
  service_name_snapshot: string;
  duration_minutes: number;
  unit_price: number;
  commission_type: CommissionType;
  commission_value: number;
  calculated_commission: number;
}

export interface Appointment {
  id: string;
  tenant_id: string;
  client_id: string;
  staff_id: string;
  start_at: string;
  end_at: string;
  status: AppointmentStatus;
  source: AppointmentSource;
  client_notes: string | null;
  internal_notes: string | null;
  subtotal_amount: number;
  discount_amount: number;
  total_amount: number;
  whatsapp_reminder_sent_at: string | null;
  cancelled_reason: string | null;
  created_by: string | null;
  created_at: string;
  updated_at: string;
  client?: Client | null;
  staff?: Profile | null;
  appointment_services?: AppointmentServiceItem[];
}

export const APPOINTMENT_STATUS_META: Record<
  AppointmentStatus,
  {
    label: string;
    badgeVariant: 'warning' | 'info' | 'brand' | 'success' | 'neutral' | 'danger';
    cardClass: string;
    dotClass: string;
  }
> = {
  pending: {
    label: 'Pendiente',
    badgeVariant: 'warning',
    cardClass:
      'border-l-amber-500 bg-amber-50/90 text-amber-950 dark:bg-amber-950/50 dark:text-amber-100',
    dotClass: 'bg-amber-500',
  },
  confirmed: {
    label: 'Confirmada',
    badgeVariant: 'info',
    cardClass:
      'border-l-sky-500 bg-sky-50/90 text-sky-950 dark:bg-sky-950/50 dark:text-sky-100',
    dotClass: 'bg-sky-500',
  },
  in_progress: {
    label: 'En Proceso',
    badgeVariant: 'brand',
    cardClass:
      'border-l-indigo-500 bg-indigo-50/90 text-indigo-950 dark:bg-indigo-950/50 dark:text-indigo-100',
    dotClass: 'bg-indigo-500',
  },
  completed: {
    label: 'Completada',
    badgeVariant: 'success',
    cardClass:
      'border-l-emerald-500 bg-emerald-50/90 text-emerald-950 dark:bg-emerald-950/50 dark:text-emerald-100',
    dotClass: 'bg-emerald-500',
  },
  cancelled: {
    label: 'Cancelada',
    badgeVariant: 'neutral',
    cardClass:
      'border-l-slate-400 bg-slate-100/80 text-slate-600 line-through opacity-75 dark:bg-slate-800/70 dark:text-slate-400',
    dotClass: 'bg-slate-400',
  },
  no_show: {
    label: 'No-Show',
    badgeVariant: 'danger',
    cardClass:
      'border-l-rose-500 bg-rose-50/90 text-rose-950 dark:bg-rose-950/50 dark:text-rose-100',
    dotClass: 'bg-rose-500',
  },
};

export type PaymentMethod = 'cash' | 'card' | 'transfer' | 'other';

export const PAYMENT_METHOD_LABELS: Record<PaymentMethod, string> = {
  cash: 'Efectivo',
  card: 'Tarjeta',
  transfer: 'Transferencia',
  other: 'Otro',
};

export type SaleStatus = 'pending' | 'partial' | 'paid' | 'voided';

export type ProductType = 'retail' | 'internal_supply';

export const PRODUCT_TYPE_LABELS: Record<ProductType, string> = {
  retail: 'Venta al público',
  internal_supply: 'Insumo interno',
};

export type InventoryMovementType =
  | 'purchase'
  | 'sale'
  | 'internal_use'
  | 'adjustment'
  | 'return';

export const INVENTORY_MOVEMENT_LABELS: Record<InventoryMovementType, string> = {
  purchase: 'Compra / Entrada',
  sale: 'Venta POS',
  internal_use: 'Uso interno',
  adjustment: 'Ajuste de inventario',
  return: 'Devolución',
};

export type ExpenseCategory =
  | 'rent'
  | 'utilities'
  | 'supplies'
  | 'payroll'
  | 'commissions'
  | 'marketing'
  | 'maintenance'
  | 'other';

export const EXPENSE_CATEGORY_LABELS: Record<ExpenseCategory, string> = {
  rent: 'Alquiler',
  utilities: 'Servicios (Luz/Agua/Internet)',
  supplies: 'Insumos y Productos',
  payroll: 'Nómina',
  commissions: 'Pago de Comisiones',
  marketing: 'Publicidad / Marketing',
  maintenance: 'Mantenimiento',
  other: 'Otros Gastos',
};

export type CommissionStatus = 'pending' | 'approved' | 'paid' | 'voided';

export interface Product {
  id: string;
  tenant_id: string;
  sku: string | null;
  name: string;
  description: string | null;
  product_type: ProductType;
  cost_price: number;
  sale_price: number;
  stock_quantity: number;
  min_stock_alert: number;
  unit: string;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface InventoryMovement {
  id: string;
  tenant_id: string;
  product_id: string;
  movement_type: InventoryMovementType;
  quantity_change: number;
  unit_cost: number | null;
  unit_price: number | null;
  sale_id: string | null;
  notes: string | null;
  created_by: string | null;
  created_at: string;
}

export interface CashRegisterSession {
  id: string;
  tenant_id: string;
  opened_by: string;
  closed_by: string | null;
  opened_at: string;
  closed_at: string | null;
  opening_balance: number;
  expected_cash: number | null;
  actual_cash: number | null;
  cash_difference: number | null;
  status: 'open' | 'closed';
  notes: string | null;
  created_at: string;
  updated_at: string;
}

export interface SaleItem {
  id: string;
  tenant_id: string;
  sale_id: string;
  item_type: 'service' | 'product';
  service_id: string | null;
  product_id: string | null;
  staff_id: string | null;
  description: string;
  quantity: number;
  unit_price: number;
  line_total: number;
  commission_amount: number;
  created_at: string;
}

export interface Payment {
  id: string;
  tenant_id: string;
  sale_id: string;
  client_id: string | null;
  cash_register_session_id: string | null;
  currency_code: string;
  amount: number;
  payment_method: PaymentMethod;
  is_debt_payment: boolean;
  reference_number: string | null;
  notes: string | null;
  paid_at: string;
  received_by: string | null;
  created_at: string;
}

export interface Sale {
  id: string;
  tenant_id: string;
  appointment_id: string | null;
  client_id: string | null;
  cash_register_session_id: string | null;
  currency_code: string;
  subtotal: number;
  discount_amount: number;
  tax_amount: number;
  total_amount: number;
  paid_amount: number;
  balance_due: number;
  status: SaleStatus;
  notes: string | null;
  created_by: string | null;
  created_at: string;
  updated_at: string;
  client?: Client | null;
  sale_items?: SaleItem[];
  payments?: Payment[];
}

export interface Expense {
  id: string;
  tenant_id: string;
  cash_register_session_id: string | null;
  currency_code: string;
  category: ExpenseCategory;
  description: string;
  amount: number;
  payment_method: PaymentMethod;
  expense_date: string;
  receipt_url: string | null;
  created_by: string | null;
  created_at: string;
  updated_at: string;
}

export interface Commission {
  id: string;
  tenant_id: string;
  staff_id: string;
  appointment_id: string | null;
  sale_id: string | null;
  sale_item_id: string | null;
  base_amount: number;
  commission_amount: number;
  status: CommissionStatus;
  earned_at: string;
  paid_at: string | null;
  expense_id: string | null;
  notes: string | null;
  created_at: string;
  staff?: { id: string; full_name: string; calendar_color: string } | null;
  sale_item?: { description: string; unit_price: number; quantity: number } | null;
}

export interface TeamInvitation {
  id: string;
  tenant_id: string;
  token: string;
  email: string;
  full_name: string;
  role: UserRole;
  phone: string | null;
  specialty: string | null;
  calendar_color: string;
  is_bookable: boolean;
  default_commission_type: CommissionType;
  default_commission_value: number;
  service_ids: string[];
  status: 'pending' | 'accepted' | 'cancelled';
  expires_at: string;
  accepted_at: string | null;
  created_at: string;
}

export const BUSINESS_TYPE_LABELS: Record<BusinessType, string> = {
  barbershop: 'Barbería',
  beauty_salon: 'Salón de Belleza',
  aesthetics: 'Centro de Estética',
  nail_studio: 'Estudio de Uñas',
  spa: 'Spa y Bienestar',
  other: 'Otro Negocio',
};

export const ROLE_LABELS: Record<UserRole, string> = {
  admin: 'Administrador',
  cashier: 'Caja / Recepción',
  staff: 'Profesional',
};

export const SUBSCRIPTION_STATUS_LABELS: Record<SubscriptionStatus, string> = {
  trialing: 'Prueba Gratuita',
  active: 'Activa',
  past_due: 'Pago Pendiente',
  suspended: 'Suspendida',
  cancelled: 'Cancelada',
};
