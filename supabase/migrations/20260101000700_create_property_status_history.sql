-- =============================================================================
-- Misión 26: create_property_status_history
-- Auditoría inmutable de cambios de estado (append-only: sin update/delete).
-- =============================================================================

create table if not exists public.property_status_history (
  id              uuid primary key default gen_random_uuid(),
  property_id     uuid not null references public.properties (id) on delete cascade,
  previous_status text
                  check (previous_status is null or previous_status in ('draft', 'published', 'negotiation', 'reserved', 'sold', 'rented', 'archived')),
  new_status      text not null
                  check (new_status in ('draft', 'published', 'negotiation', 'reserved', 'sold', 'rented', 'archived')),
  changed_by      uuid references public.profiles (id) on delete set null,
  created_at      timestamptz not null default now()
);

comment on table public.property_status_history is
  'Bitácora append-only de transiciones de estado de cada propiedad.';

-- Índice por propiedad + fecha (bitácora ordenada).
create index if not exists idx_status_history_property_created
  on public.property_status_history (property_id, created_at desc);
