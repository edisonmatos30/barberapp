import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

interface InvitePayload {
  tenant_id: string;
  email: string;
  password: string;
  full_name: string;
  role: 'admin' | 'staff' | 'cashier';
  phone?: string | null;
  specialty?: string | null;
  calendar_color?: string;
  is_bookable?: boolean;
  default_commission_type?: 'percentage' | 'fixed';
  default_commission_value?: number;
}

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  });
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  if (req.method !== 'POST') {
    return jsonResponse({ error: 'Método no permitido' }, 405);
  }

  try {
    const supabaseUrl = Deno.env.get('SUPABASE_URL') ?? '';
    const supabaseAnonKey = Deno.env.get('SUPABASE_ANON_KEY') ?? '';
    const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';

    if (!supabaseUrl || !supabaseAnonKey || !serviceRoleKey) {
      return jsonResponse({ error: 'Faltan variables de entorno de Supabase en la función.' }, 500);
    }

    const authHeader = req.headers.get('Authorization');
    if (!authHeader) {
      return jsonResponse({ error: 'Token de autorización requerido.' }, 401);
    }

    const userClient = createClient(supabaseUrl, supabaseAnonKey, {
      global: { headers: { Authorization: authHeader } },
    });

    const {
      data: { user: caller },
      error: callerError,
    } = await userClient.auth.getUser();

    if (callerError || !caller) {
      return jsonResponse({ error: 'Sesión inválida o expirada.' }, 401);
    }

    const payload = (await req.json()) as InvitePayload;
    const tenantId = payload.tenant_id;
    const email = payload.email?.trim().toLowerCase();
    const password = payload.password;
    const fullName = payload.full_name?.trim();
    const role = payload.role;

    if (!tenantId || !email || !password || !fullName || !role) {
      return jsonResponse({ error: 'Faltan campos obligatorios (tenant_id, email, password, full_name, role).' }, 400);
    }

    if (password.length < 6) {
      return jsonResponse({ error: 'La contraseña temporal debe tener al menos 6 caracteres.' }, 400);
    }

    if (!['admin', 'staff', 'cashier'].includes(role)) {
      return jsonResponse({ error: 'Rol inválido.' }, 400);
    }

    const adminClient = createClient(supabaseUrl, serviceRoleKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    });

    // Verificar si el invocador es Super Admin activo o Admin del tenant
    const [{ data: superAdminRow }, { data: callerProfile }] = await Promise.all([
      adminClient
        .from('platform_admins')
        .select('user_id')
        .eq('user_id', caller.id)
        .eq('is_active', true)
        .maybeSingle(),
      adminClient
        .from('profiles')
        .select('role, tenant_id, is_active')
        .eq('id', caller.id)
        .maybeSingle(),
    ]);

    const isSuperAdmin = Boolean(superAdminRow);
    const isTenantAdmin = Boolean(
      callerProfile &&
        callerProfile.is_active &&
        callerProfile.tenant_id === tenantId &&
        callerProfile.role === 'admin'
    );

    if (!isSuperAdmin && !isTenantAdmin) {
      return jsonResponse({ error: 'No tienes permisos para agregar usuarios a este negocio.' }, 403);
    }

    // Verificar límite de miembros del plan activo
    const [{ data: subscription }, { count: currentStaffCount }] = await Promise.all([
      adminClient
        .from('tenant_subscriptions')
        .select('status, plan:subscription_plans(max_staff, name)')
        .eq('tenant_id', tenantId)
        .maybeSingle(),
      adminClient
        .from('profiles')
        .select('id', { count: 'exact', head: true })
        .eq('tenant_id', tenantId)
        .eq('is_active', true),
    ]);

    const plan = (subscription as { plan?: { max_staff: number | null; name: string } | null } | null)?.plan;
    if (plan?.max_staff !== null && plan?.max_staff !== undefined) {
      if ((currentStaffCount ?? 0) >= plan.max_staff) {
        return jsonResponse(
          {
            error: `Tu plan (${plan.name}) permite hasta ${plan.max_staff} miembros activos. Actualiza tu plan para agregar más personal.`,
          },
          403
        );
      }
    }

    // Crear usuario en Supabase Auth sin afectar la sesión actual del admin
    const { data: createdUser, error: createUserError } = await adminClient.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
      user_metadata: { full_name: fullName },
    });

    if (createUserError || !createdUser.user) {
      const msg = createUserError?.message || 'No se pudo crear el usuario en Auth.';
      return jsonResponse(
        {
          error: msg.toLowerCase().includes('already')
            ? 'Ya existe una cuenta registrada con ese correo electrónico.'
            : msg,
        },
        400
      );
    }

    const newUserId = createdUser.user.id;
    const isBookable = payload.is_bookable ?? role === 'staff';

    // Insertar perfil operativo
    const { data: insertedProfile, error: profileError } = await adminClient
      .from('profiles')
      .insert({
        id: newUserId,
        tenant_id: tenantId,
        role,
        full_name: fullName,
        email,
        phone: payload.phone?.trim() || null,
        specialty: payload.specialty?.trim() || null,
        calendar_color: payload.calendar_color || '#4F46E5',
        is_bookable: isBookable,
        default_commission_type: payload.default_commission_type || 'percentage',
        default_commission_value: Number(payload.default_commission_value ?? 0),
        is_active: true,
      })
      .select('*')
      .single();

    if (profileError) {
      // Rollback del usuario Auth si falló el perfil
      await adminClient.auth.admin.deleteUser(newUserId);
      return jsonResponse({ error: profileError.message }, 400);
    }

    // Inicializar horario semanal del profesional copiando business_hours del negocio
    if (isBookable) {
      const { data: businessHours } = await adminClient
        .from('business_hours')
        .select('day_of_week, is_closed, open_time, close_time, break_start, break_end')
        .eq('tenant_id', tenantId);

      if (businessHours && businessHours.length > 0) {
        const staffSchedules = businessHours.map((bh) => ({
          tenant_id: tenantId,
          staff_id: newUserId,
          day_of_week: bh.day_of_week,
          is_working: !bh.is_closed,
          start_time: bh.is_closed ? null : bh.open_time,
          end_time: bh.is_closed ? null : bh.close_time,
          break_start: bh.is_closed ? null : bh.break_start,
          break_end: bh.is_closed ? null : bh.break_end,
        }));
        await adminClient.from('staff_schedules').insert(staffSchedules);
      }
    }

    return jsonResponse({ profile: insertedProfile }, 200);
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Error interno en invite-team-member.';
    return jsonResponse({ error: message }, 500);
  }
});
