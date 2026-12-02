import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { RouterProvider } from 'react-router-dom';
import { ThemeProvider } from '@/hooks/useTheme';
import { AuthProvider } from '@/features/auth/context/AuthContext';
import { isSupabaseConfigured } from '@/services/supabase/client';
import { EnvSetupNotice } from '@/components/shared/EnvSetupNotice';
import { router } from './router';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 60_000,
      retry: 1,
      refetchOnWindowFocus: false,
    },
  },
});

export function App() {
  return (
    <ThemeProvider>
      {!isSupabaseConfigured ? (
        <EnvSetupNotice />
      ) : (
        <QueryClientProvider client={queryClient}>
          <AuthProvider>
            <RouterProvider router={router} />
          </AuthProvider>
        </QueryClientProvider>
      )}
    </ThemeProvider>
  );
}
