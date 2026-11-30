/**
 * authService — flujos de autenticación con Supabase Auth.
 *
 * FASE 9, Misión 51.
 *
 * Reglas:
 * - Sólo se usan flujos públicos del cliente Supabase (signInWithPassword,
 *   signOut, getUser, onAuthStateChange). NUNCA se usa `service_role`.
 * - Todas las funciones son import-safe: si Supabase no está configurado
 *   devuelven un resultado controlado (no lanzan al importar ni rompen la app).
 * - Tras autenticar, se resuelve el perfil de negocio en `public.profiles`
 *   (rol, activo) mediante `profileService`.
 */
import type { Session, User, AuthChangeEvent } from '@supabase/supabase-js';
import { getSupabase, isSupabaseConfigured } from './supabaseClient';
import { getProfile, createProfile } from './profileService';
import type { ProfileRow } from './profileService';
import type { UserRole } from '../types/domain';

/** Resultado estandarizado de una operación de autenticación. */
export interface AuthResult {
  ok: boolean;
  error?: string;
  user?: User;
  session?: Session | null;
  profile?: ProfileRow | null;
}

/** ¿Está disponible la autenticación real de Supabase? */
export function isAuthEnabled(): boolean {
  return isSupabaseConfigured();
}

/** Traduce el rol de la BD (`direccion`/`asesor`) al rol de dominio. */
export function dbRoleToDomain(role: ProfileRow['role']): UserRole {
  return role === 'direccion' ? 'Direccion' : 'Asesor';
}

/**
 * Inicia sesión con email y contraseña usando Supabase Auth.
 * Lanza un error controlado si el servicio no está configurado.
 */
export async function signInWithPassword(email: string, password: string): Promise<AuthResult> {
  const sb = getSupabase();
  if (!sb) {
    return { ok: false, error: 'La autenticación no está configurada.' };
  }

  const { data, error } = await sb.auth.signInWithPassword({
    email: email.trim().toLowerCase(),
    password,
  });

  if (error) {
    return { ok: false, error: mapAuthError(error.message) };
  }

  const profile = await resolveProfile(data.user);

  // Si la cuenta existe en Auth pero está desactivada, cerramos sesión.
  if (profile && profile.active === false) {
    await sb.auth.signOut();
    return {
      ok: false,
      error: 'Esta cuenta ha sido desactivada por Dirección. Contacta a Luis u Oliver.',
    };
  }

  return { ok: true, user: data.user ?? undefined, session: data.session, profile };
}

/** Cierra la sesión activa. */
export async function signOut(): Promise<AuthResult> {
  const sb = getSupabase();
  if (!sb) return { ok: true }; // sin Supabase no hay sesión que cerrar
  const { error } = await sb.auth.signOut();
  if (error) return { ok: false, error: error.message };
  return { ok: true };
}

/** Obtiene el usuario actual desde el servidor (valida el JWT). */
export async function getUser(): Promise<User | null> {
  const sb = getSupabase();
  if (!sb) return null;
  const { data, error } = await sb.auth.getUser();
  if (error) return null;
  return data.user ?? null;
}

/** Obtiene la sesión actual (puede venir de caché del cliente). */
export async function getSession(): Promise<Session | null> {
  const sb = getSupabase();
  if (!sb) return null;
  const { data, error } = await sb.auth.getSession();
  if (error) return null;
  return data.session ?? null;
}

/**
 * Suscribe un callback a los cambios de estado de autenticación.
 * Devuelve la función para desuscribirse. No-op si no hay configuración.
 */
export function onAuthStateChange(
  callback: (event: AuthChangeEvent, session: Session | null) => void,
): { unsubscribe: () => void } {
  const sb = getSupabase();
  if (!sb) {
    return { unsubscribe: () => undefined };
  }
  const { data } = sb.auth.onAuthStateChange((event, session) => {
    // Importante: evitamos trabajo async pesado dentro del callback de Supabase.
    callback(event, session);
  });
  return { unsubscribe: () => data.subscription.unsubscribe() };
}

/**
 * Resuelve el perfil de negocio (`profiles`) para un usuario de Auth.
 * Si el perfil no existe (p. ej. primera cuenta de Dirección creada desde
 * el Dashboard), lo crea con rol `direccion` como provisión segura inicial.
 */
export async function resolveProfile(user: User | null | undefined): Promise<ProfileRow | null> {
  if (!user) return null;
  try {
    const existing = await getProfile(user.id);
    if (existing) return existing;
    // Aprovisionamiento mínimo: perfil activo con rol Asesor por defecto.
    // La promoción a Dirección se realiza por procedimiento seguro (M54).
    const created = await createProfile({
      id: user.id,
      full_name:
        (user.user_metadata?.full_name as string | undefined)?.trim() ||
        user.email?.split('@')[0] ||
        'Usuario',
      email: user.email ?? '',
      role: 'asesor',
      active: true,
    });
    return created;
  } catch {
    // Sin permiso o error de red: no bloqueamos la sesión de Auth.
    return null;
  }
}

/** Mensajes de error amigables para el login. */
function mapAuthError(message: string): string {
  const lower = message.toLowerCase();
  if (lower.includes('invalid login credentials')) return 'Credenciales inválidas.';
  if (lower.includes('email not confirmed')) return 'El correo aún no ha sido confirmado.';
  if (lower.includes('too many requests')) return 'Demasiados intentos. Espera un momento.';
  return 'No se pudo iniciar sesión. Intenta nuevamente.';
}
