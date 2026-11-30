/**
 * settingsService — configuración clave-valor del negocio.
 *
 * FASE 6, Misión 41.
 * Reemplaza `SiteConfig` / `OFFICIAL_CONTACTS` del modelo en localStorage.
 */
import { supabase } from './supabaseClient';
import type {
  Tables,
  TablesInsert,
  TableRowSettings,
  Json,
} from '../types/database.types';
import { ServiceError } from './propertyService';

type SettingsRow = Tables<'settings'>;
type SettingsInsert = TablesInsert<'settings'>;

/** Lista todas las configuraciones como filas. */
export async function listSettings(): Promise<SettingsRow[]> {
  const { data, error } = await supabase
    .from('settings')
    .select('*')
    .order('key', { ascending: true });
  if (error) {
    throw new ServiceError('No se pudo obtener la configuración.', error.code, error);
  }
  return (data ?? []) as SettingsRow[];
}

/** Lista todas las configuraciones como registro `clave → valor`. */
export async function getSettingsRecord(): Promise<Record<string, Json>> {
  const rows = await listSettings();
  return rows.reduce<Record<string, Json>>((acc, row) => {
    acc[row.key] = row.value;
    return acc;
  }, {});
}

/** Obtiene el valor de una clave de configuración. */
export async function getSetting<T = Json>(key: string): Promise<T | null> {
  const { data, error } = await supabase
    .from('settings')
    .select('value')
    .eq('key', key)
    .maybeSingle();
  if (error) {
    throw new ServiceError('No se pudo obtener la configuración.', error.code, error);
  }
  if (!data) return null;
  return (data as Pick<TableRowSettings, 'value'>).value as T;
}

/**
 * Crea o actualiza (upsert) una configuración por clave.
 * Usa el `key` único como `onConflict`.
 */
export async function upsertSetting(
  key: string,
  value: Json,
): Promise<SettingsRow> {
  const payload: SettingsInsert = { key, value };
  const { data, error } = await supabase
    .from('settings')
    .upsert(payload, { onConflict: 'key' })
    .select('*')
    .single();
  if (error) {
    throw new ServiceError('No se pudo guardar la configuración.', error.code, error);
  }
  return data as SettingsRow;
}

/** Actualiza varias configuraciones de una sola vez. */
export async function upsertManySettings(
  entries: Record<string, Json>,
): Promise<SettingsRow[]> {
  const payload: SettingsInsert[] = Object.entries(entries).map(([key, value]) => ({
    key,
    value,
  }));
  const { data, error } = await supabase
    .from('settings')
    .upsert(payload, { onConflict: 'key' })
    .select('*');
  if (error) {
    throw new ServiceError('No se pudo guardar la configuración.', error.code, error);
  }
  return (data ?? []) as SettingsRow[];
}

/** Elimina una configuración por clave. */
export async function deleteSetting(key: string): Promise<void> {
  const { error } = await supabase.from('settings').delete().eq('key', key);
  if (error) {
    throw new ServiceError('No se pudo eliminar la configuración.', error.code, error);
  }
}
