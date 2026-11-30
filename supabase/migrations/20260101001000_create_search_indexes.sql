-- =============================================================================
-- Misión 28: Índices de optimización de búsquedas
-- Optimiza: ciudad, precio, estado, tipo, operación y asesor, más compuesto,
-- destacadas y búsqueda textual. Alineado con docs/database-design.md §12.
-- =============================================================================

-- ---- properties: filtros individuales -------------------------------------
create index if not exists idx_properties_city       on public.properties (city);
create index if not exists idx_properties_price      on public.properties (price);
create index if not exists idx_properties_status     on public.properties (status);
create index if not exists idx_properties_agent      on public.properties (agent_id);
create index if not exists idx_properties_type_operation
  on public.properties (property_type, operation);

-- ---- properties: combinación cardinal de filtros --------------------------
create index if not exists idx_properties_filter_combo
  on public.properties (operation, property_type, city, status);

-- ---- properties: destacadas (índice parcial) ------------------------------
create index if not exists idx_properties_featured
  on public.properties (featured)
  where featured = true;

-- ---- properties: búsqueda textual (GIN, español) --------------------------
create index if not exists idx_properties_search
  on public.properties
  using gin (to_tsvector('spanish', title || ' ' || description));
