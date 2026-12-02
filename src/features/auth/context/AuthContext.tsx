import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from 'react';
import type { Session, User } from '@supabase/supabase-js';
import { isSupabaseConfigured, supabase } from '@/services/supabase/client';
import type {
  PlatformAdmin,
  Profile,
  SubscriptionPlan,
  Tenant,
  TenantSubscription,
  UserRole,
} from '@/services/supabase/types';

const SUPPORT_TENANT_KEY = 'support_tenant_id';

export type EffectiveRole = UserRole | 'super_admin' | null;

interface AuthContextValue {
  session: Session | null;
  user: User | null;
  profile: Profile | null;
  platformAdmin: PlatformAdmin | null;
  isSuperAdmin: boolean;
  activeTenant: Tenant | null;
  activeSubscription: TenantSubscription | null;
  effectiveRole: EffectiveRole;
  isSupportMode: boolean;
  isSubscriptionBlocked: boolean;
  loading: boolean;
  signIn: (email: string, password: string) => Promise<void>;
  signUp: (email: string, password: string, fullName: string) => Promise<{ needsEmailConfirmation: boolean }>;
  signOut: () => Promise<void>;
  refreshAuth: () => Promise<void>;
  enterSupportMode: (tenantId: string) => Promise<void>;
  exitSupportMode: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

function readStoredSupportTenantId(): string | null {
  try {
    return sessionStorage.getItem(SUPPORT_TENANT_KEY);
  } catch {
    return null;
  }
}

function writeStoredSupportTenantId(tenantId: string | null) {
  try {
    if (tenantId) {
      sessionStorage.setItem(SUPPORT_TENANT_KEY, tenantId);
    } else {
      sessionStorage.removeItem(SUPPORT_TENANT_KEY);
    }
  } catch {
    // Ignore storage errors
  }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [platformAdmin, setPlatformAdmin] = useState<PlatformAdmin | null>(null);
  const [activeTenant, setActiveTenant] = useState<Tenant | null>(null);
  const [activeSubscription, setActiveSubscription] = useState<TenantSubscription | null>(null);
  const [supportTenantId, setSupportTenantId] = useState<string | null>(readStoredSupportTenantId);
  const [loading, setLoading] = useState<boolean>(true);

  const loadTenantAndSub = useCallback(async (tenantId: string) => {
    const [{ data: tenantData }, { data: subData }] = await Promise.all([
      supabase.from('tenants').select('*').eq('id', tenantId).maybeSingle(),
      supabase
        .from('tenant_subscriptions')
        .select('*, plan:subscription_plans(*)')
        .eq('tenant_id', tenantId)
        .maybeSingle(),
    ]);

    setActiveTenant((tenantData as Tenant | null) ?? null);
    if (subData) {
      const normalized: TenantSubscription = {
        ...(subData as TenantSubscription),
        plan: (subData as { plan?: SubscriptionPlan | null }).plan ?? null,
      };
      setActiveSubscription(normalized);
    } else {
      setActiveSubscription(null);
    }
  }, []);

  const loadUserContext = useCallback(
    async (currentSession: Session | null) => {
      if (!isSupabaseConfigured || !currentSession?.user) {
        setProfile(null);
        setPlatformAdmin(null);
        setActiveTenant(null);
        setActiveSubscription(null);
        setLoading(false);
        return;
      }

      setLoading(true);
      try {
        const uid = currentSession.user.id;
        const [{ data: adminRow }, { data: profileRow }] = await Promise.all([
          supabase
            .from('platform_admins')
            .select('*')
            .eq('user_id', uid)
            .eq('is_active', true)
            .maybeSingle(),
          supabase
            .from('profiles')
            .select('*')
            .eq('id', uid)
            .eq('is_active', true)
            .maybeSingle(),
        ]);

        let superAdmin = (adminRow as PlatformAdmin | null) ?? null;
        let userProfile = (profileRow as Profile | null) ?? null;

        // Si el usuario viene de confirmar correo tras aceptar una invitación pendiente
        if (!userProfile && !superAdmin) {
          try {
            const pendingToken = localStorage.getItem('pending_invitation_token');
            if (pendingToken) {
              const { error: accErr } = await supabase.rpc('accept_team_invitation', {
                p_token: pendingToken,
              });
              localStorage.removeItem('pending_invitation_token');
              if (!accErr) {
                const { data: newProfile } = await supabase
                  .from('profiles')
                  .select('*')
                  .eq('id', uid)
                  .eq('is_active', true)
                  .maybeSingle();
                userProfile = (newProfile as Profile | null) ?? null;
              }
            }
          } catch {
            // Ignore storage/RPC errors
          }
        }

        setPlatformAdmin(superAdmin);
        setProfile(userProfile);

        const storedSupportId = readStoredSupportTenantId();
        if (superAdmin && storedSupportId) {
          setSupportTenantId(storedSupportId);
          await loadTenantAndSub(storedSupportId);
        } else if (userProfile?.tenant_id) {
          if (storedSupportId) {
            writeStoredSupportTenantId(null);
            setSupportTenantId(null);
          }
          await loadTenantAndSub(userProfile.tenant_id);
        } else {
          setActiveTenant(null);
          setActiveSubscription(null);
        }
      } finally {
        setLoading(false);
      }
    },
    [loadTenantAndSub]
  );

  useEffect(() => {
    if (!isSupabaseConfigured) {
      setLoading(false);
      return;
    }

    let mounted = true;
    supabase.auth.getSession().then(({ data }) => {
      if (!mounted) return;
      setSession(data.session);
      setUser(data.session?.user ?? null);
      void loadUserContext(data.session);
    });

    const { data: authListener } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      setSession(nextSession);
      setUser(nextSession?.user ?? null);
      void loadUserContext(nextSession);
    });

    return () => {
      mounted = false;
      authListener.subscription.unsubscribe();
    };
  }, [loadUserContext]);

  const refreshAuth = useCallback(async () => {
    if (!isSupabaseConfigured) return;
    const { data } = await supabase.auth.getSession();
    setSession(data.session);
    setUser(data.session?.user ?? null);
    await loadUserContext(data.session);
  }, [loadUserContext]);

  const signIn = async (email: string, password: string) => {
    const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
    if (error) throw error;
  };

  const signUp = async (email: string, password: string, fullName: string) => {
    const { data, error } = await supabase.auth.signUp({
      email: email.trim(),
      password,
      options: {
        data: {
          full_name: fullName.trim(),
        },
      },
    });
    if (error) throw error;
    return {
      needsEmailConfirmation: !data.session,
    };
  };

  const signOut = async () => {
    writeStoredSupportTenantId(null);
    setSupportTenantId(null);
    await supabase.auth.signOut();
  };

  const enterSupportMode = async (tenantId: string) => {
    if (!platformAdmin) {
      throw new Error('Acceso exclusivo de Super Admin');
    }
    await supabase.rpc('log_super_admin_action', {
      p_target_tenant_id: tenantId,
      p_action: 'enter_support_mode',
      p_metadata: { source: 'super_admin_panel' },
    });
    writeStoredSupportTenantId(tenantId);
    setSupportTenantId(tenantId);
    await loadTenantAndSub(tenantId);
  };

  const exitSupportMode = async () => {
    const previousTenant = supportTenantId;
    writeStoredSupportTenantId(null);
    setSupportTenantId(null);
    if (previousTenant && platformAdmin) {
      await supabase.rpc('log_super_admin_action', {
        p_target_tenant_id: previousTenant,
        p_action: 'exit_support_mode',
        p_metadata: {},
      });
    }
    if (profile?.tenant_id) {
      await loadTenantAndSub(profile.tenant_id);
    } else {
      setActiveTenant(null);
      setActiveSubscription(null);
    }
  };

  const isSuperAdmin = Boolean(platformAdmin?.is_active);
  const isSupportMode = Boolean(isSuperAdmin && supportTenantId && activeTenant);

  const effectiveRole: EffectiveRole = isSupportMode
    ? 'admin'
    : isSuperAdmin
      ? 'super_admin'
      : profile?.role ?? null;

  const isSubscriptionBlocked = Boolean(
    activeTenant &&
      (!activeTenant.is_active ||
        (activeSubscription &&
          (activeSubscription.status === 'suspended' ||
            activeSubscription.status === 'cancelled')))
  );

  return (
    <AuthContext.Provider
      value={{
        session,
        user,
        profile,
        platformAdmin,
        isSuperAdmin,
        activeTenant,
        activeSubscription,
        effectiveRole,
        isSupportMode,
        isSubscriptionBlocked,
        loading,
        signIn,
        signUp,
        signOut,
        refreshAuth,
        enterSupportMode,
        exitSupportMode,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth debe usarse dentro de AuthProvider');
  }
  return ctx;
}
