import { Card, CardContent, CardHeader } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import type { SupportAuditLog } from '@/services/supabase/types';

const ACTION_LABELS: Record<string, string> = {
  enter_support_mode: 'Entró a Modo Soporte',
  exit_support_mode: 'Salió de Modo Soporte',
  update_subscription: 'Actualizó suscripción',
  record_subscription_payment: 'Registró pago SaaS',
};

export function SupportAuditTable({ logs }: { logs: SupportAuditLog[] }) {
  return (
    <Card>
      <CardHeader>
        <h2 className="text-base font-semibold text-slate-900 dark:text-white">
          Bitácora reciente de soporte y suscripciones
        </h2>
      </CardHeader>
      <CardContent className="p-0">
        {logs.length === 0 ? (
          <p className="p-6 text-center text-sm text-slate-500 dark:text-slate-400">
            Aún no hay acciones registradas en la bitácora.
          </p>
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {logs.map((log) => (
              <div
                key={log.id}
                className="flex flex-col gap-1 px-5 py-3.5 text-sm sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="space-y-0.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge variant="brand">
                      {ACTION_LABELS[log.action] || log.action}
                    </Badge>
                    {log.tenant && (
                      <span className="font-medium text-slate-900 dark:text-white">
                        {log.tenant.name}
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Por: {log.admin?.full_name || log.admin?.email || 'Super Admin'}
                  </p>
                </div>
                <span className="text-xs text-slate-400">
                  {new Date(log.created_at).toLocaleString('es-DO')}
                </span>
              </div>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
