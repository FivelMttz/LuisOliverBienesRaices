-- =============================================================================
-- FASE 10 — Misión 56: Políticas RLS para Asesores (rol asesor)
-- =============================================================================
-- Reglas:
-- - Asesor puede:
--   * ver propiedades publicadas + las propias (cualquier estado);
--   * crear/editar SUS PROPIAS propiedades (agent_id = auth.uid());
--   * ver/editar property_private sólo de sus propias propiedades;
--   * gestionar imágenes de sus propiedades;
--   * ver/editar leads asignados a él (agent_id = auth.uid());
--   * gestionar sus citas (agent_id = auth.uid());
--   * registrar historial de estado de sus propiedades.
-- - Asesor NO ve PII/comisión de propiedades ajenas ni gestiona settings/equipo.
-- =============================================================================

-- ---------------------------------------------------------------------------
-- properties: SELECT (publicadas o propias) | INSERT/UPDATE (propias)
-- ---------------------------------------------------------------------------
drop policy if exists "properties_asesor_read" on public.properties;
create policy "properties_asesor_read"
  on public.properties
  for select
  to authenticated
  using (
    status = 'published'
    or agent_id = auth.uid()
    or public.is_direccion()
  );

drop policy if exists "properties_asesor_insert" on public.properties;
create policy "properties_asesor_insert"
  on public.properties
  for insert
  to authenticated
  with check (
    public.is_direccion()
    or (public.is_asesor() and agent_id = auth.uid())
  );

drop policy if exists "properties_asesor_update" on public.properties;
create policy "properties_asesor_update"
  on public.properties
  for update
  to authenticated
  using (
    public.is_direccion()
    or (public.is_asesor() and agent_id = auth.uid())
  )
  with check (
    public.is_direccion()
    or (public.is_asesor() and agent_id = auth.uid())
  );

-- ---------------------------------------------------------------------------
-- property_images: SELECT público/asesor | escritura del asesor dueño
-- ---------------------------------------------------------------------------
drop policy if exists "property_images_asesor_read" on public.property_images;
create policy "property_images_asesor_read"
  on public.property_images
  for select
  to authenticated
  using (
    public.is_direccion()
    or exists (
      select 1 from public.properties p
      where p.id = property_images.property_id
        and (p.status = 'published' or p.agent_id = auth.uid())
    )
  );

drop policy if exists "property_images_asesor_write" on public.property_images;
create policy "property_images_asesor_write"
  on public.property_images
  for all
  to authenticated
  using (
    public.is_direccion() or public.owns_property(property_id)
  )
  with check (
    public.is_direccion() or public.owns_property(property_id)
  );

-- ---------------------------------------------------------------------------
-- leads: SELECT/UPDATE de los asignados al asesor
-- ---------------------------------------------------------------------------
drop policy if exists "leads_asesor_read" on public.leads;
create policy "leads_asesor_read"
  on public.leads
  for select
  to authenticated
  using (
    public.is_direccion()
    or agent_id = auth.uid()
  );

drop policy if exists "leads_asesor_update" on public.leads;
create policy "leads_asesor_update"
  on public.leads
  for update
  to authenticated
  using (
    public.is_direccion()
    or agent_id = auth.uid()
  )
  with check (
    public.is_direccion()
    or agent_id = auth.uid()
  );

-- ---------------------------------------------------------------------------
-- appointments: gestión de las propias (agent_id = auth.uid())
-- ---------------------------------------------------------------------------
alter table public.appointments enable row level security;

drop policy if exists "appointments_asesor_all" on public.appointments;
create policy "appointments_asesor_all"
  on public.appointments
  for all
  to authenticated
  using (
    public.is_direccion()
    or agent_id = auth.uid()
  )
  with check (
    public.is_direccion()
    or agent_id = auth.uid()
  );

-- ---------------------------------------------------------------------------
-- property_status_history: SELECT/INSERT de sus propiedades (sin UPDATE/DELETE)
-- ---------------------------------------------------------------------------
alter table public.property_status_history enable row level security;

drop policy if exists "status_history_asesor_read" on public.property_status_history;
create policy "status_history_asesor_read"
  on public.property_status_history
  for select
  to authenticated
  using (
    public.is_direccion()
    or public.owns_property(property_id)
  );

drop policy if exists "status_history_asesor_insert" on public.property_status_history;
create policy "status_history_asesor_insert"
  on public.property_status_history
  for insert
  to authenticated
  with check (
    public.is_direccion()
    or public.owns_property(property_id)
  );
