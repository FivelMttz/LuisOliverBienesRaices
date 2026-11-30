# Bitácora de Desarrollo — v1

Registro cronológico de misiones completadas conforme a `TODO_V1.md` y la regla `.continue/rules/checklist-hook.md`.

---

## FASE 2 — Diseño de la Base de Datos PostgreSQL (Misiones 10–19)

- **Misión 10 (`profiles`)**: Diseñada tabla de perfiles vinculada 1:1 a `auth.users` con `full_name`, `email`, `role` (`direccion`/`asesor`), `active` y timestamps. Artefacto: `docs/database-design.md`.
- **Misión 11 (`properties`)**: Diseñada tabla pública del inventario con todos los campos solicitados (title, slug, description, operation, property_type, price, currency, etc.), enums vía `CHECK` y `agent_id` → `profiles`. Artefacto: `docs/database-design.md`.
- **Misión 12 (`property_private`)**: Diseñada tabla privada/protegida 1:1 (PK compartida) con PII de propietario, dirección exacta, `commission_percentage` y `exclusivity`. Artefacto: `docs/database-design.md`.
- **Misión 13 (`property_images`)**: Diseñada galería con `storage_path`, `position` y portada única (`is_cover`) mediante índice único parcial. Artefacto: `docs/database-design.md`.
- **Misión 14 (`leads`)**: Diseñada tabla de prospectos con los 6 estados de la misión, `source`, y FKs a `properties` y `profiles` (SET NULL). Artefacto: `docs/database-design.md`.
- **Misión 15 (`appointments`)**: Diseñada tabla de citas (property/lead/agent, `scheduled_at`, status, notes). Artefacto: `docs/database-design.md`.
- **Misión 16 (`property_status_history`)**: Diseñada tabla de auditoría append-only de cambios de estado. Artefacto: `docs/database-design.md`.
- **Misión 17 (`settings`)**: Diseñada configuración clave-valor (`key` única, `value` jsonb). Artefacto: `docs/database-design.md`.
- **Misión 18 (`analytics_events`)**: Diseñada tabla de eventos con `event_type`, `source` y `property_id` opcional. Artefacto: `docs/database-design.md`.
- **Misión 19 (`docs/database-design.md`)**: Documento consolidado con Diagrama ER (Mermaid), PKs, FKs, índices, restricciones/enums, justificación por tabla, consideraciones RLS y notas de migración. Artefactos: `docs/database-design.md`, `TODO_V1.md` (Misiones 10–19 marcadas).

---

## FASE 3 — Migraciones SQL Versionadas (Misiones 20–28)

- **Misión 20 (`create_profiles`)**: Helper compartido `20260101000000_create_shared_helpers.sql` (extensión `pgcrypto` + función `set_updated_at()`) y `20260101000100_create_profiles.sql`; tabla `profiles` con PK UUID FK a `auth.users`, `role` (direccion/asesor), `active`, timestamps y trigger. Artefactos: `supabase/migrations/20260101000000_create_shared_helpers.sql`, `supabase/migrations/20260101000100_create_profiles.sql`.
- **Misión 21 (`create_properties`)**: `20260101000200_create_properties.sql`; tabla pública con `CHECK` de operación, tipo de inmueble y estado, FK `agent_id` a `profiles`, trigger `updated_at`. Artefacto: `supabase/migrations/20260101000200_create_properties.sql`.
- **Misión 22 (`create_property_private`)**: `20260101000300_create_property_private.sql`; relación 1:1 vía PK compartida `property_id` FK a `properties` (CASCADE) con datos PII y `commission_percentage` (0–100). Artefacto: `supabase/migrations/20260101000300_create_property_private.sql`.
- **Misión 23 (`create_property_images`)**: `20260101000400_create_property_images.sql`; índice `(property_id, position)` y índice único parcial de portada única. Artefacto: `supabase/migrations/20260101000400_create_property_images.sql`.
- **Misión 24 (`create_leads`)**: `20260101000500_create_leads.sql`; `CHECK` de estados/source y FKs a `properties`/`profiles` (SET NULL), índices de bandeja. Artefacto: `supabase/migrations/20260101000500_create_leads.sql`.
- **Misión 25 (`create_appointments`)**: `20260101000600_create_appointments.sql`; FKs property/lead/agent, índice `(agent_id, scheduled_at)`. Artefacto: `supabase/migrations/20260101000600_create_appointments.sql`.
- **Misión 26 (`create_property_status_history`)**: `20260101000700_create_property_status_history.sql`; bitácora append-only con `CHECK` de estados e índice `(property_id, created_at DESC)`. Artefacto: `supabase/migrations/20260101000700_create_property_status_history.sql`.
- **Misión 27 (`settings` + `analytics_events`)**: `20260101000800_create_settings.sql` (key-valor jsonb + trigger) y `20260101000900_create_analytics_events.sql` (`CHECK` de event_type + índices de agregación). Artefactos: `supabase/migrations/20260101000800_create_settings.sql`, `supabase/migrations/20260101000900_create_analytics_events.sql`.
- **Misión 28 (índices de búsqueda)**: `20260101001000_create_search_indexes.sql`; índices por ciudad, precio, estado, tipo, operación, asesor, compuesto `(operation, property_type, city, status)`, parcial de destacadas y GIN de búsqueda textual en español. Artefacto: `supabase/migrations/20260101001000_create_search_indexes.sql`.
- Verificación: 9 tablas con orden de FKs correcto, todos los `CHECK` alineados con `docs/database-design.md` y sin exponer claves privadas. TODO_V1.md marcó Misiones 20–28 en `[x]`.
