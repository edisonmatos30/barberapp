import { useState, type FormEvent } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { CheckCircle2, MailCheck, Scissors } from 'lucide-react';
import { supabase } from '@/services/supabase/client';
import {
  BUSINESS_TYPE_LABELS,
  ROLE_LABELS,
  type BusinessType,
  type UserRole,
} from '@/services/supabase/types';
import { useAuth } from '../context/AuthContext';
import { Card, CardContent } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Spinner } from '@/components/ui/Spinner';
import { ThemeToggle } from '@/components/layout/ThemeToggle';

interface InvitationInfo {
  id: string;
  tenant_name: string;
  business_type: BusinessType;
  full_name: string;
  email: string;
  role: UserRole;
  status: 'pending' | 'accepted' | 'cancelled';
  expires_at: string;
  is_expired: boolean;
}

const PENDING_INVITE_KEY = 'pending_invitation_token';

export function AcceptInvitationPage() {
  const { token } = useParams<{ token: string }>();
  const { session, refreshAuth } = useAuth();
  const navigate = useNavigate();

  const [mode, setMode] = useState<'signup' | 'signin'>('signup');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [needsEmailConfirm, setNeedsEmailConfirm] = useState(false);

  const { data: info, isLoading } = useQuery({
    queryKey: ['team-invitation', token],
    enabled: Boolean(token),
    queryFn: async () => {
      const { data, error: err } = await supabase.rpc('get_team_invitation_info', {
        p_token: token,
      });
      if (err) throw err;
      return (data as InvitationInfo | null) ?? null;
    },
  });

  const acceptNow = async () => {
    if (!token) return;
    const { error: accErr } = await supabase.rpc('accept_team_invitation', {
      p_token: token,
    });
    if (accErr) throw accErr;
    try {
      localStorage.removeItem(PENDING_INVITE_KEY);
    } catch {
      // Ignore
    }
    await refreshAuth();
    navigate('/app', { replace: true });
  };

  const handleAlreadySignedInAccept = async () => {
    setError(null);
    setSubmitting(true);
    try {
      await acceptNow();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo aceptar la invitación.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleAuthAndAccept = async (e: FormEvent) => {
    e.preventDefault();
    if (!info || !token) return;
    setError(null);

    if (password.length < 6) {
      setError('La contraseña debe tener al menos 6 caracteres.');
      return;
    }

    setSubmitting(true);
    try {
      if (mode === 'signup') {
        const { data, error: signUpErr } = await supabase.auth.signUp({
          email: info.email,
          password,
          options: {
            data: { full_name: info.full_name },
          },
        });
        if (signUpErr) throw signUpErr;

        if (!data.session) {
          try {
            localStorage.setItem(PENDING_INVITE_KEY, token);
          } catch {
            // Ignore
          }
          setNeedsEmailConfirm(true);
          return;
        }
      } else {
        const { error: signInErr } = await supabase.auth.signInWithPassword({
          email: info.email,
          password,
        });
        if (signInErr) throw signInErr;
      }

      await acceptNow();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'No se pudo completar el acceso.';
      if (msg.toLowerCase().includes('already registered')) {
        setMode('signin');
        setError('Este correo ya tiene una cuenta. Ingresa tu contraseña para iniciar sesión.');
      } else {
        setError(msg);
      }
    } finally {
      setSubmitting(false);
    }
  };

  if (isLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 dark:bg-slate-950">
        <Spinner size="lg" className="text-brand-600" />
      </div>
    );
  }

  if (!info) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 p-4 dark:bg-slate-950">
        <Card className="w-full max-w-md text-center">
          <CardContent className="space-y-4 p-6">
            <h1 className="text-xl font-bold text-slate-900 dark:text-white">
              Invitación no encontrada
            </h1>
            <p className="text-sm text-slate-500 dark:text-slate-400">
              Verifica el enlace o solicita una nueva invitación al administrador del negocio.
            </p>
            <Link to="/login">
              <Button variant="outline">Ir a Iniciar Sesión</Button>
            </Link>
          </CardContent>
        </Card>
      </div>
    );
  }

  if (info.status !== 'pending' || info.is_expired) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 p-4 dark:bg-slate-950">
        <Card className="w-full max-w-md text-center">
          <CardContent className="space-y-4 p-6">
            <h1 className="text-xl font-bold text-slate-900 dark:text-white">
              {info.status === 'accepted'
                ? 'Esta invitación ya fue aceptada'
                : info.status === 'cancelled'
                  ? 'Invitación cancelada'
                  : 'Invitación expirada'}
            </h1>
            <p className="text-sm text-slate-500 dark:text-slate-400">
              {info.status === 'accepted'
                ? 'Ya puedes iniciar sesión con tu correo y contraseña.'
                : 'Solicita un nuevo enlace al administrador de tu negocio.'}
            </p>
            <Link to="/login">
              <Button className="w-full">Ir a Iniciar Sesión</Button>
            </Link>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="flex min-h-screen flex-col justify-center bg-slate-50 p-4 dark:bg-slate-950">
      <div className="absolute right-4 top-4">
        <ThemeToggle />
      </div>

      <div className="mx-auto w-full max-w-md space-y-6">
        <div className="text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-brand-600 text-white shadow-md">
            <Scissors className="h-6 w-6" />
          </div>
          <h1 className="mt-4 text-2xl font-bold text-slate-900 dark:text-white">
            Te invitaron a {info.tenant_name}
          </h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            {BUSINESS_TYPE_LABELS[info.business_type]} · Rol:{' '}
            <Badge variant="brand" className="ml-1">
              {ROLE_LABELS[info.role]}
            </Badge>
          </p>
        </div>

        <Card>
          <CardContent className="space-y-4 p-6">
            {error && (
              <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm text-rose-700 dark:border-rose-900/50 dark:bg-rose-950/50 dark:text-rose-300">
                {error}
              </div>
            )}

            {needsEmailConfirm ? (
              <div className="space-y-4 text-center">
                <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-emerald-50 text-emerald-600">
                  <MailCheck className="h-6 w-6" />
                </div>
                <h2 className="text-lg font-semibold text-slate-900 dark:text-white">
                  Confirma tu correo
                </h2>
                <p className="text-sm text-slate-600 dark:text-slate-400">
                  Enviamos un enlace a <strong>{info.email}</strong>. Cuando lo confirmes e inicies sesión, entrarás automáticamente al equipo de <strong>{info.tenant_name}</strong>.
                </p>
                <Link to="/login" className="block">
                  <Button variant="outline" className="w-full">
                    Ir a Iniciar Sesión
                  </Button>
                </Link>
              </div>
            ) : session ? (
              <div className="space-y-4 text-center">
                <p className="text-sm text-slate-600 dark:text-slate-300">
                  Sesión iniciada como <strong>{session.user.email}</strong>. Haz clic abajo para unirte como <strong>{ROLE_LABELS[info.role]}</strong>.
                </p>
                <Button
                  className="w-full"
                  size="lg"
                  loading={submitting}
                  onClick={() => void handleAlreadySignedInAccept()}
                >
                  <CheckCircle2 className="h-4 w-4" />
                  Aceptar invitación y entrar
                </Button>
              </div>
            ) : (
              <form onSubmit={handleAuthAndAccept} className="space-y-4">
                <div className="rounded-xl bg-slate-50 p-3 text-xs text-slate-600 dark:bg-slate-800/60 dark:text-slate-300">
                  <p>
                    <strong>Colaborador:</strong> {info.full_name}
                  </p>
                  <p>
                    <strong>Correo:</strong> {info.email}
                  </p>
                </div>

                <Input
                  label={
                    mode === 'signup'
                      ? 'Crea tu contraseña de acceso'
                      : 'Ingresa tu contraseña'
                  }
                  type="password"
                  required
                  minLength={6}
                  placeholder="Mínimo 6 caracteres"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                />

                <Button type="submit" className="w-full" size="lg" loading={submitting}>
                  {mode === 'signup' ? 'Crear cuenta y entrar' : 'Iniciar sesión y aceptar'}
                </Button>

                <button
                  type="button"
                  onClick={() => setMode((m) => (m === 'signup' ? 'signin' : 'signup'))}
                  className="block w-full text-center text-xs font-medium text-brand-600 hover:underline dark:text-brand-400"
                >
                  {mode === 'signup'
                    ? '¿Ya tenías cuenta registrada? Inicia sesión'
                    : '¿Es tu primera vez? Crear contraseña nueva'}
                </button>
              </form>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
