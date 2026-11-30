/**
 * Cliente centralizado de Supabase.
 *
 * Reglas fundamentales:
 * - SOLO se usan claves públicas (URL + publishable/anon key) expuestas al cliente.
 * - NUNCA se usa `service_role` ni credenciales administrativas en el frontend.
 *
 * IMPORT-SAFE (corrección previa a FASE 9):
 * - Este módulo NO lanza excepciones al importarse, aunque falten las variables
 *   de entorno. Así la aplicación arranca siempre y degrada a modo local.
 * - Si falta configuración, el cliente real es `null` y la capa de servicios
 *   (que ya consulta `isSupabaseConfigured()` antes de usarlo) se mantiene en
 *   modo local. Cualquier acceso accidental lanza un error claro y explicativo.
 *
 * Variables requeridas (build-time vía Vite):
 *   - VITE_SUPABASE_URL
 *   - VITE_SUPABASE_PUBLISHABLE_KEY
 */
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '../types/database.types';

const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const SUPABASE_PUBLISHABLE_KEY = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string | undefined;

/** Error lanzado cuando se intenta usar el cliente sin configuración válida. */
export class SupabaseConfigError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'SupabaseConfigError';
  }
}

/**
 * ¿Están presentes y con formato mínimo las variables de entorno?
 * NO valida contra red; sólo verifica que existan y que la clave no sea
 * `service_role`.
 */
export function isSupabaseConfigured(): boolean {
  const hasUrl = Boolean(SUPABASE_URL && SUPABASE_URL.trim().length > 0);
  const hasKey = Boolean(
    SUPABASE_PUBLISHABLE_KEY && SUPABASE_PUBLISHABLE_KEY.trim().length > 0,
  );
  if (!hasUrl || !hasKey) return false;
  // Prohibición: una clave service_role en el frontend invalida la configuración.
  if (SUPABASE_PUBLISHABLE_KEY!.includes('service_role')) return false;
  return true;
}

/** Devuelve la lista de variables faltantes (para mensajes de diagnóstico). */
export function missingSupabaseEnv(): string[] {
  const missing: string[] = [];
  if (!SUPABASE_URL || SUPABASE_URL.trim().length === 0) missing.push('VITE_SUPABASE_URL');
  if (!SUPABASE_PUBLISHABLE_KEY || SUPABASE_PUBLISHABLE_KEY.trim().length === 0) {
    missing.push('VITE_SUPABASE_PUBLISHABLE_KEY');
  }
  return missing;
}

/**
 * Crea la instancia real del cliente o devuelve `null` si no hay configuración.
 * No lanza: la detección de service_role también degrada a `null` (con aviso).
 */
function buildClient(): SupabaseClient<Database> | null {
  if (!isSupabaseConfigured()) {
    if (SUPABASE_PUBLISHABLE_KEY && SUPABASE_PUBLISHABLE_KEY.includes('service_role')) {
      // Defensa explícita: nunca exponer credenciales administrativas.
      // eslint-disable-next-line no-console
      console.error(
        '[supabaseClient] Se detectó una clave con privilegios service_role. ' +
          'Está prohibido exponer credenciales administrativas en el cliente; ' +
          'el cliente Supabase permanecerá desactivado.',
      );
    }
    return null;
  }

  return createClient<Database>(SUPABASE_URL!.trim(), SUPABASE_PUBLISHABLE_KEY!.trim(), {
    auth: {
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: true,
    },
  });
}

let cached: SupabaseClient<Database> | null | undefined;

/** Obtiene (y memoiza) el cliente Supabase, o `null` si no está configurado. */
export function getSupabase(): SupabaseClient<Database> | null {
  if (cached === undefined) {
    cached = buildClient();
  }
  return cached;
}

/**
 * Proxy compatible con `supabase.from(...)`: expone el cliente real cuando está
 * disponible, y si no, lanza `SupabaseConfigError` SÓLO al usarse. Esto mantiene
 * `import { supabase }` sin cambios en los servicios y evita el crash al importar.
 */
function makeLazyProxy(): SupabaseClient<Database> {
  return new Proxy({} as SupabaseClient<Database>, {
    get(_target, prop) {
      const client = getSupabase();
      if (!client) {
        const missing = missingSupabaseEnv();
        throw new SupabaseConfigError(
          '[supabaseClient] Supabase no está configurado. ' +
            (missing.length > 0
              ? `Faltan variables: ${missing.join(', ')}. `
              : 'La configuración es inválida. ') +
            'Define VITE_SUPABASE_URL y VITE_SUPABASE_PUBLISHABLE_KEY en tu .env. ' +
            'NUNCA uses service_role en el frontend.',
        );
      }
      const value = Reflect.get(client as object, prop, client);
      return typeof value === 'function' ? value.bind(client) : value;
    },
  });
}

/**
 * Cliente Supabase para toda la app.
 * - Si hay configuración válida: cliente real tipado con `Database`.
 * - Si no: proxy que lanza `SupabaseConfigError` únicamente al accederse.
 * En ningún caso lanza excepción al importar el módulo.
 */
export const supabase: SupabaseClient<Database> = makeLazyProxy();

export default supabase;
