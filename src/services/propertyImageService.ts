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

// -----------------------------------------------------------------------------
// FASE 11 — Misión 61: subida física a Storage + validación MIME/peso.
// -----------------------------------------------------------------------------

/** Tipos MIME permitidos para imágenes de propiedades. */
export const ALLOWED_IMAGE_MIME_TYPES = [
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/avif',
] as const;

/** Peso máximo por archivo (8 MB, alineado con el bucket de la Misión 60). */
export const MAX_IMAGE_SIZE_BYTES = 8 * 1024 * 1024;

export interface UploadImageOptions {
  propertyId: string;
  file: File;
  /** Posición en la galería; si se omite se usa el timestamp. */
  position?: number;
  /** Texto alternativo (accesibilidad/SEO). */
  altText?: string | null;
  /** ¿Marcar como portada? */
  isCover?: boolean;
  /** Callback de progreso (0–100) opcional. */
  onProgress?: (percent: number) => void;
}

/** Sanitiza un nombre de archivo para usarlo como segmento de ruta seguro. */
function safeFileName(name: string): string {
  const base = name.split(/[\\/]/).pop() ?? 'imagen';
  return base
    .toLowerCase()
    .replace(/[^a-z0-9._-]+/g, '-')
    .replace(/-+/g, '-')
    .slice(0, 80);
}

/**
 * Valida tipo MIME y tamaño del archivo. Lanza `ServiceError` si no cumple.
 * La validación se hace en cliente (UX) y se refuerza en el bucket (Misión 60).
 */
export function validateImageFile(file: File): void {
  if (!ALLOWED_IMAGE_MIME_TYPES.includes(file.type as (typeof ALLOWED_IMAGE_MIME_TYPES)[number])) {
    throw new ServiceError(
      `Formato no permitido (${file.type || 'desconocido'}). Usa JPG, PNG, WebP o AVIF.`,
    );
  }
  if (file.size > MAX_IMAGE_SIZE_BYTES) {
    const mb = (MAX_IMAGE_SIZE_BYTES / (1024 * 1024)).toFixed(0);
    throw new ServiceError(`La imagen supera el máximo de ${mb} MB.`);
  }
}

/**
 * Sube un archivo al bucket `property-images` bajo la ruta
 * `properties/<propertyId>/<unique>-<nombre>`. Devuelve el `storage_path`.
 */
export async function uploadPropertyImage(
  options: Omit<UploadImageOptions, 'propertyId' | 'position' | 'altText' | 'isCover'> & {
    propertyId: string;
  },
): Promise<string> {
  const { propertyId, file, onProgress } = options;
  validateImageFile(file);

  const unique = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  const path = `properties/${propertyId}/${unique}-${safeFileName(file.name)}`;

  // supabase-js no expone progreso nativo fiable aquí; notificamos 0→100 básico.
  onProgress?.(0);
  const { error } = await supabase.storage
    .from(PROPERTY_IMAGES_BUCKET)
    .upload(path, file, {
      cacheControl: '3600',
      upsert: false,
      contentType: file.type,
    });
  if (error) {
    throw new ServiceError('No se pudo subir la imagen.', error.name, error);
  }
  onProgress?.(100);
  return path;
}

/**
 * Sube la imagen al Storage y registra sus metadatos en `property_images`
 * (flujo completo del panel). Devuelve la fila de metadatos creada.
 */
export async function uploadAndRegisterImage(options: UploadImageOptions): Promise<ImageRow> {
  const { propertyId, file, position, altText, isCover, onProgress } = options;
  const storagePath = await uploadPropertyImage({ propertyId, file, onProgress });

  // Si se marca como portada, limpiamos la anterior antes de insertar.
  if (isCover) {
    await supabase
      .from('property_images')
      .update({ is_cover: false })
      .eq('property_id', propertyId)
      .eq('is_cover', true);
  }

  return addImageMetadata({
    property_id: propertyId,
    storage_path: storagePath,
    alt_text: altText ?? null,
    position: position ?? Date.now() % 32768,
    is_cover: Boolean(isCover),
  });
}

/**
 * Elimina una imagen: primero el objeto del Storage y luego los metadatos.
 * Si el objeto no existe en Storage, igual intenta borrar metadatos.
 */
export async function deletePropertyImage(id: string, storagePath: string): Promise<void> {
  if (storagePath && !/^https?:\/\//i.test(storagePath)) {
    const { error: storageError } = await supabase.storage
      .from(PROPERTY_IMAGES_BUCKET)
      .remove([storagePath]);
    if (storageError) {
      throw new ServiceError(
        'No se pudo eliminar el archivo de la imagen.',
        storageError.name,
        storageError,
      );
    }
  }
  await deleteImageMetadata(id);
}

/** Reordena la galería por lista de rutas/ids (alias semántico de la Misión 62). */
export async function reorderPhotos(propertyId: string, orderedIds: string[]): Promise<void> {
  return reorderImages(propertyId, orderedIds);
}
