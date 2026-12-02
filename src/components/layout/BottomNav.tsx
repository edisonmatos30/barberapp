import { NavLink } from 'react-router-dom';
import { useAuth } from '@/features/auth/context/AuthContext';
import { getBottomNav } from './navConfig';
import { cn } from '@/utils/cn';

export function BottomNav() {
  const { effectiveRole } = useAuth();
  const items = getBottomNav(effectiveRole);

  if (items.length === 0) return null;

  return (
    <nav
      aria-label="Navegación móvil"
      className="pb-safe fixed inset-x-0 bottom-0 z-30 border-t border-slate-200 bg-white/95 backdrop-blur-md dark:border-slate-800 dark:bg-slate-900/95 md:hidden"
    >
      <div className="flex h-16 items-center justify-around px-1">
        {items.map((item) => {
          const Icon = item.icon;
          const isRoot = item.to === '/app' || item.to === '/super-admin';
          return (
            <NavLink
              key={item.to}
              to={item.to}
              end={isRoot}
              className={({ isActive }) =>
                cn(
                  'flex min-w-[56px] flex-col items-center justify-center gap-1 rounded-xl px-2 py-1.5 text-[11px] font-medium transition-colors',
                  isActive
                    ? 'text-brand-600 dark:text-brand-400'
                    : 'text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
                )
              }
            >
              <Icon className="h-5 w-5" />
              <span className="truncate">{item.label}</span>
            </NavLink>
          );
        })}
      </div>
    </nav>
  );
}
