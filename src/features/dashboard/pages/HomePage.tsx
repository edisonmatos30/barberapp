import { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Calendar,
  Check,
  Clock,
  Coins,
  Copy,
  ExternalLink,
  Package,
  Receipt,
  Scissors,
  Settings,
  Users,
  Wallet,
} from 'lucide-react';
import { useAuth } from '@/features/auth/context/AuthContext';
import {
  BUSINESS_TYPE_LABELS,
  ROLE_LABELS,
  SUBSCRIPTION_STATUS_LABELS,
} from '@/services/supabase/types';
import { Card, CardContent } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { CurrencyDisplay } from '@/components/shared/CurrencyDisplay';

export function HomePage() {
  const { activeTenant, activeSubscription, effectiveRole, profile } = useAuth();
  const [copied, setCopied] = useState(false);

  if (!activeTenant) return null;

  const bookingUrl = `${window.location.origin}/${activeTenant.slug}/reservar`;

  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(bookingUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Ignore clipboard errors
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-2xl font-bold text-slate-900 dark:text-white">
              Hola, {profile?.full_name || 'Administrador'}
            </h1>
            {effectiveRole && effectiveRole !== 'super_admin' && (
              <Badge variant="brand">{ROLE_LABELS[effectiveRole]}</Badge>
            )}
          </div>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            {activeTenant.name} · {BUSINESS_TYPE_LABELS[activeTenant.business_type]}
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <Button variant="outline" size="sm" onClick={copyLink}>
            {copied ? <Check className="h-4 w-4 text-emerald-500" /> : <Copy className="h-4 w-4" />}
            {copied ? 'Enlace copiado' : 'Copiar link de reservas'}
          </Button>
          <Link to={`/${activeTenant.slug}/reservar`} target="_blank">
            <Button size="sm">
              <ExternalLink className="h-4 w-4" />
              Ver portal público
            </Button>
          </Link>
        </div>
      </div>

      {/* Tarjetas de estado según rol */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <Card>
          <CardContent className="space-y-2 p-5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                Moneda Activa
              </span>
              <Coins className="h-4 w-4 text-brand-500" />
            </div>
            <p className="text-xl font-bold text-slate-900 dark:text-white">
              {activeTenant.currency_symbol} ({activeTenant.currency_code})
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Ejemplo: <CurrencyDisplay amount={1250} className="font-semibold" /> · {activeTenant.timezone}
            </p>
          </CardContent>
        </Card>

        {effectiveRole === 'admin' && (
          <Card>
            <CardContent className="space-y-2 p-5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                  Suscripción SaaS
                </span>
                <Badge variant="success">
                  {activeSubscription
                    ? SUBSCRIPTION_STATUS_LABELS[activeSubscription.status]
                    : 'Activa'}
                </Badge>
              </div>
              <p className="text-xl font-bold text-slate-900 dark:text-white">
                {activeSubscription?.plan?.name || 'Prueba Gratuita'}
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {activeSubscription?.current_period_end
                  ? `Vigente hasta ${new Date(activeSubscription.current_period_end).toLocaleDateString('es-DO')}`
                  : 'Listo para operar'}
              </p>
            </CardContent>
          </Card>
        )}

        <Card>
          <CardContent className="space-y-2 p-5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                Portal Público de Citas
              </span>
              <Calendar className="h-4 w-4 text-brand-500" />
            </div>
            <p className="truncate font-mono text-sm font-semibold text-slate-900 dark:text-white">
              /{activeTenant.slug}/reservar
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Comparte este enlace en Instagram o WhatsApp para reservas 24/7.
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Accesos rápidos adaptados al rol */}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        <Link to="/app/calendar">
          <Card className="transition-colors hover:border-brand-300 dark:hover:border-brand-700">
            <CardContent className="flex items-center gap-3.5 p-4">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-brand-50 text-brand-600 dark:bg-brand-950/60 dark:text-brand-400">
                <Calendar className="h-5 w-5" />
              </div>
              <div>
                <p className="text-sm font-semibold text-slate-900 dark:text-white">
                  {effectiveRole === 'staff' ? 'Mi Agenda' : 'Agenda General'}
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Citas del día, estados y recordatorios
                </p>
              </div>
            </CardContent>
          </Card>
        </Link>

        {effectiveRole === 'staff' ? (
          <Link to="/app/commissions">
            <Card className="transition-colors hover:border-brand-300 dark:hover:border-brand-700">
              <CardContent className="flex items-center gap-3.5 p-4">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600 dark:bg-emerald-950/60 dark:text-emerald-400">
                  <Wallet className="h-5 w-5" />
                </div>
                <div>
                  <p className="text-sm font-semibold text-slate-900 dark:text-white">
                    Mis Comisiones
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Resumen diario, semanal y mensual
                  </p>
                </div>
              </CardContent>
            </Card>
          </Link>
        ) : (
          <>
            <Link to="/app/pos">
              <Card className="transition-colors hover:border-brand-300 dark:hover:border-brand-700">
                <CardContent className="flex items-center gap-3.5 p-4">
                  <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600 dark:bg-emerald-950/60 dark:text-emerald-400">
                    <Receipt className="h-5 w-5" />
                  </div>
                  <div>
                    <p className="text-sm font-semibold text-slate-900 dark:text-white">
                      Caja Rápida (POS)
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Cobros, abonos y cuadre diario
                    </p>
                  </div>
                </CardContent>
              </Card>
            </Link>

            <Link to="/app/clients">
              <Card className="transition-colors hover:border-brand-300 dark:hover:border-brand-700">
                <CardContent className="flex items-center gap-3.5 p-4">
                  <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-sky-50 text-sky-600 dark:bg-sky-950/60 dark:text-sky-400">
                    <Users className="h-5 w-5" />
                  </div>
                  <div>
                    <p className="text-sm font-semibold text-slate-900 dark:text-white">
                      Clientes (CRM)
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Historial, notas y saldos pendientes
                    </p>
                  </div>
                </CardContent>
              </Card>
            </Link>
          </>
        )}

        {effectiveRole === 'admin' && (
          <>
            <Link to="/app/inventory">
              <Card className="transition-colors hover:border-brand-300 dark:hover:border-brand-700">
                <CardContent className="flex items-center gap-3.5 p-4">
                  <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-50 text-amber-600 dark:bg-amber-950/60 dark:text-amber-400">
                    <Package className="h-5 w-5" />
                  </div>
                  <div>
                    <p className="text-sm font-semibold text-slate-900 dark:text-white">
                      Inventario
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Productos de venta e insumos
                    </p>
                  </div>
                </CardContent>
              </Card>
            </Link>

            <Link to="/app/settings?tab=services">
              <Card className="transition-colors hover:border-brand-300 dark:hover:border-brand-700">
                <CardContent className="flex items-center gap-3.5 p-4">
                  <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-violet-50 text-violet-600 dark:bg-violet-950/60 dark:text-violet-400">
                    <Scissors className="h-5 w-5" />
                  </div>
                  <div>
                    <p className="text-sm font-semibold text-slate-900 dark:text-white">
                      Servicios y Precios
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Catálogo, duraciones y comisiones
                    </p>
                  </div>
                </CardContent>
              </Card>
            </Link>

            <Link to="/app/settings?tab=schedules">
              <Card className="transition-colors hover:border-brand-300 dark:hover:border-brand-700">
                <CardContent className="flex items-center gap-3.5 p-4">
                  <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600 dark:bg-indigo-950/60 dark:text-indigo-400">
                    <Clock className="h-5 w-5" />
                  </div>
                  <div>
                    <p className="text-sm font-semibold text-slate-900 dark:text-white">
                      Horarios y Equipo
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Turnos, descansos y personal
                    </p>
                  </div>
                </CardContent>
              </Card>
            </Link>

            <Link to="/app/settings">
              <Card className="transition-colors hover:border-brand-300 dark:hover:border-brand-700">
                <CardContent className="flex items-center gap-3.5 p-4">
                  <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                    <Settings className="h-5 w-5" />
                  </div>
                  <div>
                    <p className="text-sm font-semibold text-slate-900 dark:text-white">
                      Configuración y Moneda
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Editar moneda, zona horaria y perfil
                    </p>
                  </div>
                </CardContent>
              </Card>
            </Link>
          </>
        )}
      </div>
    </div>
  );
}
