-- =============================================================================
-- FASE 10 — Misión 59: Funciones auxiliares de autorización (SECURITY DEFINER)
-- =============================================================================
-- Centraliza la resolución de identidad/rol para las políticas RLS.
--
-- Reglas de seguridad:
-- - SECURITY DEFINER con `search_path = ''` (search_path controlado) evita
--   "search_path injection": todas las referencias son totalmente calificadas
--   (public.*, auth.uid()).
-- - STABLE: no mutan datos; se evalúan en el contexto de la consulta.
-- - Devuelven null/false ante usuario no autenticado.
-- - NUNCA exponen PII; sólo resuelven rol/estado desde public.profiles.
--
-- Estas funciones se usan en las políticas de M55–M58 y deben crearse antes
-- que ellas (por eso este archivo ordena antes de las políticas).
-- =============================================================================

-- Rol del usuario autenticado actual ('direccion' | 'asesor' | null).
create or replace function public.current_role()
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select p.role
  from public.profiles p
  where p.id = auth.uid()
    and p.active = true
  limit 1;
$$;

comment on function public.current_role() is
  'Rol del staff autenticado (direccion|asesor). null si no autenticado o inactivo.';

-- ¿El usuario autenticado es Dirección (y está activo)?
create or replace function public.is_direccion()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.profiles p
    where p.id = auth.uid()
      and p.role = 'direccion'
      and p.active = true
  );
$$;

comment on function public.is_direccion() is
  'true si el usuario autenticado es Dirección activa.';

-- ¿El usuario autenticado es staff activo (Dirección o Asesor)?
create or replace function public.is_staff()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.profiles p
    where p.id = auth.uid()
      and p.active = true
  );
$$;

comment on function public.is_staff() is
  'true si el usuario autenticado es staff activo (cualquier rol).';

-- ¿El usuario autenticado es Asesor activo?
create or replace function public.is_asesor()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.profiles p
    where p.id = auth.uid()
      and p.role = 'asesor'
      and p.active = true
  );
$$;

comment on function public.is_asesor() is
  'true si el usuario autenticado es Asesor activo.';

-- ¿El usuario autenticado es el asesor responsable de la propiedad dada?
create or replace function public.owns_property(p_property_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.properties pr
    where pr.id = p_property_id
      and pr.agent_id = auth.uid()
  );
$$;

comment on function public.owns_property(uuid) is
  'true si el asesor autenticado es agent_id de la propiedad indicada.';

-- ¿El usuario autenticado está asignado (agent_id) al lead dado?
create or replace function public.owns_lead(p_lead_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.leads l
    where l.id = p_lead_id
      and l.agent_id = auth.uid()
  );
$$;

comment on function public.owns_lead(uuid) is
  'true si el asesor autenticado es agent_id del lead indicado.';
