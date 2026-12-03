/**
 * staffAdminService — administración de cuentas del equipo (staff).
 *
 * FASE 17, Misión 75.
 *
 * Reglas fundamentales:
 * - El frontend SÓLO usa la clave pública (`anon`/publishable) y el JWT del
 *   usuario autenticado. NUNCA `service_role`.
 * - Toda operación privilegiada (crear cuenta en `auth.users`, cambiar
 *   contraseña, cambiar rol/estado de otro perfil) se ejecuta en Supabase Edge
 *   Functions que validan server-side que el llamador es Dirección activa.
 * - Si Supabase no está configurado, estas funciones devuelven un resultado
 *   controlado (`ok: false`) sin lanzar, y el store mantiene el modo local.
 */
import type { UserRole } from '../types/domain';
import { getSupabase, isSupabaseConfigured } from './supabaseClient';

/** Resultado estandarizado de una operación administrativa de staff. */
export interface StaffAdminResult<T = void> {
  ok: boolean;
  /** Mensaje legible para mostrar en el panel. */
  error?: string;
  /** Código estable devuelto por la Edge Function. */
  code?: string;
  data?: T;
}

export interface CreatedStaffAccount {
  id: string;
  email: string;
  role: 'direccion' | 'asesor';
  full_name: string;
}

/** ¿Está disponible la administración remota de cuentas? */
export function isStaffAdminEnabled(): boolean {
  return isSupabaseConfigured();
}

function roleToDb(role: UserRole): 'direccion' | 'asesor' {
  return role === 'Direccion' ? 'direccion' : 'asesor';
}

/**
 * Envía una petición a una Edge Function incluyendo explícitamente el JWT del
 * usuario actual. `functions.invoke` lo adjunta automáticamente en algunas
 * versiones del SDK, pero en otras no; y el gateway de Supabase lo necesita
 * antes del POST para no cortar con 401 (y romper el preflight CORS).
 */
async function invokeFunction<T>(
  name: string,
  body: unknown,
): Promise<{ data: T | null; error: unknown | null }> {
  const sb = getSupabase();
  if (!sb) return { data: null, error: new Error('Supabase no configurado.') };

  const { data: sessionData } = await sb.auth.getSession();
  const accessToken = sessionData.session?.access_token;

  const { data, error } = await sb.functions.invoke<T>(name, {
    body: body as Record<string, unknown>,
    headers: accessToken ? { Authorization: `Bearer ${accessToken}` } : undefined,
  });

  return { data, error };
}

/**
 * Traduce el error de `functions.invoke` / de la Edge Function a un mensaje
 * legible para el panel. La Edge Function responde `{ ok:false, error, message }`.
 */
async function readError(error: unknown, fallback: string): Promise<StaffAdminResult<never>> {
  // Errores de red/sesión del SDK (p. ej. FunctionsHttpError, FunctionsFetchError).
  const ctx = (error as { context?: Response })?.context;
  if (ctx && typeof ctx.json === 'function') {
    try {
      const body = (await ctx.json()) as { error?: string; message?: string };
      return {
        ok: false,
        code: body.error,
        error: body.message ?? fallback,
      };
    } catch {
      // El cuerpo no era JSON: seguimos con el mensaje genérico.
    }
  }
  const message = error instanceof Error ? error.message : '';
  if (message.toLowerCase().includes('failed to send a request')) {
    return {
      ok: false,
      code: 'network',
      error:
        'No se pudo contactar al servidor. Verifica que la función esté desplegada y tu conexión.',
    };
  }
  return { ok: false, error: fallback };
}

/**
 * Crea una cuenta de staff (Auth + perfil) llamando a la Edge Function
 * `create-staff-user`. Sólo Dirección obtendrá éxito.
 */
export async function createStaffUserRemote(input: {
  nombre: string;
  email: string;
  rol: UserRole;
  password: string;
}): Promise<StaffAdminResult<CreatedStaffAccount>> {
  const { data, error } = await invokeFunction<{
    ok?: boolean;
    user?: CreatedStaffAccount;
    message?: string;
  }>('create-staff-user', {
    full_name: input.nombre.trim(),
    email: input.email.trim().toLowerCase(),
    password: input.password,
    role: roleToDb(input.rol),
  });

  if (error) {
    return readError(error, 'No se pudo crear la cuenta del integrante.');
  }

  const payload = data as { ok?: boolean; user?: CreatedStaffAccount; message?: string } | null;
  if (!payload?.ok || !payload.user) {
    return {
      ok: false,
      error: payload?.message ?? 'No se pudo crear la cuenta del integrante.',
    };
  }

  return { ok: true, data: payload.user };
}

/**
 * Restablece la contraseña de un integrante vía la Edge Function
 * `reset-staff-password` (auth.admin.updateUserById server-side).
 */
export async function resetStaffPasswordRemote(
  userId: string,
  newPassword: string,
): Promise<StaffAdminResult> {
  const { data, error } = await invokeFunction<{ ok?: boolean; message?: string }>(
    'reset-staff-password',
    { user_id: userId, password: newPassword },
  );

  if (error) return readError(error, 'No se pudo restablecer la contraseña.');

  const payload = data;
  if (!payload?.ok) {
    return { ok: false, error: payload?.message ?? 'No se pudo restablecer la contraseña.' };
  }
  return { ok: true };
}

/**
 * Actualiza el rol y/o el estado activo de un integrante vía la Edge Function
 * `update-staff-profile`. Devuelve el perfil actualizado.
 */
export async function updateStaffProfileRemote(input: {
  userId: string;
  rol?: UserRole;
  activo?: boolean;
}): Promise<StaffAdminResult<{ id: string; role: 'direccion' | 'asesor'; active: boolean }>> {
  const body: { user_id: string; role?: 'direccion' | 'asesor'; active?: boolean } = {
    user_id: input.userId,
  };
  if (input.rol !== undefined) body.role = roleToDb(input.rol);
  if (input.activo !== undefined) body.active = input.activo;

  const { data, error } = await invokeFunction<{
    ok?: boolean;
    message?: string;
    profile?: { id: string; role: 'direccion' | 'asesor'; active: boolean };
  }>('update-staff-profile', body);

  if (error) return readError(error, 'No se pudo actualizar el integrante.');

  const payload = data;

  if (!payload?.ok || !payload.profile) {
    return { ok: false, error: payload?.message ?? 'No se pudo actualizar el integrante.' };
  }
  return { ok: true, data: payload.profile };
}
