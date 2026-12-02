-- ============================================================================
-- Seed inicial de Planes de Suscripción SaaS
-- ============================================================================

INSERT INTO public.subscription_plans (
  code,
  name,
  description,
  price_monthly,
  price_yearly,
  currency_code,
  max_staff,
  max_monthly_appointments,
  features,
  is_active
)
VALUES
  (
    'trial',
    'Prueba Gratuita 14 Días',
    'Acceso completo para evaluar la plataforma durante 14 días.',
    0.00,
    0.00,
    'USD',
    5,
    300,
    '{"public_booking": true, "inventory": true, "accounts_receivable": true, "whatsapp_reminders": true, "custom_branding": false}'::jsonb,
    true
  ),
  (
    'starter',
    'Plan Emprendedor',
    'Ideal para barberías o estudios independientes con hasta 3 profesionales.',
    19.00,
    190.00,
    'USD',
    3,
    400,
    '{"public_booking": true, "inventory": true, "accounts_receivable": true, "whatsapp_reminders": true, "custom_branding": false}'::jsonb,
    true
  ),
  (
    'pro',
    'Plan Pro',
    'Para salones, barberías y centros de estética en crecimiento.',
    39.00,
    390.00,
    'USD',
    12,
    NULL,
    '{"public_booking": true, "inventory": true, "accounts_receivable": true, "whatsapp_reminders": true, "custom_branding": true}'::jsonb,
    true
  ),
  (
    'enterprise',
    'Plan Multi-Staff Ilimitado',
    'Profesionales y citas ilimitadas con soporte prioritario.',
    79.00,
    790.00,
    'USD',
    NULL,
    NULL,
    '{"public_booking": true, "inventory": true, "accounts_receivable": true, "whatsapp_reminders": true, "custom_branding": true}'::jsonb,
    true
  )
ON CONFLICT (code) DO NOTHING;
