import { AlertTriangle, LogOut, MessageCircle } from 'lucide-react';
import { useAuth } from '@/features/auth/context/AuthContext';
import { Button } from '@/components/ui/Button';
import { Card, CardContent } from '@/components/ui/Card';
import { SUBSCRIPTION_STATUS_LABELS } from '@/services/supabase/types';

export function SuspendedAccountPage() {
  const { activeTenant, activeSubscription, signOut } = useAuth();

  const statusLabel = activeSubscription
    ? SUBSCRIPTION_STATUS_LABELS[activeSubscription.status]
    : 'Suspendida';

  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-50 p-4 dark:bg-slate-950">
      <Card className="w-full max-w-md">
        <CardContent className="space-y-5 p-6 text-center">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-amber-50 text-amber-600 dark:bg-amber-950/60 dark:text-amber-400">
            <AlertTriangle className="h-7 w-7" />
          </div>
          <div>
            <h1 className="text-xl font-bold text-slate-900 dark:text-white">
              Suscripción {statusLabel}
            </h1>
            <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">
              El acceso para <strong>{activeTenant?.name || 'este negocio'}</strong> se encuentra temporalmente pausado. Tus datos, clientes y citas están seguros.
            </p>
          </div>
          <div className="rounded-xl bg-slate-50 p-3.5 text-xs text-slate-600 dark:bg-slate-800/60 dark:text-slate-300">
            Contacta al equipo de soporte de la plataforma para renovar o reactivar tu plan.
          </div>
          <div className="flex flex-col gap-2 sm:flex-row">
            <a
              href="https://wa.me/"
              target="_blank"
              rel="noreferrer"
              className="flex-1"
            >
              <Button variant="primary" className="w-full">
                <MessageCircle className="h-4 w-4" />
                Contactar soporte
              </Button>
            </a>
            <Button variant="outline" onClick={() => void signOut()} className="flex-1">
              <LogOut className="h-4 w-4" />
              Cerrar sesión
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
