-- =============================================================================
-- Migración compartida: helpers comunes
-- FASE 3 - Prerrequisito para triggers de updated_at en todas las tablas.
-- =============================================================================

-- Extensión para gen_random_uuid() (pgcrypto). En Supabase suele ya estar activa,
-- pero lo garantizamos de forma idempotente.
create extension if not exists "pgcrypto";

-- Función reutilizable que actualiza updated_at al valor actual en cada UPDATE.
create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

comment on function public.set_updated_at() is
  'Trigger function: asigna NEW.updated_at = now() antes de cada UPDATE.';
