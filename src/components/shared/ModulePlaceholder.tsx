import type { LucideIcon } from 'lucide-react';
import { Card, CardContent } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';

interface ModulePlaceholderProps {
  title: string;
  description: string;
  phase: string;
  icon: LucideIcon;
  highlights: string[];
}

export function ModulePlaceholder({
  title,
  description,
  phase,
  icon: Icon,
  highlights,
}: ModulePlaceholderProps) {
  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <Card>
        <CardContent className="p-6 sm:p-8">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
            <div className="flex items-start gap-4">
              <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-brand-50 text-brand-600 dark:bg-brand-950/60 dark:text-brand-400">
                <Icon className="h-6 w-6" />
              </div>
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h1 className="text-xl font-bold text-slate-900 dark:text-white">{title}</h1>
                  <Badge variant="brand">{phase}</Badge>
                </div>
                <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-400">{description}</p>
              </div>
            </div>
          </div>

          <div className="mt-6 rounded-xl border border-slate-200/80 bg-slate-50/70 p-4 dark:border-slate-800 dark:bg-slate-950/60">
            <p className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Capacidades listas en la base de datos para este módulo
            </p>
            <ul className="mt-3 grid gap-2 sm:grid-cols-2">
              {highlights.map((item) => (
                <li
                  key={item}
                  className="flex items-center gap-2 text-sm text-slate-700 dark:text-slate-300"
                >
                  <span className="h-1.5 w-1.5 rounded-full bg-brand-500" />
                  {item}
                </li>
              ))}
            </ul>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
