-- =============================================================================
-- FASE 10 — Misión 57: Políticas RLS para Dirección (control total)
-- =============================================================================
-- Reglas:
-- - Dirección tiene control administrativo total sobre todas las tablas de
--   negocio (propiedades, imágenes, leads, citas, historial, settings, analytics).
-- - profiles: Dirección ALL; Asesor sólo SELECT de su propio perfil.
-- - analytics_events: Dirección SELECT (para el tablero).
-- =============================================================================

-- ---------------------------------------------------------------------------
-- properties: Dirección ALL (además de las políticas de lectura del asesor)
-- ---------------------------------------------------------------------------
drop policy if exists "properties_direccion_all" on public.properties;
create policy "properties_direccion_all"
  on public.properties
  for all
  to authenticated
  using (public.is_direccion())
  with check (public.is_direccion());

-- ---------------------------------------------------------------------------
-- property_images: Dirección ALL
-- ---------------------------------------------------------------------------
drop policy if exists "property_images_direccion_all" on public.property_images;
create policy "property_images_direccion_all"
  on public.property_images
  for all
  to authenticated
  using (public.is_direccion())
  with check (public.is_direccion());

-- ---------------------------------------------------------------------------
-- leads: Dirección ALL
-- ---------------------------------------------------------------------------
drop policy if exists "leads_direccion_all" on public.leads;
create policy "leads_direccion_all"
  on public.leads
  for all
  to authenticated
  using (public.is_direccion())
  with check (public.is_direccion());

-- ---------------------------------------------------------------------------
-- appointments: Dirección ALL (consolidado con asesor vía OR en M56 no aplica;
-- esta política otorga control total independientemente del agent_id)
-- ---------------------------------------------------------------------------
drop policy if exists "appointments_direccion_all" on public.appointments;
create policy "appointments_direccion_all"
  on public.appointments
  for all
  to authenticated
  using (public.is_direccion())
  with check (public.is_direccion());

-- ---------------------------------------------------------------------------
-- property_status_history: Dirección ALL (auditoría administrable)
-- ---------------------------------------------------------------------------
drop policy if exists "status_history_direccion_all" on public.property_status_history;
create policy "status_history_direccion_all"
  on public.property_status_history
  for all
  to authenticated
  using (public.is_direccion())
  with check (public.is_direccion());

-- ---------------------------------------------------------------------------
-- settings: lectura para staff; escritura sólo Dirección
-- ---------------------------------------------------------------------------
drop policy if exists "settings_staff_read" on public.settings;
create policy "settings_staff_read"
  on public.settings
  for select
  to authenticated
  using (public.is_staff());

drop policy if exists "settings_direccion_write" on public.settings;
create policy "settings_direccion_write"
  on public.settings
  for all
  to authenticated
  using (public.is_direccion())
  with check (public.is_direccion());

-- ---------------------------------------------------------------------------
-- analytics_events: lectura para staff (tablero); sin escritura directa de
-- staff (la ingesta pública ocurre vía política anon de M55).
-- ---------------------------------------------------------------------------
drop policy if exists "analytics_staff_read" on public.analytics_events;
create policy "analytics_staff_read"
  on public.analytics_events
  for select
  to authenticated
  using (public.is_staff());

-- ---------------------------------------------------------------------------
-- profiles: Asesor SELECT propio | Dirección ALL (gestión de equipo/roles)
-- ---------------------------------------------------------------------------
alter table public.profiles enable row level security;

drop policy if exists "profiles_self_read" on public.profiles;
create policy "profiles_self_read"
  on public.profiles
  for select
  to authenticated
  using (
    id = auth.uid()
    or public.is_direccion()
  );

drop policy if exists "profiles_direccion_all" on public.profiles;
create policy "profiles_direccion_all"
  on public.profiles
  for all
  to authenticated
  using (public.is_direccion())
  with check (public.is_direccion());
