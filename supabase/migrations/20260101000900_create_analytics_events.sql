-- =============================================================================
-- Misión 27 (parte 2): create_analytics_events
-- Ingesta de eventos de navegación para el tablero de indicadores.
-- =============================================================================

create table if not exists public.analytics_events (
  id          uuid primary key default gen_random_uuid(),
  property_id uuid references public.properties (id) on delete set null,
  event_type  text not null
              check (event_type in ('site_visit', 'property_view', 'favorite', 'whatsapp_click', 'call_click', 'lead_submitted')),
  source      text,
  created_at  timestamptz not null default now()
);

comment on table public.analytics_events is
  'Eventos de navegación para agregaciones del tablero administrativo.';

-- Índices de apoyo para agregaciones por tipo y ventana temporal.
create index if not exists idx_analytics_event_type_created
  on public.analytics_events (event_type, created_at desc);
create index if not exists idx_analytics_property on public.analytics_events (property_id);
create index if not exists idx_analytics_created_at on public.analytics_events (created_at);
