import {
  Building2,
  Calendar,
  CreditCard,
  LayoutDashboard,
  Package,
  Receipt,
  Settings,
  ShieldCheck,
  TrendingUp,
  Users,
  Wallet,
  type LucideIcon,
} from 'lucide-react';
import type { EffectiveRole } from '@/features/auth/context/AuthContext';

export interface NavItem {
  label: string;
  to: string;
  icon: LucideIcon;
}

const ADMIN_NAV: NavItem[] = [
  { label: 'Inicio', to: '/app', icon: LayoutDashboard },
  { label: 'Agenda', to: '/app/calendar', icon: Calendar },
  { label: 'Caja POS', to: '/app/pos', icon: Receipt },
  { label: 'Clientes', to: '/app/clients', icon: Users },
  { label: 'Inventario', to: '/app/inventory', icon: Package },
  { label: 'Finanzas', to: '/app/finance', icon: TrendingUp },
  { label: 'Configuración', to: '/app/settings', icon: Settings },
];

const ADMIN_BOTTOM_NAV: NavItem[] = [
  { label: 'Inicio', to: '/app', icon: LayoutDashboard },
  { label: 'Agenda', to: '/app/calendar', icon: Calendar },
  { label: 'Caja', to: '/app/pos', icon: Receipt },
  { label: 'Clientes', to: '/app/clients', icon: Users },
  { label: 'Ajustes', to: '/app/settings', icon: Settings },
];

const CASHIER_NAV: NavItem[] = [
  { label: 'Inicio', to: '/app', icon: LayoutDashboard },
  { label: 'Agenda', to: '/app/calendar', icon: Calendar },
  { label: 'Caja POS', to: '/app/pos', icon: Receipt },
  { label: 'Clientes', to: '/app/clients', icon: Users },
];

const STAFF_NAV: NavItem[] = [
  { label: 'Inicio', to: '/app', icon: LayoutDashboard },
  { label: 'Mi Agenda', to: '/app/calendar', icon: Calendar },
  { label: 'Comisiones', to: '/app/commissions', icon: Wallet },
];

const SUPER_ADMIN_NAV: NavItem[] = [
  { label: 'Resumen SaaS', to: '/super-admin', icon: ShieldCheck },
  { label: 'Negocios', to: '/super-admin/tenants', icon: Building2 },
  { label: 'Planes', to: '/super-admin/plans', icon: CreditCard },
];

export function getSidebarNav(role: EffectiveRole): NavItem[] {
  switch (role) {
    case 'super_admin':
      return SUPER_ADMIN_NAV;
    case 'admin':
      return ADMIN_NAV;
    case 'cashier':
      return CASHIER_NAV;
    case 'staff':
      return STAFF_NAV;
    default:
      return [];
  }
}

export function getBottomNav(role: EffectiveRole): NavItem[] {
  switch (role) {
    case 'super_admin':
      return SUPER_ADMIN_NAV;
    case 'admin':
      return ADMIN_BOTTOM_NAV;
    case 'cashier':
      return CASHIER_NAV;
    case 'staff':
      return STAFF_NAV;
    default:
      return [];
  }
}
