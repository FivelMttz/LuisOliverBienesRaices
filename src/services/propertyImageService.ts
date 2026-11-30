/**
 * propertyImageService — gestión de metadatos y URLs de imágenes.
 *
 * FASE 6, Misión 36.
 * - Lista imágenes de una propiedad ordenadas por posición.
 * - Resuelve URLs públicas a partir de `storage_path`.
 * - CRUD de metadatos (registrar, actualizar orden, marcar portada, eliminar).
 *
 * NOTA: La subida física de binarios a Supabase Storage se implementa en la
 * FASE 11. Aquí se gestionan únicamente los metadatos de la tabla.
 */
import { supabase } from './supabaseClient';
import type {
  Tables,
  TablesInsert,
  TablesUpdate,
} from '../types/database.types';
import { ServiceError } from './propertyService';
import { mapImage } from '../types/mappers';
import type { PropertyPhoto } from '../types/domain';

type ImageRow = Tables<'property_images'>;
type ImageInsert = TablesInsert<'property_images'>;
type ImageUpdate = TablesUpdate<'property_images'>;

/** Bucket por defecto en Supabase Storage. */
export const PROPERTY_IMAGES_BUCKET = 'property-images';

/**
 * Construye la URL pública de una imagen del bucket.
 * Si `storagePath` ya es una URL absoluta, se devuelve tal cual.
 */
export function getPublicImageUrl(storagePath: string): string {
  if (/^https?:\/\//i.test(storagePath)) return storagePath;
  const { data } = supabase.storage
    .from(PROPERTY_IMAGES_BUCKET)
    .getPublicUrl(storagePath);
  return data.publicUrl;
}

/** Lista las imágenes de una propiedad ordenadas por posición. */
export async function listImages(propertyId: string): Promise<ImageRow[]> {
  const { data, error } = await supabase
    .from('property_images')
    .select('*')
    .eq('property_id', propertyId)
    .order('position', { ascending: true });
  if (error) {
    throw new ServiceError('No se pudieron obtener las imágenes.', error.code, error);
  }
  return (data ?? []) as ImageRow[];
}

/** Lista imágenes mapeadas a `PropertyPhoto` (URLs resueltas). */
export async function listPhotos(propertyId: string): Promise<PropertyPhoto[]> {
  const rows = await listImages(propertyId);
  return rows.map((row) => ({
    ...mapImage(row),
    url: getPublicImageUrl(row.storage_path),
  }));
}

/** Registra los metadatos de una imagen. */
export async function addImageMetadata(payload: ImageInsert): Promise<ImageRow> {
  const { data, error } = await supabase
    .from('property_images')
    .insert(payload)
    .select('*')
    .single();
  if (error) {
    throw new ServiceError('No se pudo registrar la imagen.', error.code, error);
  }
  return data as ImageRow;
}

/** Actualiza metadatos de una imagen (orden, alt, portada). */
export async function updateImageMetadata(
  id: string,
  patch: ImageUpdate,
): Promise<ImageRow> {
  const { data, error } = await supabase
    .from('property_images')
    .update(patch)
    .eq('id', id)
    .select('*')
    .single();
  if (error) {
    throw new ServiceError('No se pudo actualizar la imagen.', error.code, error);
  }
  return data as ImageRow;
}

/**
 * Marca una imagen como portada única, desmarcando el resto de la propiedad.
 * Mantiene la restricción `uq_property_images_cover` (una portada por inmueble).
 */
export async function setCoverImage(
  propertyId: string,
  imageId: string,
): Promise<void> {
  const { error: clearError } = await supabase
    .from('property_images')
    .update({ is_cover: false })
    .eq('property_id', propertyId)
    .eq('is_cover', true);
  if (clearError) {
    throw new ServiceError('No se pudo limpiar la portada anterior.', clearError.code, clearError);
  }

  const { error } = await supabase
    .from('property_images')
    .update({ is_cover: true })
    .eq('id', imageId);
  if (error) {
    throw new ServiceError('No se pudo marcar la portada.', error.code, error);
  }
}

/** Reordena imágenes según el arreglo de ids recibido (posición 0..n). */
export async function reorderImages(
  propertyId: string,
  orderedIds: string[],
): Promise<void> {
  const updates = orderedIds.map((id, index) =>
    supabase
      .from('property_images')
      .update({ position: index })
      .eq('id', id)
      .eq('property_id', propertyId),
  );
  const results = await Promise.all(updates);
  const failed = results.find((r) => r.error);
  if (failed?.error) {
    throw new ServiceError('No se pudo reordenar la galería.', failed.error.code, failed.error);
  }
}

/** Elimina los metadatos de una imagen por id. */
export async function deleteImageMetadata(id: string): Promise<void> {
  const { error } = await supabase.from('property_images').delete().eq('id', id);
  if (error) {
    throw new ServiceError('No se pudo eliminar la imagen.', error.code, error);
  }
}
