-- =============================================================================
-- Misión 22: create_property_private
-- Datos sensibles (PII del propietario, dirección exacta, comisión).
-- Relación 1:1 protegida hacia properties mediante PK compartida.
-- =============================================================================

create table if not exists public.property_private (
  property_id           uuid primary key references public.properties (id) on delete cascade,
  exact_address         text not null,
  owner_name            text not null,
  owner_phone           text not null
                        check (owner_phone ~ '^\+?[0-9 ()\-]{7,20}$'),
  owner_email           text
                        check (owner_email is null or owner_email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  commission_percentage numeric(5, 2) not null default 0
                        check (commission_percentage between 0 and 100),
  exclusivity           boolean not null default false,
  private_notes         text
);

comment on table public.property_private is
  'Datos privados 1:1 de cada propiedad. Protegida por RLS (solo staff autorizado).';
