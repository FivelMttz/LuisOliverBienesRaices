/**
 * propertyService — consultas y CRUD de inmuebles.
 *
 * FASE 6, Misión 35.
 * - Lectura pública: sólo inmuebles con status = 'published' (defensa en cliente;
 *   RLS refuerza esto en la FASE 10).
 * - Consultas filtradas por operación, tipo, ciudad, precio, recámaras, baños.
 * - Búsqueda textual (title/description) vía `ilike` (compatible sin configurar
 *   la columna `tsvector`; el índice GIN se explotará en optimización posterior).
 * - Paginación por rangos.
 * - CRUD de propiedades (insert/update/delete) con manejo explícito de errores.
 */
import { supabase } from './supabaseClient';
import type {
  Tables,
  TablesInsert,
  TablesUpdate,
  TableRowPropertyImage,
  TableRowPropertyPrivate,
} from '../types/database.types';
import {
  mapPublicProperty,
  mapProperty,
} from '../types/mappers';
import type { PublicProperty, Property } from '../types/domain';

type PropertyRow = Tables<'properties'>;
type PropertyInsert = TablesInsert<'properties'>;
type PropertyUpdate = TablesUpdate<'properties'>;

/** Error de dominio unificado para la capa de servicios. */
export class ServiceError extends Error {
  constructor(
    message: string,
    public readonly code?: string,
    public readonly cause?: unknown,
  ) {
    super(message);
    this.name = 'ServiceError';
  }
}

export interface PropertyQueryFilters {
  operation?: PropertyRow['operation'];
  propertyType?: PropertyRow['property_type'];
  city?: string;
  minPrice?: number;
  maxPrice?: number;
  minBedrooms?: number;
  minBathrooms?: number;
  search?: string;
  /** Cuando es `false` (por defecto) se filtran sólo propiedades publicadas. */
  includeUnpublished?: boolean;
}

export interface PaginationParams {
  page?: number;
  pageSize?: number;
}

export interface PaginatedResult<T> {
  data: T[];
  page: number;
  pageSize: number;
  total: number;
  hasMore: boolean;
}

/**
 * Obtiene una página de propiedades con filtros y búsqueda textual.
 * Devuelve `PublicProperty[]` (proyección sanitizada) por defecto.
 */
export async function listPublishedProperties(
  filters: PropertyQueryFilters = {},
  pagination: PaginationParams = {},
): Promise<PaginatedResult<PublicProperty>> {
  const page = Math.max(1, pagination.page ?? 1);
  const pageSize = Math.min(100, Math.max(1, pagination.pageSize ?? 12));
  const from = (page - 1) * pageSize;
  const to = from + pageSize - 1;

  let query = supabase
    .from('properties')
    .select('*', { count: 'exact' })
    .order('created_at', { ascending: false })
    .range(from, to);

  if (!filters.includeUnpublished) {
    query = query.eq('status', 'published');
  }
  if (filters.operation) {
    query = query.eq('operation', filters.operation);
  }
  if (filters.propertyType) {
    query = query.eq('property_type', filters.propertyType);
  }
  if (filters.city) {
    query = query.eq('city', filters.city);
  }
  if (typeof filters.minPrice === 'number') {
    query = query.gte('price', filters.minPrice);
  }
  if (typeof filters.maxPrice === 'number') {
    query = query.lte('price', filters.maxPrice);
  }
  if (typeof filters.minBedrooms === 'number') {
    query = query.gte('bedrooms', filters.minBedrooms);
  }
  if (typeof filters.minBathrooms === 'number') {
    query = query.gte('bathrooms', filters.minBathrooms);
  }
  if (filters.search && filters.search.trim().length > 0) {
    const term = `%${filters.search.trim()}%`;
    query = query.or(`title.ilike.${term},description.ilike.${term}`);
  }

  const { data, error, count } = await query;
  if (error) {
    throw new ServiceError('No se pudieron obtener las propiedades.', error.code, error);
  }

  const rows = (data ?? []) as PropertyRow[];
  return {
    data: rows.map((row) => mapPublicProperty(row)),
    page,
    pageSize,
    total: count ?? rows.length,
    hasMore: from + rows.length < (count ?? 0),
  };
}

/**
 * Obtiene una propiedad por su `slug` (folio público) junto con imágenes y,
 * opcionalmente, datos privados si el usuario es staff autorizado.
 */
export async function getPropertyBySlug(
  slug: string,
  opts: { includePrivate?: boolean } = {},
): Promise<Property | null> {
  const { data, error } = await supabase
    .from('properties')
    .select('*')
    .eq('slug', slug)
    .maybeSingle();

  if (error) {
    throw new ServiceError('No se pudo obtener la propiedad.', error.code, error);
  }
  if (!data) return null;

  const row = data as PropertyRow;
  const [images, priv] = await Promise.all([
    fetchImages(row.id),
    opts.includePrivate ? fetchPrivate(row.id) : Promise.resolve(null),
  ]);

  return mapProperty(row, images, priv);
}

async function fetchImages(propertyId: string): Promise<TableRowPropertyImage[]> {
  const { data, error } = await supabase
    .from('property_images')
    .select('*')
    .eq('property_id', propertyId)
    .order('position', { ascending: true });
  if (error) {
    throw new ServiceError('No se pudieron obtener las imágenes.', error.code, error);
  }
  return (data ?? []) as TableRowPropertyImage[];
}

async function fetchPrivate(
  propertyId: string,
): Promise<TableRowPropertyPrivate | null> {
  const { data, error } = await supabase
    .from('property_private')
    .select('*')
    .eq('property_id', propertyId)
    .maybeSingle();
  if (error) {
    throw new ServiceError('No se pudo obtener la información privada.', error.code, error);
  }
  return (data as TableRowPropertyPrivate | null) ?? null;
}

/** Crea una propiedad. Devuelve la fila creada. */
export async function createProperty(payload: PropertyInsert): Promise<PropertyRow> {
  const { data, error } = await supabase
    .from('properties')
    .insert(payload)
    .select('*')
    .single();
  if (error) {
    throw new ServiceError('No se pudo crear la propiedad.', error.code, error);
  }
  return data as PropertyRow;
}

/** Actualiza una propiedad por id. Devuelve la fila actualizada. */
export async function updateProperty(
  id: string,
  patch: PropertyUpdate,
): Promise<PropertyRow> {
  const { data, error } = await supabase
    .from('properties')
    .update(patch)
    .eq('id', id)
    .select('*')
    .single();
  if (error) {
    throw new ServiceError('No se pudo actualizar la propiedad.', error.code, error);
  }
  return data as PropertyRow;
}

/** Elimina una propiedad por id. */
export async function deleteProperty(id: string): Promise<void> {
  const { error } = await supabase.from('properties').delete().eq('id', id);
  if (error) {
    throw new ServiceError('No se pudo eliminar la propiedad.', error.code, error);
  }
}
