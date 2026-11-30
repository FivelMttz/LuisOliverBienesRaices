-- =============================================================================
-- Misión 24: create_leads
-- Prospectos entrantes con restricciones de estados y relaciones a
-- propiedades / asesores.
-- =============================================================================

create table if not exists public.leads (
  id          uuid primary key default gen_random_uuid(),
  property_id uuid references public.properties (id) on delete set null,
  agent_id    uuid references public.profiles (id) on delete set null,
  name        text not null check (length(trim(name)) >= 2),
  email       text check (email is null or email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  phone       text not null check (phone ~ '^\+?[0-9 ()\-]{7,20}$'),
  message     text,
  source      text not null default 'web'
              check (source in ('web', 'whatsapp', 'phone', 'referral', 'social', 'other')),
  status      text not null default 'new'
              check (status in ('new', 'contacted', 'appointment', 'qualified', 'closed', 'discarded')),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

comment on table public.leads is
  'Prospectos / solicitudes entrantes con ciclo de vida y asignación a asesor.';

-- Trigger de updated_at.
drop trigger if exists trg_leads_set_updated_at on public.leads;
create trigger trg_leads_set_updated_at
  before update on public.leads
  for each row execute function public.set_updated_at();

-- Índices de apoyo (bandeja / asignación).
create index if not exists idx_leads_status on public.leads (status);
create index if not exists idx_leads_agent on public.leads (agent_id);
create index if not exists idx_leads_property on public.leads (property_id);
create index if not exists idx_leads_created_at on public.leads (created_at desc);
