-- =============================================================================
-- Misión 21: create_properties
-- Inventario público inmobiliario. Excluye datos privados (van en property_private).
-- CHECK de operaciones, tipos de inmueble y estados.
-- =============================================================================

create table if not exists public.properties (
  id                uuid primary key default gen_random_uuid(),
  title             text not null check (length(trim(title)) >= 3),
  slug              text not null unique
                    check (slug ~ '^[a-z0-9]+(?:-[a-z0-9]+)*$'),
  description       text not null,
  operation         text not null
                    check (operation in ('venta', 'renta', 'preventa')),
  property_type     text not null
                    check (property_type in ('casa', 'departamento', 'terreno', 'oficina', 'local', 'bodega')),
  price             numeric(12, 2) not null check (price >= 0),
  currency          text not null default 'MXN'
                    check (currency in ('MXN', 'USD')),
  bedrooms          smallint check (bedrooms is null or bedrooms >= 0),
  bathrooms         numeric(3, 1) check (bathrooms is null or bathrooms >= 0),
  parking_spaces    smallint check (parking_spaces is null or parking_spaces >= 0),
  construction_area numeric(10, 2) check (construction_area is null or construction_area >= 0),
  land_area         numeric(10, 2) check (land_area is null or land_area >= 0),
  city              text not null,
  state             text not null,
  neighborhood      text,
  public_address    text,
  latitude          numeric(9, 6) check (latitude is null or latitude between -90 and 90),
  longitude         numeric(9, 6) check (longitude is null or longitude between -180 and 180),
  status            text not null default 'draft'
                    check (status in ('draft', 'published', 'negotiation', 'reserved', 'sold', 'rented', 'archived')),
  featured          boolean not null default false,
  agent_id          uuid references public.profiles (id) on delete set null,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now()
);

comment on table public.properties is
  'Inventario inmobiliario público (solo status = published es visible por RLS).';

-- Trigger de updated_at.
drop trigger if exists trg_properties_set_updated_at on public.properties;
create trigger trg_properties_set_updated_at
  before update on public.properties
  for each row execute function public.set_updated_at();
