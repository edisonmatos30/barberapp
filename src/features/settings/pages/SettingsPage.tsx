import { useSearchParams } from 'react-router-dom';
import { Clock, MessageCircle, Scissors, Settings2, Users, type LucideIcon } from 'lucide-react';
import { useAuth } from '@/features/auth/context/AuthContext';
import { GeneralCurrencyTab } from '../components/GeneralCurrencyTab';
import { ServicesManager } from '../components/ServicesManager';
import { SchedulesManager } from '../components/SchedulesManager';
import { TeamManager } from '../components/TeamManager';
import { WhatsAppTemplatesTab } from '../components/WhatsAppTemplatesTab';
import { cn } from '@/utils/cn';

type SettingsTabId = 'general' | 'services' | 'schedules' | 'team' | 'whatsapp';

const TABS: Array<{ id: SettingsTabId; label: string; icon: LucideIcon }> = [
  { id: 'general', label: 'General y Moneda', icon: Settings2 },
  { id: 'services', label: 'Servicios', icon: Scissors },
  { id: 'schedules', label: 'Horarios', icon: Clock },
  { id: 'team', label: 'Equipo y Roles', icon: Users },
  { id: 'whatsapp', label: 'WhatsApp', icon: MessageCircle },
];

export function SettingsPage() {
  const { activeTenant } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();

  if (!activeTenant) return null;

  const rawTab = searchParams.get('tab') as SettingsTabId | null;
  const activeTab: SettingsTabId = TABS.some((t) => t.id === rawTab) ? rawTab! : 'general';

  const selectTab = (tabId: SettingsTabId) => {
    setSearchParams({ tab: tabId }, { replace: true });
  };

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900 dark:text-white">
          Configuración del Negocio
        </h1>
        <p className="text-sm text-slate-500 dark:text-slate-400">
          Administra moneda, catálogo de servicios, horarios, equipo y plantillas de WhatsApp.
        </p>
      </div>

      {/* Navegación por pestañas responsive */}
      <div className="flex gap-1.5 overflow-x-auto rounded-2xl border border-slate-200 bg-white p-1.5 dark:border-slate-800 dark:bg-slate-900">
        {TABS.map((tab) => {
          const Icon = tab.icon;
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => selectTab(tab.id)}
              className={cn(
                'inline-flex shrink-0 items-center gap-2 rounded-xl px-3.5 py-2 text-sm font-medium transition-colors',
                isActive
                  ? 'bg-brand-600 text-white shadow-sm'
                  : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-white'
              )}
            >
              <Icon className="h-4 w-4" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      <div key={`${activeTenant.id}-${activeTab}`}>
        {activeTab === 'general' && <GeneralCurrencyTab />}
        {activeTab === 'services' && <ServicesManager />}
        {activeTab === 'schedules' && <SchedulesManager />}
        {activeTab === 'team' && <TeamManager />}
        {activeTab === 'whatsapp' && <WhatsAppTemplatesTab />}
      </div>
    </div>
  );
}
