-- ============================================================================
-- Migración 0004: Invitaciones de Equipo 100% SQL (sin Edge Functions)
-- y promoción rápida de Super Admin por correo desde SQL Editor
-- ============================================================================

-- 1. Tabla de invitaciones de equipo
CREATE TABLE IF NOT EXISTS public.team_invitations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  token TEXT NOT NULL UNIQUE DEFAULT encode(gen_random_bytes(16), 'hex'),
  email TEXT NOT NULL,
  full_name TEXT NOT NULL,
  role public.user_role NOT NULL DEFAULT 'staff',
  phone TEXT,
  specialty TEXT,
  calendar_color TEXT NOT NULL DEFAULT '#4F46E5',
  is_bookable BOOLEAN NOT NULL DEFAULT true,
  default_commission_type public.commission_type NOT NULL DEFAULT 'percentage',
  default_commission_value NUMERIC(12,2) NOT NULL DEFAULT 0 CHECK (default_commission_value >= 0),
  service_ids UUID[] NOT NULL DEFAULT '{}',
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'accepted', 'cancelled')),
  expires_at TIMESTAMPTZ NOT NULL DEFAULT (now() + interval '7 days'),
  invited_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  accepted_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_team_invitations_tenant_status
  ON public.team_invitations(tenant_id, status);

ALTER TABLE public.team_invitations ENABLE ROW LEVEL SECURITY;

CREATE POLICY "team_invitations_admin_or_super" ON public.team_invitations
  FOR ALL TO authenticated
  USING ((tenant_id = public.get_my_tenant_id() AND public.is_admin()) OR public.is_super_admin())
  WITH CHECK ((tenant_id = public.get_my_tenant_id() AND public.is_admin()) OR public.is_super_admin());

-- 2. RPC pública para mostrar los datos de la invitación antes de registrarse
CREATE OR REPLACE FUNCTION public.get_team_invitation_info(p_token TEXT)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_inv public.team_invitations%ROWTYPE;
  v_tenant public.tenants%ROWTYPE;
BEGIN
  SELECT * INTO v_inv
  FROM public.team_invitations
  WHERE token = trim(p_token)
  LIMIT 1;

  IF NOT FOUND THEN
    RETURN NULL;
  END IF;

  SELECT * INTO v_tenant FROM public.tenants WHERE id = v_inv.tenant_id;

  RETURN jsonb_build_object(
    'id', v_inv.id,
    'tenant_name', v_tenant.name,
    'business_type', v_tenant.business_type,
    'full_name', v_inv.full_name,
    'email', v_inv.email,
    'role', v_inv.role,
    'status', v_inv.status,
    'expires_at', v_inv.expires_at,
    'is_expired', (v_inv.expires_at <= now())
  );
END;
$$;

-- 3. RPC para aceptar la invitación con el usuario ya autenticado
CREATE OR REPLACE FUNCTION public.accept_team_invitation(p_token TEXT)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_id UUID := auth.uid();
  v_user_email TEXT;
  v_inv public.team_invitations%ROWTYPE;
  v_existing_profile public.profiles%ROWTYPE;
  v_max_staff INT;
  v_plan_name TEXT;
  v_active_count INT;
  v_service_id UUID;
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Debes iniciar sesión o crear tu contraseña para aceptar la invitación';
  END IF;

  SELECT * INTO v_inv
  FROM public.team_invitations
  WHERE token = trim(p_token)
  LIMIT 1;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Enlace de invitación no encontrado';
  END IF;

  IF v_inv.status = 'cancelled' THEN
    RAISE EXCEPTION 'Esta invitación fue cancelada por el administrador';
  END IF;

  IF v_inv.status = 'accepted' THEN
    SELECT * INTO v_existing_profile FROM public.profiles WHERE id = v_user_id;
    IF FOUND AND v_existing_profile.tenant_id = v_inv.tenant_id THEN
      RETURN jsonb_build_object(
        'success', true,
        'tenant_id', v_inv.tenant_id,
        'role', v_existing_profile.role
      );
    END IF;
    RAISE EXCEPTION 'Esta invitación ya fue utilizada';
  END IF;

  IF v_inv.expires_at <= now() THEN
    RAISE EXCEPTION 'Esta invitación ha expirado. Solicita un nuevo enlace al administrador.';
  END IF;

  SELECT * INTO v_existing_profile FROM public.profiles WHERE id = v_user_id;
  IF FOUND THEN
    IF v_existing_profile.tenant_id <> v_inv.tenant_id THEN
      RAISE EXCEPTION 'Tu cuenta ya pertenece a otro negocio en la plataforma';
    END IF;
    UPDATE public.team_invitations
    SET status = 'accepted', accepted_at = now()
    WHERE id = v_inv.id;

    RETURN jsonb_build_object(
      'success', true,
      'tenant_id', v_inv.tenant_id,
      'role', v_existing_profile.role
    );
  END IF;

  -- Validar límite de miembros del plan activo
  SELECT sp.max_staff, sp.name INTO v_max_staff, v_plan_name
  FROM public.tenant_subscriptions ts
  JOIN public.subscription_plans sp ON sp.id = ts.plan_id
  WHERE ts.tenant_id = v_inv.tenant_id
  LIMIT 1;

  IF v_max_staff IS NOT NULL THEN
    SELECT COUNT(*) INTO v_active_count
    FROM public.profiles
    WHERE tenant_id = v_inv.tenant_id AND is_active = true;

    IF v_active_count >= v_max_staff THEN
      RAISE EXCEPTION 'El negocio alcanzó el límite de % usuarios del plan %', v_max_staff, COALESCE(v_plan_name, 'actual');
    END IF;
  END IF;

  SELECT email INTO v_user_email FROM auth.users WHERE id = v_user_id;

  INSERT INTO public.profiles (
    id,
    tenant_id,
    role,
    full_name,
    email,
    phone,
    specialty,
    calendar_color,
    is_bookable,
    default_commission_type,
    default_commission_value,
    is_active
  )
  VALUES (
    v_user_id,
    v_inv.tenant_id,
    v_inv.role,
    v_inv.full_name,
    COALESCE(v_user_email, v_inv.email),
    v_inv.phone,
    v_inv.specialty,
    v_inv.calendar_color,
    v_inv.is_bookable,
    v_inv.default_commission_type,
    v_inv.default_commission_value,
    true
  );

  -- Inicializar horarios del profesional copiando los del negocio
  IF v_inv.is_bookable THEN
    INSERT INTO public.staff_schedules (
      tenant_id, staff_id, day_of_week, is_working, start_time, end_time, break_start, break_end
    )
    SELECT
      v_inv.tenant_id,
      v_user_id,
      bh.day_of_week,
      NOT bh.is_closed,
      CASE WHEN bh.is_closed THEN NULL ELSE bh.open_time END,
      CASE WHEN bh.is_closed THEN NULL ELSE bh.close_time END,
      CASE WHEN bh.is_closed THEN NULL ELSE bh.break_start END,
      CASE WHEN bh.is_closed THEN NULL ELSE bh.break_end END
    FROM public.business_hours bh
    WHERE bh.tenant_id = v_inv.tenant_id
    ON CONFLICT (tenant_id, staff_id, day_of_week) DO NOTHING;
  END IF;

  -- Asignar servicios preseleccionados en la invitación
  IF array_length(v_inv.service_ids, 1) IS NOT NULL THEN
    FOREACH v_service_id IN ARRAY v_inv.service_ids LOOP
      INSERT INTO public.staff_services (tenant_id, staff_id, service_id)
      VALUES (v_inv.tenant_id, v_user_id, v_service_id)
      ON CONFLICT (tenant_id, staff_id, service_id) DO NOTHING;
    END LOOP;
  END IF;

  UPDATE public.team_invitations
  SET status = 'accepted', accepted_at = now()
  WHERE id = v_inv.id;

  RETURN jsonb_build_object(
    'success', true,
    'tenant_id', v_inv.tenant_id,
    'role', v_inv.role
  );
END;
$$;

GRANT EXECUTE ON FUNCTION public.get_team_invitation_info(TEXT) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.accept_team_invitation(TEXT) TO authenticated;

-- 4. Helper de 1 línea para convertir cualquier correo en Super Admin desde el SQL Editor
CREATE OR REPLACE FUNCTION public.promote_super_admin_by_email(p_email TEXT)
RETURNS TEXT
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_id UUID;
  v_full_name TEXT;
  v_clean_email TEXT := lower(trim(p_email));
BEGIN
  SELECT id, COALESCE(raw_user_meta_data->>'full_name', split_part(email, '@', 1))
  INTO v_user_id, v_full_name
  FROM auth.users
  WHERE lower(email) = v_clean_email
  LIMIT 1;

  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'No existe ningún usuario registrado con el correo "%". Regístrate primero en la aplicación (/register) y vuelve a ejecutar esta línea.', v_clean_email;
  END IF;

  INSERT INTO public.platform_admins (user_id, full_name, email, is_active)
  VALUES (v_user_id, v_full_name, v_clean_email, true)
  ON CONFLICT (user_id) DO UPDATE SET
    is_active = true,
    email = EXCLUDED.email,
    full_name = EXCLUDED.full_name;

  RETURN format('Listo: %s (%s) ya es Super Admin activo.', v_full_name, v_clean_email);
END;
$$;

-- Seguridad: solo ejecutable desde el SQL Editor de Supabase (postgres / service_role)
REVOKE ALL ON FUNCTION public.promote_super_admin_by_email(TEXT) FROM PUBLIC, anon, authenticated;
