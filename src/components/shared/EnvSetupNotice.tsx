import { Database, Terminal } from 'lucide-react';
import { Card, CardContent } from '@/components/ui/Card';

export function EnvSetupNotice() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-50 p-4 dark:bg-slate-950">
      <Card className="w-full max-w-lg">
        <CardContent className="space-y-4 p-6">
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-brand-50 text-brand-600 dark:bg-brand-950/60 dark:text-brand-400">
            <Database className="h-6 w-6" />
          </div>
          <div>
            <h1 className="text-xl font-bold text-slate-900 dark:text-white">
              Configura tu conexión a Supabase
            </h1>
            <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
              Para iniciar la aplicación, crea un archivo <code className="rounded bg-slate-100 px-1.5 py-0.5 text-xs dark:bg-slate-800">.env</code> en la raíz del proyecto a partir de <code className="rounded bg-slate-100 px-1.5 py-0.5 text-xs dark:bg-slate-800">.env.example</code>.
            </p>
          </div>
          <div className="rounded-xl bg-slate-900 p-4 text-xs text-slate-100">
            <div className="mb-2 flex items-center gap-2 text-slate-400">
              <Terminal className="h-3.5 w-3.5" />
              <span>.env</span>
            </div>
            <pre className="overflow-x-auto leading-relaxed">
{`VITE_SUPABASE_URL=https://tu-proyecto.supabase.co
VITE_SUPABASE_ANON_KEY=tu-anon-key`}
            </pre>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Recuerda también ejecutar las migraciones en <code className="rounded bg-slate-100 px-1 py-0.5 dark:bg-slate-800">supabase/migrations/</code> dentro del SQL Editor de Supabase.
          </p>
        </CardContent>
      </Card>
    </div>
  );
}
