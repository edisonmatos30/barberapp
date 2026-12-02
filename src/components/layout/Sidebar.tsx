import { useState } from 'react';
import { NavLink } from 'react-router-dom';
import { ChevronLeft, ChevronRight, LogOut, Scissors, ShieldCheck } from 'lucide-react';
import { useAuth } from '@/features/auth/context/AuthContext';
import { getSidebarNav } from './navConfig';
import { cn } from '@/utils/cn';
import { ROLE_LABELS } from '@/services/supabase/types';

export function Sidebar() {
  const [collapsed, setCollapsed] = useState(false);
  const { activeTenant, effectiveRole, profile, platformAdmin, isSupportMode, signOut } = useAuth();

  const items = getSidebarNav(effectiveRole);
  const isSuperAdminView = effectiveRole === 'super_admin';

  const brandName = isSuperAdminView
    ? 'AgendaPro SaaS'
    : activeTenant?.name || 'Mi Negocio';

  const userName = platformAdmin?.full_name || profile?.full_name || 'Usuario';
  const roleLabel = isSuperAdminView
    ? 'Super Admin'
    : isSupportMode
      ? 'Soporte (Admin)'
      : profile?.role
        ? ROLE_LABELS[profile.role]
        : '';

  return (
    <aside
      className={cn(
        'hidden md:flex md:flex-col md:shrink-0 border-r border-slate-200 bg-white transition-all duration-200 dark:border-slate-800 dark:bg-slate-900',
        collapsed ? 'md:w-20' : 'md:w-64'
      )}
    >
      {/* Header */}
      <div className="flex h-16 items-center justify-between border-b border-slate-100 px-4 dark:border-slate-800">
        <div className={cn('flex items-center gap-2.5 overflow-hidden', collapsed && 'justify-center')}>
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-brand-600 text-white">
            {isSuperAdminView ? (
              <ShieldCheck className="h-5 w-5" />
            ) : (
              <Scissors className="h-5 w-5" />
            )}
          </div>
          {!collapsed && (
            <div className="min-w-0">
              <p className="truncate text-sm font-bold text-slate-900 dark:text-white">
                {brandName}
              </p>
              <p className="truncate text-[11px] text-slate-500 dark:text-slate-400">
                {roleLabel}
              </p>
            </div>
          )}
        </div>
        <button
          type="button"
          onClick={() => setCollapsed((prev) => !prev)}
          aria-label={collapsed ? 'Expandir menú' : 'Colapsar menú'}
          className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
        >
          {collapsed ? <ChevronRight className="h-4 w-4" /> : <ChevronLeft className="h-4 w-4" />}
        </button>
      </div>

      {/* Navigation */}
      <nav className="flex-1 space-y-1 overflow-y-auto p-3">
        {items.map((item) => {
          const Icon = item.icon;
          const isRoot = item.to === '/app' || item.to === '/super-admin';
          return (
            <NavLink
              key={item.to}
              to={item.to}
              end={isRoot}
              title={collapsed ? item.label : undefined}
              className={({ isActive }) =>
                cn(
                  'flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-colors',
                  collapsed && 'justify-center px-2',
                  isActive
                    ? 'bg-brand-50 text-brand-700 dark:bg-brand-950/60 dark:text-brand-300'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800/80 dark:hover:text-slate-100'
                )
              }
            >
              <Icon className="h-5 w-5 shrink-0" />
              {!collapsed && <span className="truncate">{item.label}</span>}
            </NavLink>
          );
        })}
      </nav>

      {/* Footer user + sign out */}
      <div className="border-t border-slate-100 p-3 dark:border-slate-800">
        {!collapsed && (
          <div className="mb-2 px-2">
            <p className="truncate text-xs font-semibold text-slate-800 dark:text-slate-200">
              {userName}
            </p>
            <p className="truncate text-[11px] text-slate-500 dark:text-slate-400">
              {platformAdmin?.email || profile?.email}
            </p>
          </div>
        )}
        <button
          type="button"
          onClick={() => void signOut()}
          title={collapsed ? 'Cerrar sesión' : undefined}
          className={cn(
            'flex w-full items-center gap-3 rounded-xl px-3 py-2 text-sm font-medium text-slate-600 transition-colors hover:bg-rose-50 hover:text-rose-600 dark:text-slate-400 dark:hover:bg-rose-950/40 dark:hover:text-rose-400',
            collapsed && 'justify-center px-2'
          )}
        >
          <LogOut className="h-4 w-4 shrink-0" />
          {!collapsed && <span>Cerrar sesión</span>}
        </button>
      </div>
    </aside>
  );
}
