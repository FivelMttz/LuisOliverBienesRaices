-- =============================================================================
-- Misión 20: create_profiles
-- Extiende auth.users con datos de negocio (nombre, rol, activación).
-- =============================================================================

create table if not exists public.profiles (
  id          uuid primary key references auth.users (id) on delete cascade,
  full_name   text not null check (length(trim(full_name)) >= 2),
  email       text not null unique
              check (email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  role        text not null default 'asesor'
              check (role in ('direccion', 'asesor')),
  active      boolean not null default true,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

comment on table public.profiles is
  'Perfiles internos (staff) vinculados 1:1 a auth.users. Base del RBAC.';

-- Trigger de updated_at.
drop trigger if exists trg_profiles_set_updated_at on public.profiles;
create trigger trg_profiles_set_updated_at
  before update on public.profiles
  for each row execute function public.set_updated_at();

-- Índices de apoyo para filtros de equipo.
create index if not exists idx_profiles_role on public.profiles (role);
create index if not exists idx_profiles_active on public.profiles (active);
