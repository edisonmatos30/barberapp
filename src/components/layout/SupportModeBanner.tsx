import { ArrowLeft, Headphones } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '@/features/auth/context/AuthContext';
import { Button } from '@/components/ui/Button';

export function SupportModeBanner() {
  const { isSupportMode, activeTenant, exitSupportMode } = useAuth();
  const navigate = useNavigate();

  if (!isSupportMode || !activeTenant) return null;

  const handleExit = async () => {
    await exitSupportMode();
    navigate('/super-admin/tenants');
  };

  return (
    <div className="sticky top-0 z-40 border-b border-amber-400/50 bg-amber-400 px-3 py-2 text-slate-950 shadow-sm sm:px-6">
      <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-xs font-medium sm:text-sm">
          <Headphones className="h-4 w-4 shrink-0" />
          <span>
            <strong>Modo Soporte activo:</strong> {activeTenant.name}{' '}
            <span className="hidden opacity-75 sm:inline">(/{activeTenant.slug})</span>
          </span>
        </div>
        <Button
          size="sm"
          variant="secondary"
          onClick={handleExit}
          className="h-7 px-2.5 text-xs"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Salir al Panel Super Admin
        </Button>
      </div>
    </div>
  );
}
