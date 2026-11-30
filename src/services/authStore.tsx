/**
 * authStore — contexto de autenticación de React.
 *
 * FASE 9, Misión 52.
 *
 * Provee un contexto ergonómico (`useAuth`) para manejo de sesiones, login,
 * logout y protección de rutas. Se apoya en `PlatformProvider`, que ya integra
 * Supabase Auth (signInWithPassword, signOut, getUser, onAuthStateChange) y
 * resuelve el `profiles` del usuario. Así se mantiene UNA sola fuente de verdad
 * y los componentes existentes no cambian.
 *
 * Modo local: si Supabase no está configurado, `isAuthenticated` refleja la
 * sesión simulada local; la app sigue siendo operable sin backend.
 */
import { createContext, useContext, ReactNode } from 'react';
import { usePlatform } from './platformStore';
import type { StaffUser } from '../types/domain';

export interface AuthContextValue {
  /** Usuario autenticado (staff) o null. */
  user: StaffUser | null;
  /** true si hay un usuario autenticado y activo. */
  isAuthenticated: boolean;
  /** true mientras se resuelve la sesión inicial. */
  isLoading: boolean;
  /** true si la autenticación real de Supabase está habilitada. */
  isSupabaseAuth: boolean;
  /** ¿El usuario autenticado tiene rol Dirección? */
  isDirector: boolean;
  /** Inicia sesión con email/contraseña. */
  signIn: (email: string, password: string) => Promise<{ ok: boolean; error?: string }>;
  /** Cierra la sesión activa. */
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

/**
 * AuthProvider: deriva el estado de auth del `PlatformProvider` y lo expone.
 * Debe anidarse DENTRO de `PlatformProvider`.
 */
export function AuthProvider({ children }: { children: ReactNode }) {
  const { currentUser, authLoading, authEnabled, login, logout } = usePlatform();

  const value: AuthContextValue = {
    user: currentUser,
    isAuthenticated: Boolean(currentUser),
    isLoading: authLoading,
    isSupabaseAuth: authEnabled,
    isDirector: currentUser?.rol === 'Direccion',
    signIn: async (email, password) => {
      const res = await login(email, password);
      return { ok: res.ok, error: res.error };
    },
    signOut: async () => {
      await logout();
    },
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
