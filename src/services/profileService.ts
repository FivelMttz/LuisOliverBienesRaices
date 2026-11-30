/**
 * profileService — gestión de usuarios internos (staff) y roles.
 *
 * FASE 6, Misión 39.
 * NOTA: La creación de cuentas de autenticación se hace con Supabase Auth
 * (FASE 9). Este servicio gestiona el perfil de negocio en `public.profiles`
 * (nombre, rol, estado activo).
 */
import { supabase } from './supabaseClient';
import type {
  Tables,
  TablesInsert,
  TablesUpdate,
} from '../types/database.types';
import { ServiceError } from './propertyService';

export type ProfileRow = Tables<'profiles'>;
type ProfileInsert = TablesInsert<'profiles'>;
type ProfileUpdate = TablesUpdate<'profiles'>;

/** Lista perfiles, opcionalmente filtrados por rol/estado. */
export async function listProfiles(
  filters: { role?: ProfileRow['role']; active?: boolean } = {},
): Promise<ProfileRow[]> {
  let query = supabase.from('profiles').select('*').order('full_name', {
    ascending: true,
  });
  if (filters.role) query = query.eq('role', filters.role);
  if (typeof filters.active === 'boolean') query = query.eq('active', filters.active);

  const { data, error } = await query;
  if (error) {
    throw new ServiceError('No se pudieron obtener los usuarios.', error.code, error);
  }
  return (data ?? []) as ProfileRow[];
}

/** Obtiene un perfil por id (mismo id que auth.users). */
export async function getProfile(id: string): Promise<ProfileRow | null> {
  const { data, error } = await supabase
    .from('profiles')
    .select('*')
    .eq('id', id)
    .maybeSingle();
  if (error) {
    throw new ServiceError('No se pudo obtener el perfil.', error.code, error);
  }
  return (data as ProfileRow | null) ?? null;
}

/**
 * Crea el perfil de negocio. El `id` debe corresponder a un usuario ya creado
 * en Supabase Auth (`auth.users`).
 */
export async function createProfile(payload: ProfileInsert): Promise<ProfileRow> {
  const { data, error } = await supabase
    .from('profiles')
    .insert(payload)
    .select('*')
    .single();
  if (error) {
    throw new ServiceError('No se pudo crear el perfil.', error.code, error);
  }
  return data as ProfileRow;
}

/** Actualiza datos de perfil (nombre, email, rol). */
export async function updateProfile(
  id: string,
  patch: ProfileUpdate,
): Promise<ProfileRow> {
  const { data, error } = await supabase
    .from('profiles')
    .update(patch)
    .eq('id', id)
    .select('*')
    .single();
  if (error) {
    throw new ServiceError('No se pudo actualizar el perfil.', error.code, error);
  }
  return data as ProfileRow;
}

/** Activa o desactiva un usuario (baja lógica). */
export async function setProfileActive(
  id: string,
  active: boolean,
): Promise<ProfileRow> {
  return updateProfile(id, { active });
}

/** Cambia el rol de un usuario. */
export async function setProfileRole(
  id: string,
  role: ProfileRow['role'],
): Promise<ProfileRow> {
  return updateProfile(id, { role });
}
