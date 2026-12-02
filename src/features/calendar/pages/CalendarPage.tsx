import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import {
  APPOINTMENT_STATUS_META,
  type Appointment,
  type AppointmentStatus,
} from '@/services/supabase/types';
import { useAuth } from '@/features/auth/context/AuthContext';
import { addDays, toLocalDateKey, type CalendarViewMode } from '@/utils/dates';
import { Spinner } from '@/components/ui/Spinner';
import {
  useCalendarAppointments,
  useCalendarResources,
} from '../hooks/useCalendarData';
import { CalendarHeader } from '../components/CalendarHeader';
import { MobileDayAgenda } from '../components/MobileDayAgenda';
import { DayColumnView } from '../components/DayColumnView';
import { WeekGridView } from '../components/WeekGridView';
import { MonthGridView } from '../components/MonthGridView';
import { AppointmentDetailDrawer } from '../components/AppointmentDetailDrawer';
import { AppointmentFormModal } from '../components/AppointmentFormModal';

const LEGEND_STATUSES: AppointmentStatus[] = [
  'pending',
  'confirmed',
  'in_progress',
  'completed',
  'cancelled',
  'no_show',
];

export function CalendarPage() {
  const { activeTenant, effectiveRole, profile } = useAuth();
  const queryClient = useQueryClient();
  const [searchParams, setSearchParams] = useSearchParams();

  const [view, setView] = useState<CalendarViewMode>('day');
  const [anchorDate, setAnchorDate] = useState<Date>(() => new Date());
  const [staffFilterId, setStaffFilterId] = useState<string>('all');

  const [selectedAppointment, setSelectedAppointment] = useState<Appointment | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [editingAppointment, setEditingAppointment] = useState<Appointment | null>(null);
  const [slotDefaults, setSlotDefaults] = useState<{
    dateKey?: string;
    time?: string;
    staffId?: string;
    clientId?: string;
  }>({});

  const isStaffOnly = effectiveRole === 'staff';
  const canManage = effectiveRole === 'admin' || effectiveRole === 'cashier';
  const lockedStaffId = isStaffOnly ? profile?.id ?? null : null;

  const { data: resources } = useCalendarResources(activeTenant?.id);
  const staffList = resources?.staff ?? [];
  const services = resources?.services ?? [];
  const clients = resources?.clients ?? [];

  const { data: appointments = [], isLoading } = useCalendarAppointments({
    tenantId: activeTenant?.id,
    view,
    anchorDate,
    staffFilterId,
    lockedStaffId,
  });

  // Abrir modal automáticamente si viene desde CRM (?newClientId=...)
  useEffect(() => {
    const newClientId = searchParams.get('newClientId');
    if (newClientId && canManage) {
      setEditingAppointment(null);
      setSlotDefaults({ clientId: newClientId, dateKey: toLocalDateKey(anchorDate) });
      setFormOpen(true);
      setSearchParams({}, { replace: true });
    }
  }, [searchParams, setSearchParams, canManage, anchorDate]);

  const visibleStaffColumns = useMemo(() => {
    if (lockedStaffId) {
      return staffList.filter((s) => s.id === lockedStaffId);
    }
    if (staffFilterId !== 'all') {
      return staffList.filter((s) => s.id === staffFilterId);
    }
    return staffList;
  }, [staffList, staffFilterId, lockedStaffId]);

  if (!activeTenant) return null;

  const handleNavigate = (dir: -1 | 0 | 1) => {
    if (dir === 0) {
      setAnchorDate(new Date());
      return;
    }
    if (view === 'day') {
      setAnchorDate((d) => addDays(d, dir));
    } else if (view === 'week') {
      setAnchorDate((d) => addDays(d, dir * 7));
    } else {
      setAnchorDate((d) => new Date(d.getFullYear(), d.getMonth() + dir, 1));
    }
  };

  const openNewFromSlot = (dateKey: string, time?: string, staffId?: string) => {
    if (!canManage) return;
    setEditingAppointment(null);
    setSlotDefaults({ dateKey, time, staffId });
    setFormOpen(true);
  };

  const invalidateCalendar = () => {
    void queryClient.invalidateQueries({ queryKey: ['calendar', 'appointments', activeTenant.id] });
    void queryClient.invalidateQueries({ queryKey: ['clients'] });
  };

  return (
    <div className="space-y-4">
      <CalendarHeader
        view={view}
        anchorDate={anchorDate}
        staffFilterId={staffFilterId}
        staffList={staffList}
        canManage={canManage}
        onViewChange={setView}
        onNavigate={handleNavigate}
        onStaffFilterChange={setStaffFilterId}
        onNewAppointment={() => openNewFromSlot(toLocalDateKey(anchorDate), '09:00')}
      />

      {/* Leyenda de estados */}
      <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-500 dark:text-slate-400">
        {LEGEND_STATUSES.map((st) => {
          const meta = APPOINTMENT_STATUS_META[st];
          return (
            <span key={st} className="inline-flex items-center gap-1.5">
              <span className={`h-2 w-2 rounded-full ${meta.dotClass}`} />
              {meta.label}
            </span>
          );
        })}
      </div>

      {isLoading ? (
        <div className="flex justify-center py-16">
          <Spinner size="lg" className="text-brand-600" />
        </div>
      ) : (
        <>
          {view === 'day' && (
            <>
              <MobileDayAgenda
                anchorDate={anchorDate}
                appointments={appointments}
                canManage={canManage}
                onSelectDate={setAnchorDate}
                onSelectAppointment={setSelectedAppointment}
                onNewAppointment={(dateKey) => openNewFromSlot(dateKey, '09:00')}
              />
              <DayColumnView
                anchorDate={anchorDate}
                appointments={appointments}
                staffColumns={visibleStaffColumns}
                canManage={canManage}
                onSelectAppointment={setSelectedAppointment}
                onSlotClick={(dateKey, time, staffId) => openNewFromSlot(dateKey, time, staffId)}
              />
            </>
          )}

          {view === 'week' && (
            <WeekGridView
              anchorDate={anchorDate}
              appointments={appointments}
              canManage={canManage}
              onSelectAppointment={setSelectedAppointment}
              onSlotClick={(dateKey, time) => openNewFromSlot(dateKey, time)}
            />
          )}

          {view === 'month' && (
            <MonthGridView
              anchorDate={anchorDate}
              appointments={appointments}
              onSelectDay={(date) => {
                setAnchorDate(date);
                setView('day');
              }}
              onSelectAppointment={setSelectedAppointment}
            />
          )}
        </>
      )}

      <AppointmentDetailDrawer
        appointment={selectedAppointment}
        onClose={() => setSelectedAppointment(null)}
        onEdit={(appt) => {
          setSelectedAppointment(null);
          setEditingAppointment(appt);
          setSlotDefaults({});
          setFormOpen(true);
        }}
        onMutated={invalidateCalendar}
      />

      <AppointmentFormModal
        open={formOpen}
        appointment={editingAppointment}
        defaultDateKey={slotDefaults.dateKey}
        defaultTime={slotDefaults.time}
        defaultStaffId={slotDefaults.staffId}
        defaultClientId={slotDefaults.clientId}
        staffList={staffList}
        services={services}
        clients={clients}
        onClose={() => setFormOpen(false)}
        onSaved={invalidateCalendar}
        onClientCreated={() => {
          void queryClient.invalidateQueries({ queryKey: ['calendar', 'resources', activeTenant.id] });
          void queryClient.invalidateQueries({ queryKey: ['clients', 'crm', activeTenant.id] });
        }}
      />
    </div>
  );
}
