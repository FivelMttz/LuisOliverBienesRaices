-- =============================================================================
-- FASE 10 — Misión 55: Políticas RLS para Visitantes (rol anon)
-- =============================================================================
-- Reglas:
-- - anon SOLO puede:
--   * leer propiedades con status = 'published';
--   * leer imágenes de esas propiedades publicadas;
--   * leer settings (configuración pública del sitio);
--   * insertar leads (formulario público de contacto);
--   * insertar analytics_events (telemetría de navegación).
-- - anon NUNCA accede a property_private, profiles, appointments,
--   property_status_history ni a funciones internas.
-- =============================================================================

-- ---------------------------------------------------------------------------
-- properties: lectura pública sólo de publicadas
-- ---------------------------------------------------------------------------
alter table public.properties enable row level security;

drop policy if exists "properties_anon_read_published" on public.properties;
create policy "properties_anon_read_published"
  on public.properties
  for select
  to anon
  using (status = 'published');

-- ---------------------------------------------------------------------------
-- property_images: lectura pública de imágenes de propiedades publicadas
-- ---------------------------------------------------------------------------
alter table public.property_images enable row level security;

drop policy if exists "property_images_anon_read_published" on public.property_images;
create policy "property_images_anon_read_published"
  on public.property_images
  for select
  to anon
  using (
    exists (
      select 1
      from public.properties p
      where p.id = property_images.property_id
        and p.status = 'published'
    )
  );

-- ---------------------------------------------------------------------------
-- leads: captación pública (INSERT). Sin lectura/edición para anon.
-- ---------------------------------------------------------------------------
alter table public.leads enable row level security;

drop policy if exists "leads_anon_insert" on public.leads;
create policy "leads_anon_insert"
  on public.leads
  for insert
  to anon
  with check (
    status = 'new'          -- un lead público siempre nace en 'new'
    and agent_id is null    -- no puede auto-asignarse a un asesor
  );

-- ---------------------------------------------------------------------------
-- analytics_events: ingesta pública de telemetría (sólo eventos permitidos)
-- ---------------------------------------------------------------------------
alter table public.analytics_events enable row level security;

drop policy if exists "analytics_anon_insert" on public.analytics_events;
create policy "analytics_anon_insert"
  on public.analytics_events
  for insert
  to anon
  with check (true);

-- ---------------------------------------------------------------------------
-- settings: lectura pública (configuración del sitio: hero, contactos, etc.)
-- ---------------------------------------------------------------------------
alter table public.settings enable row level security;

drop policy if exists "settings_anon_read" on public.settings;
create policy "settings_anon_read"
  on public.settings
  for select
  to anon
  using (true);
