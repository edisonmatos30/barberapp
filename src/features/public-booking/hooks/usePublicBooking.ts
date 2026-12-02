import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/services/supabase/client';
import type { AvailableSlot, PublicCatalogResponse } from '../types';

export function usePublicTenantInfo(slug: string | undefined) {
  return useQuery({
    queryKey: ['public-booking', 'catalog', slug],
    enabled: Boolean(slug),
    queryFn: async () => {
      const { data, error } = await supabase.rpc('get_public_tenant_info', {
        p_slug: slug,
      });
      if (error) throw error;
      return (data as PublicCatalogResponse | null) ?? null;
    },
  });
}

export function useAvailableSlots({
  slug,
  serviceIds,
  dateKey,
  staffId,
}: {
  slug: string | undefined;
  serviceIds: string[];
  dateKey: string;
  staffId: string | null;
}) {
  return useQuery({
    queryKey: ['public-booking', 'slots', slug, serviceIds.join(','), dateKey, staffId || 'any'],
    enabled: Boolean(slug && serviceIds.length > 0 && dateKey),
    staleTime: 15_000,
    queryFn: async () => {
      const { data, error } = await supabase.rpc('get_available_slots', {
        p_tenant_slug: slug,
        p_service_ids: serviceIds,
        p_date: dateKey,
        p_staff_id: staffId,
      });
      if (error) throw error;
      return (data as AvailableSlot[]) || [];
    },
  });
}

export function formatSlotTimeInZone(iso: string, timeZone: string): string {
  const date = new Date(iso);
  try {
    return date.toLocaleTimeString('es-DO', {
      timeZone,
      hour: 'numeric',
      minute: '2-digit',
      hour12: true,
    });
  } catch {
    return date.toLocaleTimeString('es-DO', {
      hour: 'numeric',
      minute: '2-digit',
      hour12: true,
    });
  }
}

export function getSlotHourInZone(iso: string, timeZone: string): number {
  const date = new Date(iso);
  try {
    const parts = new Intl.DateTimeFormat('en-US', {
      timeZone,
      hour: 'numeric',
      hour12: false,
    }).formatToParts(date);
    const hourPart = parts.find((p) => p.type === 'hour')?.value;
    const parsed = Number(hourPart);
    return Number.isNaN(parsed) ? date.getHours() : parsed % 24;
  } catch {
    return date.getHours();
  }
}

export function formatDateInZone(iso: string, timeZone: string): string {
  const date = new Date(iso);
  try {
    return date.toLocaleDateString('es-DO', {
      timeZone,
      weekday: 'long',
      day: 'numeric',
      month: 'long',
    });
  } catch {
    return date.toLocaleDateString('es-DO', {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
    });
  }
}

export function buildGoogleCalendarUrl({
  title,
  startIso,
  endIso,
  details,
  location,
}: {
  title: string;
  startIso: string;
  endIso: string;
  details?: string;
  location?: string | null;
}): string {
  const toGCalStamp = (iso: string) =>
    new Date(iso).toISOString().replace(/[-:]/g, '').replace(/\.\d{3}Z$/, 'Z');

  const params = new URLSearchParams({
    action: 'TEMPLATE',
    text: title,
    dates: `${toGCalStamp(startIso)}/${toGCalStamp(endIso)}`,
  });
  if (details) params.set('details', details);
  if (location) params.set('location', location);

  return `https://calendar.google.com/calendar/render?${params.toString()}`;
}
