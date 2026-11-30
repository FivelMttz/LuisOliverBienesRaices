-- =============================================================================
-- Misión 23: create_property_images
-- Galería de imágenes (metadatos + ruta a Supabase Storage).
-- Índice por propiedad y orden por posición; portada única por propiedad.
-- =============================================================================

create table if not exists public.property_images (
  id           uuid primary key default gen_random_uuid(),
  property_id  uuid not null references public.properties (id) on delete cascade,
  storage_path text not null unique,
  alt_text     text,
  position     smallint not null default 0 check (position >= 0),
  is_cover     boolean not null default false,
  created_at   timestamptz not null default now()
);

comment on table public.property_images is
  'Metadatos de imágenes de galería; los binarios viven en Supabase Storage.';

-- Índice por propiedad + orden por posición (galería ordenada).
create index if not exists idx_property_images_property_position
  on public.property_images (property_id, position);

-- Portada única por propiedad (índice único parcial).
create unique index if not exists uq_property_images_cover
  on public.property_images (property_id)
  where is_cover = true;
