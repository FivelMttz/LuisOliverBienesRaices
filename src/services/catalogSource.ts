/**
 * catalogSource — fuente de datos del catálogo público.
 *
 * FASE 7, Misión 42.
 *
 * Encapsula la obtención del catálogo público desde PostgreSQL (vía
 * `propertyService`) consumiendo SÓLO propiedades con `status = 'published'`.
 * Si Supabase no está configurado o la consulta falla, degrada con gracia para
 * que el resto de la app siga funcionando (fallback lo aplica el store).
 *
 * No altera la UI: entrega `PublicProperty[]` que ya consumen los componentes.
 */
import type { PublicProperty } from '../types/domain';
import { listPublishedProperties } from './propertyService';
import { isSupabaseConfigured } from './supabaseClient';

/**
 * ¿Existe configuración válida para hablar con Supabase?
 * Delegamos en el cliente centralizado (una sola fuente de verdad) para evitar
 * duplicar la lectura de variables de entorno y mantener la prohibición de
 * `service_role`.
 */
export function isSupabaseCatalogEnabled(): boolean {
  return isSupabaseConfigured();
}

export interface CatalogFetchResult {
  data: PublicProperty[];
  source: 'supabase' | 'fallback';
  /** Presente cuando hubo error al consultar Supabase. */
  error?: string;
}

/**
 * Obtiene TODO el catálogo publicado desde Supabase, paginando internamente
 * para no depender de un único `range`. Devuelve sólo inmuebles publicados.
 */
export async function fetchPublicCatalog(
  pageSize = 100,
): Promise<CatalogFetchResult> {
  if (!isSupabaseCatalogEnabled()) {
    return { data: [], source: 'fallback', error: 'Supabase no configurado.' };
  }

  try {
    const all: PublicProperty[] = [];
    let page = 1;
    // Tope defensivo para evitar bucles infinitos.
    for (let guard = 0; guard < 50; guard += 1) {
      const result = await listPublishedProperties({}, { page, pageSize });
      all.push(...result.data);
      if (!result.hasMore) break;
      page += 1;
    }
    return { data: all, source: 'supabase' };
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Error desconocido al cargar el catálogo.';
    return { data: [], source: 'fallback', error: message };
  }
}

