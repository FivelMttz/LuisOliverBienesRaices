-- =============================================================================
-- Misión 25: create_appointments
-- Agendamiento de visitas ligadas a un lead y a una propiedad, asignadas a asesor.
-- =============================================================================

create table if not exists public.appointments (
  id           uuid primary key default gen_random_uuid(),
  property_id  uuid not null references public.properties (id) on delete cascade,
  lead_id      uuid not null references public.leads (id) on delete cascade,
  agent_id     uuid references public.profiles (id) on delete set null,
  scheduled_at timestamptz not null,
  status       text not null default 'scheduled'
               check (status in ('scheduled', 'confirmed', 'completed', 'no_show', 'cancelled')),
  notes        text,
  created_at   timestamptz not null default now()
);

comment on table public.appointments is
  'Citas / visitas agendadas para un prospecto (lead) sobre una propiedad.';

-- Índices de apoyo (agenda del asesor y consultas por entidad).
create index if not exists idx_appointments_agent_scheduled
  on public.appointments (agent_id, scheduled_at);
create index if not exists idx_appointments_property on public.appointments (property_id);
create index if not exists idx_appointments_lead on public.appointments (lead_id);
create index if not exists idx_appointments_status on public.appointments (status);
