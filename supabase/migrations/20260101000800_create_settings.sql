-- =============================================================================
-- Misión 27 (parte 1): create_settings
-- Configuración clave-valor del negocio (reemplaza SiteConfig + OFFICIAL_CONTACTS).
-- =============================================================================

create table if not exists public.settings (
  id         uuid primary key default gen_random_uuid(),
  key        text not null unique check (key ~ '^[a-z0-9_]+$'),
  value      jsonb not null,
  updated_at timestamptz not null default now()
);

comment on table public.settings is
  'Configuración clave-valor editable por Dirección (lectura pública).';

-- Trigger de updated_at.
drop trigger if exists trg_settings_set_updated_at on public.settings;
create trigger trg_settings_set_updated_at
  before update on public.settings
  for each row execute function public.set_updated_at();
