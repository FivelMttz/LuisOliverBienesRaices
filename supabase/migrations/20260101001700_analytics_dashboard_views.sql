-- =============================================================================
-- FASE 13 — Misión 67: Vistas agregadas para el Tablero de Indicadores
-- =============================================================================
-- Vistas de sólo lectura (security_invoker = true) para que respeten las
-- políticas RLS de `analytics_events` (lectura staff). Alimentan las métricas
-- del panel administrativo sin exponer filas crudas a anon.
-- =============================================================================

-- 1) Conteo diario por tipo de evento (últimos usos del tablero).
create or replace view public.analytics_daily_summary
with (security_invoker = true)
as
select
  date_trunc('day', created_at)::date as day,
  event_type,
  count(*)::bigint as total
from public.analytics_events
group by 1, 2;

comment on view public.analytics_daily_summary is
  'Conteo diario de eventos de analítica por tipo (Tablero de Indicadores).';

-- 2) Totales por tipo de evento (tarjetas KPI del tablero).
create or replace view public.analytics_totals_by_type
with (security_invoker = true)
as
select
  event_type,
  count(*)::bigint as total
from public.analytics_events
group by event_type;

comment on view public.analytics_totals_by_type is
  'Total acumulado por tipo de evento de analítica.';

-- 3) Engagement por propiedad (vistas/favoritos/clics por inmueble).
create or replace view public.property_engagement
with (security_invoker = true)
as
select
  property_id,
  count(*) filter (where event_type = 'property_view')::bigint as views,
  count(*) filter (where event_type = 'favorite')::bigint as favorites,
  count(*) filter (where event_type = 'whatsapp_click')::bigint as whatsapp_clicks,
  count(*) filter (where event_type = 'call_click')::bigint as call_clicks,
  count(*)::bigint as total_events
from public.analytics_events
where property_id is not null
group by property_id;

comment on view public.property_engagement is
  'Métricas de interacción agregadas por propiedad (vistas, favoritos, clics).';

-- 4) Conversión: leads por día (desde leads, para cruzar con visitas).
create or replace view public.leads_daily_summary
with (security_invoker = true)
as
select
  date_trunc('day', created_at)::date as day,
  count(*)::bigint as total
from public.leads
group by 1;

comment on view public.leads_daily_summary is
  'Conteo diario de leads captados (conversión del embudo).';
