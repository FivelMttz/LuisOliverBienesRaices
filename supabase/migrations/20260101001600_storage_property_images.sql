-- =============================================================================
-- FASE 11 — Misión 60: Bucket de Storage `property-images` y políticas
-- =============================================================================
-- - Crea el bucket público `property-images` (lectura pública de binarios).
-- - Políticas sobre `storage.objects`:
--   * anon/authenticated: SELECT de objetos del bucket (lectura pública).
--   * authenticated (staff): INSERT/UPDATE/DELETE sólo dentro de `property-images`.
--   * (El control fino de "quién sube a qué propiedad" se refuerza en la app y
--     por la ruta `properties/<property_id>/<archivo>`; el bucket es público en
--     lectura, escritura sólo staff autenticado.)
--
-- NOTA: `storage.objects` ya tiene RLS habilitado por Supabase; aquí sólo se
-- añaden políticas acotadas al bucket `property-images`.
-- =============================================================================

-- Crea el bucket si no existe (idempotente). Público para lectura de imágenes.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'property-images',
  'property-images',
  true,
  8388608, -- 8 MB por archivo
  array['image/jpeg', 'image/png', 'image/webp', 'image/avif']
)
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

-- Lectura pública de objetos del bucket.
drop policy if exists "property_images_bucket_public_read" on storage.objects;
create policy "property_images_bucket_public_read"
  on storage.objects
  for select
  to anon, authenticated
  using (bucket_id = 'property-images');

-- Escritura (subida) sólo para staff autenticado.
drop policy if exists "property_images_bucket_staff_insert" on storage.objects;
create policy "property_images_bucket_staff_insert"
  on storage.objects
  for insert
  to authenticated
  with check (bucket_id = 'property-images' and public.is_staff());

-- Actualización (reemplazo) sólo para staff autenticado.
drop policy if exists "property_images_bucket_staff_update" on storage.objects;
create policy "property_images_bucket_staff_update"
  on storage.objects
  for update
  to authenticated
  using (bucket_id = 'property-images' and public.is_staff())
  with check (bucket_id = 'property-images' and public.is_staff());

-- Eliminación sólo para staff autenticado.
drop policy if exists "property_images_bucket_staff_delete" on storage.objects;
create policy "property_images_bucket_staff_delete"
  on storage.objects
  for delete
  to authenticated
  using (bucket_id = 'property-images' and public.is_staff());
