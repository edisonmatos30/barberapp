import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/services/supabase/client';
import type { Appointment, Client, Profile, Service } from '@/services/supabase/types';
import { getQueryRangeForView, type CalendarViewMode } from '@/utils/dates';

export function useCalendarAppointments({
  tenantId,
  view,
  anchorDate,
  staffFilterId,
  lockedStaffId,
}: {
  tenantId: string | undefined;
  view: CalendarViewMode;
  anchorDate: Date;
  staffFilterId: string;
  lockedStaffId: string | null;
}) {
  const { startIso, endIso } = getQueryRangeForView(view, anchorDate);
  const effectiveStaffFilter = lockedStaffId || (staffFilterId !== 'all' ? staffFilterId : null);

  return useQuery({
    queryKey: [
      'calendar',
      'appointments',
      tenantId,
      view,
      startIso,
      endIso,
      effectiveStaffFilter || 'all',
    ],
    enabled: Boolean(tenantId),
    queryFn: async () => {
      let query = supabase
        .from('appointments')
        .select(
          '*, client:clients(*), staff:profiles!appointments_staff_id_fkey(*), appointment_services(*)'
        )
        .eq('tenant_id', tenantId!)
        .gte('start_at', startIso)
        .lte('start_at', endIso)
        .order('start_at', { ascending: true });

      if (effectiveStaffFilter) {
        query = query.eq('staff_id', effectiveStaffFilter);
      }

      const { data, error } = await query;
      if (error) throw error;
      return (data as unknown as Appointment[]) || [];
    },
  });
}

export function useCalendarResources(tenantId: string | undefined) {
  return useQuery({
    queryKey: ['calendar', 'resources', tenantId],
    enabled: Boolean(tenantId),
    queryFn: async () => {
      const [staffRes, servicesRes, clientsRes] = await Promise.all([
        supabase
          .from('profiles')
          .select('*')
          .eq('tenant_id', tenantId!)
          .eq('is_active', true)
          .eq('is_bookable', true)
          .order('full_name', { ascending: true }),
        supabase
          .from('services')
          .select('*')
          .eq('tenant_id', tenantId!)
          .eq('is_active', true)
          .order('name', { ascending: true }),
        supabase
          .from('clients')
          .select('*')
          .eq('tenant_id', tenantId!)
          .eq('is_active', true)
          .order('full_name', { ascending: true }),
      ]);

      if (staffRes.error) throw staffRes.error;
      if (servicesRes.error) throw servicesRes.error;
      if (clientsRes.error) throw clientsRes.error;

      return {
        staff: (staffRes.data as Profile[]) || [],
        services: (servicesRes.data as Service[]) || [],
        clients: (clientsRes.data as Client[]) || [],
      };
    },
  });
}
