import type {
  AppointmentStatus,
  BookingSettings,
  BusinessHour,
  BusinessType,
} from '@/services/supabase/types';

export interface PublicTenantInfo {
  id: string;
  name: string;
  slug: string;
  business_type: BusinessType;
  logo_url: string | null;
  phone: string | null;
  whatsapp_number: string | null;
  address: string | null;
  timezone: string;
  currency_code: string;
  currency_symbol: string;
  locale: string;
  booking_settings: BookingSettings;
}

export interface PublicCategory {
  id: string;
  name: string;
  sort_order: number;
}

export interface PublicService {
  id: string;
  category_id: string | null;
  name: string;
  description: string | null;
  price: number;
  duration_minutes: number;
}

export interface PublicStaffMember {
  id: string;
  full_name: string;
  avatar_url: string | null;
  specialty: string | null;
  calendar_color: string;
  service_ids: string[];
}

export interface PublicCatalogResponse {
  unavailable: boolean;
  reason?: string;
  tenant_name?: string;
  tenant?: PublicTenantInfo;
  categories?: PublicCategory[];
  services?: PublicService[];
  staff?: PublicStaffMember[];
  business_hours?: BusinessHour[];
}

export interface AvailableSlot {
  slot_start: string;
  slot_end: string;
  available_staff_ids: string[];
}

export interface BookingConfirmationResult {
  appointment_id: string;
  status: AppointmentStatus;
  start_at: string;
  end_at: string;
  total_amount: number;
  staff_id: string;
}
