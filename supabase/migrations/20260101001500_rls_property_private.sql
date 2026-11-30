-- =============================================================================
-- FASE 10 — Misión 58: Protección estricta de property_private
-- =============================================================================
-- Reglas (PII del propietario, dirección exacta, comisión, exclusividad):
-- - anon: SIN ACCESO (ni SELECT). Garantiza que la PII nunca llegue al público.
-- - asesor: SELECT/UPDATE sólo de sus propias propiedades. Sin INSERT/DELETE
--   (la creación/eliminación del dato privado la controla Dirección).
-- - direccion: ALL (control total administrativo).
--
-- NOTA: los datos privados están aislados de `properties`, de modo que incluso
-- si fallara una política de `properties`, la PII NO se filtra por esa tabla.
-- =============================================================================

alter table public.property_private enable row level security;

-- Limpieza defensiva: ninguna política debe otorgar acceso a anon.
drop policy if exists "property_private_anon_read" on public.property_private;

-- Asesor: lectura de la PII de sus propios inmuebles.
drop policy if exists "property_private_asesor_read" on public.property_private;
create policy "property_private_asesor_read"
  on public.property_private
  for select
  to authenticated
  using (
    public.is_direccion()
    or public.owns_property(property_id)
  );

-- Asesor: actualización de la PII de sus propios inmuebles.
drop policy if exists "property_private_asesor_update" on public.property_private;
create policy "property_private_asesor_update"
  on public.property_private
  for update
  to authenticated
  using (
    public.is_direccion()
    or public.owns_property(property_id)
  )
  with check (
    public.is_direccion()
    or public.owns_property(property_id)
  );

-- Dirección: control total (INSERT/UPDATE/DELETE/SELECT).
drop policy if exists "property_private_direccion_all" on public.property_private;
create policy "property_private_direccion_all"
  on public.property_private
  for all
  to authenticated
  using (public.is_direccion())
  with check (public.is_direccion());
