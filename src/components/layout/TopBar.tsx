import { useState } from 'react';
import { Check, Copy, LogOut, Scissors, ShieldCheck } from 'lucide-react';
import { useAuth } from '@/features/auth/context/AuthContext';
import { ThemeToggle } from './ThemeToggle';
import { Badge } from '@/components/ui/Badge';
import { ROLE_LABELS } from '@/services/supabase/types';

export function TopBar() {
  const { activeTenant, effectiveRole, profile, isSupportMode, signOut } = useAuth();
  const [copied, setCopied] = useState(false);

  const isSuperAdminView = effectiveRole === 'super_admin';

  const handleCopyBookingLink = async () => {
    if (!activeTenant) return;
    const url = `${window.location.origin}/${activeTenant.slug}/reservar`;
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard blocked
    }
  };

  return (
    <header className="sticky top-0 z-20 flex h-16 shrink-0 items-center justify-between border-b border-slate-200/80 bg-white/90 px-4 backdrop-blur-md dark:border-slate-800 dark:bg-slate-900/90 sm:px-6">
      <div className="flex min-w-0 items-center gap-2.5">
        <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-brand-600 text-white md:hidden">
          {isSuperAdminView ? (
            <ShieldCheck className="h-4 w-4" />
          ) : (
            <Scissors className="h-4 w-4" />
          )}
        </div>
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <span className="truncate text-sm font-semibold text-slate-900 dark:text-white sm:text-base">
              {isSuperAdminView ? 'Panel Super Admin' : activeTenant?.name || 'AgendaPro'}
            </span>
            {!isSuperAdminView && activeTenant && (
              <Badge variant="neutral" className="hidden sm:inline-flex">
                {activeTenant.currency_symbol} {activeTenant.currency_code}
              </Badge>
            )}
            {profile && !isSuperAdminView && !isSupportMode && (
              <Badge variant="brand" className="hidden lg:inline-flex">
                {ROLE_LABELS[profile.role]}
              </Badge>
            )}
          </div>
        </div>
      </div>

      <div className="flex items-center gap-2">
        {activeTenant && !isSuperAdminView && (
          <button
            type="button"
            onClick={handleCopyBookingLink}
            className="hidden items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700 sm:inline-flex"
          >
            {copied ? (
              <>
                <Check className="h-3.5 w-3.5 text-emerald-500" />
                <span>Link copiado</span>
              </>
            ) : (
              <>
                <Copy className="h-3.5 w-3.5" />
                <span>Copiar link de reservas</span>
              </>
            )}
          </button>
        )}
        <ThemeToggle />
        <button
          type="button"
          onClick={() => void signOut()}
          aria-label="Cerrar sesión"
          title="Cerrar sesión"
          className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-600 hover:bg-rose-50 hover:text-rose-600 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-rose-950/40 dark:hover:text-rose-400 md:hidden"
        >
          <LogOut className="h-4 w-4" />
        </button>
      </div>
    </header>
  );
}
