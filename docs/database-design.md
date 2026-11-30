# Diseño de la Base de Datos PostgreSQL — Luis & Oliver Bienes Raíces

> **Documento de diseño de base de datos (FASE 2 — Misiones 10 a 19)**
> Objetivo: definir el esquema relacional objetivo en **PostgreSQL / Supabase** que reemplaza la persistencia actual en `localStorage` + `seedData.ts` + `platformStore.tsx`.
>
> Este documento es la fuente de verdad para la **FASE 3** (migraciones SQL versionadas en `supabase/migrations/`), **FASE 5** (tipos TypeScript generados) y **FASE 10** (políticas RLS).
>
> **Convenciones:** identificadores `snake_case` en inglés; PK `uuid` con `gen_random_uuid()` (pgcrypto); `timestamptz` para fechas; `created_at` / `updated_at` con trigger de actualización; enums controlados con `CHECK`; dinero en `numeric(12,2)`; geolocalización en `numeric(9,6)`.
>
> **Mapeo desde el código legado:** `Direccion`→`role='direccion'`; `Asesor`→`role='asesor'`; `direccionPrivada`→`exact_address`; `propietarioNombre`→`owner_name`; `comisionPorcentaje`→`commission_percentage`; `publicadaEn`→`published_at`. Ver `docs/architecture-audit.md §8`.

---

## Índice

1. [Diagrama ER](#1-diagrama-er)
2. [Resumen de tablas](#2-resumen-de-tablas)
3. [Misión 10 — `profiles`](#3-misión-10--profiles)
4. [Misión 11 — `properties`](#4-misión-11--properties)
5. [Misión 12 — `property_private`](#5-misión-12--property_private)
6. [Misión 13 — `property_images`](#6-misión-13--property_images)
7. [Misión 14 — `leads`](#7-misión-14--leads)
8. [Misión 15 — `appointments`](#8-misión-15--appointments)
9. [Misión 16 — `property_status_history`](#9-misión-16--property_status_history)
10. [Misión 17 — `settings`](#10-misión-17--settings)
11. [Misión 18 — `analytics_events`](#11-misión-18--analytics_events)
12. [Índices globales](#12-índices-globales)
13. [Restricciones y enums (resumen)](#13-restricciones-y-enums-resumen)
14. [Consideraciones de seguridad (RLS)](#14-consideraciones-de-seguridad-rls)
15. [Notas de migración desde el modelo actual](#15-notas-de-migración-desde-el-modelo-actual)

---

## 1. Diagrama ER

```mermaid
erDiagram
    auth_users ||--|| profiles : "1:1 (id)"
    profiles ||--o{ properties : "agent_id"
    profiles ||--o{ leads : "agent_id (asesor asignado)"
    profiles ||--o{ appointments : "agent_id"
    profiles ||--o{ property_status_history : "changed_by"

    properties ||--|| property_private : "1:1 protegida"
    properties ||--o{ property_images : "1:N galería"
    properties ||--o{ leads : "1:N prospectos"
    properties ||--o{ appointments : "1:N visitas"
    properties ||--o{ property_status_history : "1:N auditoría"
    properties ||--o{ analytics_events : "1:N métricas"

    leads ||--o{ appointments : "1:N visitas agendadas"

    auth_users {
        uuid id PK
        text email
    }
    profiles {
        uuid id PK "FK auth.users"
        text full_name
        text email
        text role "direccion|asesor"
        boolean active
        timestamptz created_at
        timestamptz updated_at
    }
    properties {
        uuid id PK
        text title
        text slug UK
        text description
        text operation
        text property_type
        numeric price
        text currency
        int bedrooms
        numeric bathrooms
        int parking_spaces
        numeric construction_area
        numeric land_area
        text city
        text state
        text neighborhood
        text public_address
        numeric latitude
        numeric longitude
        text status
        boolean featured
        uuid agent_id FK
        timestamptz created_at
        timestamptz updated_at
    }
    property_private {
        uuid property_id PK "FK properties 1:1"
        text exact_address
        text owner_name
        text owner_phone
        text owner_email
        numeric commission_percentage
        boolean exclusivity
        text private_notes
    }
    property_images {
        uuid id PK
        uuid property_id FK
        text storage_path
        text alt_text
        int position
        boolean is_cover
        timestamptz created_at
    }
    leads {
        uuid id PK
        uuid property_id FK
        uuid agent_id FK
        text name
        text email
        text phone
        text message
        text source
        text status
        timestamptz created_at
        timestamptz updated_at
    }
    appointments {
        uuid id PK
        uuid property_id FK
        uuid lead_id FK
        uuid agent_id FK
        timestamptz scheduled_at
        text status
        text notes
        timestamptz created_at
    }
    property_status_history {
        uuid id PK
        uuid property_id FK
        text previous_status
        text new_status
        uuid changed_by FK
        timestamptz created_at
    }
    settings {
        uuid id PK
        text key UK
        jsonb value
        timestamptz updated_at
    }
    analytics_events {
        uuid id PK
        uuid property_id FK
        text event_type
        text source
        timestamptz created_at
    }
```

**Relaciones clave:**

| Relación | Cardinalidad | Regla de integridad |
| --- | --- | --- |
| `auth.users` → `profiles` | 1:1 | `profiles.id` = `auth.users.id` (`ON DELETE CASCADE`) |
| `profiles` → `properties.agent_id` | 1:N | `ON DELETE SET NULL` (no borrar inventario al desactivar asesor) |
| `properties` → `property_private` | 1:1 | `ON DELETE CASCADE` (dato privado muere con la propiedad) |
| `properties` → `property_images` | 1:N | `ON DELETE CASCADE` |
| `properties` → `leads` | 1:N | `ON DELETE SET NULL` (conservar prospecto histórico) |
| `properties` → `appointments` | 1:N | `ON DELETE CASCADE` |
| `leads` → `appointments` | 1:N | `ON DELETE CASCADE` |
| `properties` → `property_status_history` | 1:N | `ON DELETE CASCADE` |
| `properties` → `analytics_events` | 1:N | `ON DELETE SET NULL` (métricas históricas sobreviven) |

---

## 2. Resumen de tablas

| # | Tabla | Visibilidad | Propósito |
| --- | --- | --- | --- |
| 10 | `profiles` | Interna (staff) | Usuarios internos vinculados a `auth.users` con rol y estado |
| 11 | `properties` | **Pública** (solo `published`) | Inventario inmobiliario público |
| 12 | `property_private` | **Privada/Protegida** | PII de propietario, dirección exacta, comisión |
| 13 | `property_images` | Pública (lectura) / Staff (escritura) | Galería con portada y orden (Supabase Storage) |
| 14 | `leads` | Interna | Prospectos/contactos entrantes |
| 15 | `appointments` | Interna | Citas/visitas agendadas |
| 16 | `property_status_history` | Interna (auditoría) | Trazabilidad de cambios de estado |
| 17 | `settings` | Pública (lectura) / Dirección (escritura) | Configuración del negocio clave-valor |
| 18 | `analytics_events` | Interna (agregada) | Eventos de navegación para el tablero |

---

## 3. Misión 10 — `profiles`

**Propósito:** extender `auth.users` con datos de negocio (nombre, rol, activación). Reemplaza `StaffUser` de `domain.ts` y `SEED_STAFF`. Es la base del RBAC (`role`) que alimentará las políticas RLS de la FASE 10.

### Campos

| Columna | Tipo | Restricciones | Descripción |
| --- | --- | --- | --- |
| `id` | `uuid` | **PK**, `REFERENCES auth.users(id) ON DELETE CASCADE` | Mismo id que `auth.users` |
| `full_name` | `text` | `NOT NULL`, `CHECK (length(trim(full_name)) >= 2)` | Nombre completo |
| `email` | `text` | `NOT NULL`, `UNIQUE`, `CHECK (email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$')` | Correo institucional |
| `role` | `text` | `NOT NULL DEFAULT 'asesor'`, `CHECK (role IN ('direccion','asesor'))` | Rol de acceso |
| `active` | `boolean` | `NOT NULL DEFAULT true` | Activo/inactivo (baja lógica) |
| `created_at` | `timestamptz` | `NOT NULL DEFAULT now()` | Alta |
| `updated_at` | `timestamptz` | `NOT NULL DEFAULT now()` | Última modificación (trigger) |

### Claves e índices

- **PK:** `id` (1:1 con `auth.users`).
- **Índice:** `idx_profiles_role` sobre `(role)`; `idx_profiles_active` sobre `(active)` (filtros de equipo).
- **Índice único:** `email` (garantizado por `UNIQUE`).

### Restricciones clave

- `role` acotado a `direccion | asesor` (coincide con `UserRole`).
- `id` es FK a `auth.users`, garantizando que **no exista perfil sin cuenta Auth real** (elimina credenciales en cliente — R1).

### Justificación

Centraliza identidad y autorización. Vincular el `id` a `auth.users` permite que RLS use `auth.uid()` para resolver el rol dinámicamente sin duplicar autenticación. La baja lógica (`active`) preserva trazabilidad de `agent_id` históricos.

---

## 4. Misión 11 — `properties`

**Propósito:** inventario público. Mapea el `PublicProperty` + campos base de `Property` del código actual, pero **excluye** los datos privados (que van a `property_private`).

### Campos

| Columna | Tipo | Restricciones | Descripción |
| --- | --- | --- | --- |
| `id` | `uuid` | **PK**, `DEFAULT gen_random_uuid()` | Identificador |
| `title` | `text` | `NOT NULL`, `CHECK (length(trim(title)) >= 3)` | Título público (antes `titulo`) |
| `slug` | `text` | `NOT NULL`, `UNIQUE`, `CHECK (slug ~ '^[a-z0-9]+(?:-[a-z0-9]+)*$')` | URL amigable |
| `description` | `text` | `NOT NULL` | Descripción pública |
| `operation` | `text` | `NOT NULL`, `CHECK (operation IN ('venta','renta','preventa'))` | Operación (antes `operacion`) |
| `property_type` | `text` | `NOT NULL`, `CHECK (property_type IN ('casa','departamento','terreno','oficina','local','bodega'))` | Tipo (antes `tipo`) |
| `price` | `numeric(12,2)` | `NOT NULL`, `CHECK (price >= 0)` | Precio |
| `currency` | `text` | `NOT NULL DEFAULT 'MXN'`, `CHECK (currency IN ('MXN','USD'))` | Moneda |
| `bedrooms` | `smallint` | `CHECK (bedrooms IS NULL OR bedrooms >= 0)` | Recámaras |
| `bathrooms` | `numeric(3,1)` | `CHECK (bathrooms IS NULL OR bathrooms >= 0)` | Baños (permite medios) |
| `parking_spaces` | `smallint` | `CHECK (parking_spaces IS NULL OR parking_spaces >= 0)` | Estacionamientos |
| `construction_area` | `numeric(10,2)` | `CHECK (construction_area IS NULL OR construction_area >= 0)` | m² construcción |
| `land_area` | `numeric(10,2)` | `CHECK (land_area IS NULL OR land_area >= 0)` | m² terreno |
| `city` | `text` | `NOT NULL` | Ciudad |
| `state` | `text` | `NOT NULL` | Estado |
| `neighborhood` | `text` | `NULL` | Colonia/zona pública (antes `zonaPublica`) |
| `public_address` | `text` | `NULL` | Dirección **aproximada** para mapa |
| `latitude` | `numeric(9,6)` | `CHECK (latitude BETWEEN -90 AND 90)` | Lat pública aproximada |
| `longitude` | `numeric(9,6)` | `CHECK (longitude BETWEEN -180 AND 180)` | Lng pública aproximada |
| `status` | `text` | `NOT NULL DEFAULT 'draft'`, `CHECK (status IN ('draft','published','negotiation','reserved','sold','rented','archived'))` | Estado (antes `estado`) |
| `featured` | `boolean` | `NOT NULL DEFAULT false` | Destacada (antes `destacada`) |
| `agent_id` | `uuid` | `NULL`, `REFERENCES profiles(id) ON DELETE SET NULL` | Asesor responsable |
| `created_at` | `timestamptz` | `NOT NULL DEFAULT now()` | Alta (antes `creadaEn`) |
| `updated_at` | `timestamptz` | `NOT NULL DEFAULT now()` | Modificación |

### Claves e índices

- **PK:** `id`.
- **FK:** `agent_id` → `profiles(id)`.
- **UNIQUE:** `slug`.
- **Índices de búsqueda (FASE 3, Misión 28):** `(city)`, `(property_type)`, `(operation)`, `(status)`, `(price)`, `(featured) WHERE featured = true`, `(agent_id)`; compuesto `(operation, property_type, city, status)`.
- **Índice de texto:** `GIN` sobre `to_tsvector('spanish', title || ' ' || description)` (búsqueda textual, Misión 35).

### Justificación

Es la tabla pública. Las restricciones `CHECK` replican en el servidor los enums de `domain.ts` (elimina bypass del RBAC en cliente). `slug` único da URLs SEO estables. El estado `published` es el único visible por RLS para visitantes. `agent_id` desacoplado por `SET NULL` evita perder inventario ante rotación de personal.

---

## 5. Misión 12 — `property_private`

**Propósito:** datos **sensibles** (PII del propietario, dirección exacta, comisión, exclusividad). Aislarla de `properties` resuelve el riesgo R2 (PII en el bundle/localStorage). Relación **1:1** protegida.

### Campos

| Columna | Tipo | Restricciones | Descripción |
| --- | --- | --- | --- |
| `property_id` | `uuid` | **PK**, `REFERENCES properties(id) ON DELETE CASCADE` | 1:1 con `properties` |
| `exact_address` | `text` | `NOT NULL` | Dirección exacta (antes `direccionPrivada`) |
| `owner_name` | `text` | `NOT NULL` | Nombre del propietario |
| `owner_phone` | `text` | `NOT NULL`, `CHECK (owner_phone ~ '^\+?[0-9 ()\-]{7,20}$')` | Teléfono |
| `owner_email` | `text` | `NULL`, `CHECK (owner_email IS NULL OR owner_email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$')` | Correo |
| `commission_percentage` | `numeric(5,2)` | `NOT NULL DEFAULT 0`, `CHECK (commission_percentage BETWEEN 0 AND 100)` | Comisión % |
| `exclusivity` | `boolean` | `NOT NULL DEFAULT false` | Exclusividad |
| `private_notes` | `text` | `NULL` | Notas internas |

### Claves e índices

- **PK:** `property_id` (misma PK = garantiza 1:1).
- **FK:** `property_id` → `properties(id) ON DELETE CASCADE`.
- No requiere índices adicionales (acceso siempre por PK).

### Restricciones clave

- PK compartida con `properties` **impone la cardinalidad 1:1** a nivel de esquema.
- `commission_percentage` acotado `0–100`.

### Justificación

Separar lo privado de lo público permite aplicar **RLS estricta** (solo `direccion`, o `asesor` dueño del inmueble, FASE 10 Misión 58) sin exponer PII en la tabla pública. El `ON DELETE CASCADE` mantiene coherencia: si se elimina la propiedad, desaparece su dato privado.

---

## 6. Misión 13 — `property_images`

**Propósito:** galería. Sustituye `PropertyPhoto` y los `fotos[]` con base64 del cliente por **rutas de Supabase Storage** (FASE 11). Resuelve R4 (cuota localStorage).

### Campos

| Columna | Tipo | Restricciones | Descripción |
| --- | --- | --- | --- |
| `id` | `uuid` | **PK**, `DEFAULT gen_random_uuid()` | Identificador |
| `property_id` | `uuid` | `NOT NULL`, `REFERENCES properties(id) ON DELETE CASCADE` | Propiedad |
| `storage_path` | `text` | `NOT NULL`, `UNIQUE` | Ruta en bucket `property-images` |
| `alt_text` | `text` | `NULL` | Texto alternativo (accesibilidad/SEO) |
| `position` | `smallint` | `NOT NULL DEFAULT 0`, `CHECK (position >= 0)` | Orden en galería (antes `orden`) |
| `is_cover` | `boolean` | `NOT NULL DEFAULT false` | Portada (antes `esPortada`) |
| `created_at` | `timestamptz` | `NOT NULL DEFAULT now()` | Alta |

### Claves e índices

- **PK:** `id`.
- **FK:** `property_id` → `properties(id) ON DELETE CASCADE`.
- **UNIQUE:** `storage_path`.
- **Índice:** `idx_property_images_property_position` sobre `(property_id, position)` (orden de galería, FASE 3 Misión 23).
- **Índice parcial único:** `uq_property_images_cover ON (property_id) WHERE is_cover = true` → **una sola portada por propiedad**.

### Restricciones clave

- La portada única por inmueble se garantiza con índice único parcial.
- `storage_path` único evita colisiones de archivos.

### Justificación

Guarda solo metadatos y referencias a Storage, no binarios. El índice parcial de portada elimina el bug de "varias portadas". `position` permite reordenamiento (FASE 11 Misión 62) con orden determinista.

---

## 7. Misión 14 — `leads`

**Propósito:** prospectos entrantes (antes `LeadRequest`). Soporta asignación a asesor y ciclo de vida ampliado.

### Campos

| Columna | Tipo | Restricciones | Descripción |
| --- | --- | --- | --- |
| `id` | `uuid` | **PK**, `DEFAULT gen_random_uuid()` | Identificador |
| `property_id` | `uuid` | `NULL`, `REFERENCES properties(id) ON DELETE SET NULL` | Inmueble de interés (puede ser captación) |
| `agent_id` | `uuid` | `NULL`, `REFERENCES profiles(id) ON DELETE SET NULL` | Asesor asignado |
| `name` | `text` | `NOT NULL`, `CHECK (length(trim(name)) >= 2)` | Nombre del prospecto |
| `email` | `text` | `NULL`, `CHECK (email IS NULL OR email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$')` | Correo |
| `phone` | `text` | `NOT NULL`, `CHECK (phone ~ '^\+?[0-9 ()\-]{7,20}$')` | Teléfono |
| `message` | `text` | `NULL` | Mensaje |
| `source` | `text` | `NOT NULL DEFAULT 'web'`, `CHECK (source IN ('web','whatsapp','phone','referral','social','other'))` | Origen |
| `status` | `text` | `NOT NULL DEFAULT 'new'`, `CHECK (status IN ('new','contacted','appointment','qualified','closed','discarded'))` | Estado |
| `created_at` | `timestamptz` | `NOT NULL DEFAULT now()` | Alta |
| `updated_at` | `timestamptz` | `NOT NULL DEFAULT now()` | Modificación |

### Claves e índices

- **PK:** `id`.
- **FK:** `property_id` → `properties(id)`; `agent_id` → `profiles(id)`.
- **Índices:** `idx_leads_status` `(status)`; `idx_leads_agent` `(agent_id)`; `idx_leads_property` `(property_id)`; `idx_leads_created_at` `(created_at DESC)` (bandeja ordenada).

### Restricciones clave

- `status` con los 6 estados exactos de la misión: `new`, `contacted`, `appointment`, `qualified`, `closed`, `discarded`.
- `source` acotado para segmentación de analítica.

### Justificación

`phone NOT NULL` porque WhatsApp/teléfono es el canal principal. `SET NULL` en FKs preserva el prospecto aunque se elimine el inmueble o el asesor. El índice `created_at DESC` acelera la bandeja del panel (FASE 8 Misión 48).

---

## 8. Misión 15 — `appointments`

**Propósito:** agendamiento de visitas ligadas a un `lead` y a una propiedad, asignadas a un asesor.

### Campos

| Columna | Tipo | Restricciones | Descripción |
| --- | --- | --- | --- |
| `id` | `uuid` | **PK**, `DEFAULT gen_random_uuid()` | Identificador |
| `property_id` | `uuid` | `NOT NULL`, `REFERENCES properties(id) ON DELETE CASCADE` | Inmueble a visitar |
| `lead_id` | `uuid` | `NOT NULL`, `REFERENCES leads(id) ON DELETE CASCADE` | Prospecto |
| `agent_id` | `uuid` | `NULL`, `REFERENCES profiles(id) ON DELETE SET NULL` | Asesor que atiende |
| `scheduled_at` | `timestamptz` | `NOT NULL` | Fecha/hora de la cita |
| `status` | `text` | `NOT NULL DEFAULT 'scheduled'`, `CHECK (status IN ('scheduled','confirmed','completed','no_show','cancelled'))` | Estado |
| `notes` | `text` | `NULL` | Notas |
| `created_at` | `timestamptz` | `NOT NULL DEFAULT now()` | Alta |

### Claves e índices

- **PK:** `id`.
- **FK:** `property_id`, `lead_id`, `agent_id`.
- **Índices:** `idx_appointments_agent_scheduled` `(agent_id, scheduled_at)` (agenda del asesor); `idx_appointments_property` `(property_id)`; `idx_appointments_lead` `(lead_id)`; `idx_appointments_status` `(status)`.

### Restricciones clave

- `status` acotado a 5 estados.
- `lead_id NOT NULL` porque toda cita nace de un prospecto.

### Justificación

`(agent_id, scheduled_at)` es el patrón de consulta dominante (calendario del asesor). `property_id` y `lead_id` con `CASCADE` mantienen integridad: sin inmueble/prospecto no hay cita válida.

---

## 9. Misión 16 — `property_status_history`

**Propósito:** auditoría inmutable de cambios de estado (trazabilidad del flujo Borrador→Publicado→Vendido, revisiones Asesor→Dirección).

### Campos

| Columna | Tipo | Restricciones | Descripción |
| --- | --- | --- | --- |
| `id` | `uuid` | **PK**, `DEFAULT gen_random_uuid()` | Identificador |
| `property_id` | `uuid` | `NOT NULL`, `REFERENCES properties(id) ON DELETE CASCADE` | Inmueble |
| `previous_status` | `text` | `NULL`, `CHECK (previous_status IS NULL OR previous_status IN ('draft','published','negotiation','reserved','sold','rented','archived'))` | Estado anterior |
| `new_status` | `text` | `NOT NULL`, `CHECK (new_status IN ('draft','published','negotiation','reserved','sold','rented','archived'))` | Estado nuevo |
| `changed_by` | `uuid` | `NULL`, `REFERENCES profiles(id) ON DELETE SET NULL` | Usuario que cambió |
| `created_at` | `timestamptz` | `NOT NULL DEFAULT now()` | Momento del cambio |

### Claves e índices

- **PK:** `id`.
- **FK:** `property_id` → `properties(id)`; `changed_by` → `profiles(id)`.
- **Índice:** `idx_status_history_property_created` `(property_id, created_at DESC)` (bitácora por inmueble).

### Restricciones clave

- `previous_status` admite `NULL` (primer estado, alta inicial).
- Los valores de estado deben pertenecer al mismo dominio que `properties.status`.

### Justificación

Tabla de solo-append (política RLS: `SELECT` para staff, `INSERT` vía trigger/función, sin `UPDATE`/`DELETE`). Permite reconstruir la historia y alimentar reportes de conversión.

---

## 10. Misión 17 — `settings`

**Propósito:** configuración clave-valor del negocio (antes `SiteConfig` + `OFFICIAL_CONTACTS`). Centraliza datos que hoy están en `seedData.ts`.

### Campos

| Columna | Tipo | Restricciones | Descripción |
| --- | --- | --- | --- |
| `id` | `uuid` | **PK**, `DEFAULT gen_random_uuid()` | Identificador |
| `key` | `text` | `NOT NULL`, `UNIQUE`, `CHECK (key ~ '^[a-z0-9_]+$')` | Clave (ej. `official_phone`) |
| `value` | `jsonb` | `NOT NULL` | Valor (texto, número, objeto) |
| `updated_at` | `timestamptz` | `NOT NULL DEFAULT now()` | Última modificación (trigger) |

### Claves e índices

- **PK:** `id`.
- **UNIQUE:** `key` (índice implícito).
- No requiere índices adicionales; el acceso es por `key` única.

### Restricciones clave

- `key` en `snake_case` para consistencia con el resto del esquema.
- `value` como `jsonb` para soportar configuraciones estructuradas (hero, banners, contactos).

### Justificación

Modelo clave-valor flexible evita migraciones por cada nuevo parámetro. RLS: lectura pública, escritura solo `direccion` (FASE 10 Misión 57). Sustituye `DEFAULT_SITE_CONFIG` y `OFFICIAL_CONTACTS`.

---

## 11. Misión 18 — `analytics_events`

**Propósito:** ingesta de eventos de navegación para el tablero (`AdminDashboard`, 11 indicadores). Reemplaza `localStorage['lobr_v1_analytics']`.

### Campos

| Columna | Tipo | Restricciones | Descripción |
| --- | --- | --- | --- |
| `id` | `uuid` | **PK**, `DEFAULT gen_random_uuid()` | Identificador |
| `property_id` | `uuid` | `NULL`, `REFERENCES properties(id) ON DELETE SET NULL` | Inmueble involucrado (si aplica) |
| `event_type` | `text` | `NOT NULL`, `CHECK (event_type IN ('site_visit','property_view','favorite','whatsapp_click','call_click','lead_submitted'))` | Tipo de evento |
| `source` | `text` | `NULL` | Origen/referrer (ej. `catalog`, `landing`, `google`) |
| `created_at` | `timestamptz` | `NOT NULL DEFAULT now()` | Momento del evento |

### Claves e índices

- **PK:** `id`.
- **FK:** `property_id` → `properties(id) ON DELETE SET NULL`.
- **Índices:** `idx_analytics_event_type_created` `(event_type, created_at DESC)`; `idx_analytics_property` `(property_id)`; `idx_analytics_created_at` `(created_at)` (ventanas temporales del tablero).

### Restricciones clave

- `event_type` con los 6 tipos oficiales de la analítica (FASE 13).
- `property_id` opcional: hay eventos globales (`site_visit`, `lead_submitted`).

### Justificación

Tabla de alto volumen: índices por `event_type`+`created_at` optimizan las agregaciones del tablero. `ON DELETE SET NULL` conserva el histórico aunque se elimine un inmueble. Alta permitida a `anon` (vía servicio/Edge Function), lectura agregada solo staff.

---

## 12. Índices globales

Índices críticos por patrón de consulta del catálogo y del admin:

| Tabla | Índice | Tipo | Patrón que optimiza |
| --- | --- | --- | --- |
| `profiles` | `idx_profiles_role` | btree `(role)` | Filtrar equipo por rol |
| `profiles` | `idx_profiles_active` | btree `(active)` | Listar equipo activo |
| `properties` | `idx_properties_city` | btree `(city)` | Filtro por ciudad (Misión 43) |
| `properties` | `idx_properties_price` | btree `(price)` | Rango de precio |
| `properties` | `idx_properties_status` | btree `(status)` | Solo `published` (RLS) |
| `properties` | `idx_properties_type_operation` | btree `(property_type, operation)` | Filtros combinados |
| `properties` | `idx_properties_agent` | btree `(agent_id)` | Cartera del asesor |
| `properties` | `idx_properties_featured` | btree `(featured) WHERE featured` | Destacadas |
| `properties` | `idx_properties_search` | GIN `to_tsvector('spanish', title \|\| ' ' \|\| description)` | Búsqueda textual |
| `properties` | `idx_properties_filter_combo` | btree `(operation, property_type, city, status)` | Filtro cardinal combinado |
| `property_images` | `idx_property_images_property_position` | btree `(property_id, position)` | Galería ordenada |
| `property_images` | `uq_property_images_cover` | unique parcial `(property_id) WHERE is_cover` | Portada única |
| `leads` | `idx_leads_status` | btree `(status)` | Bandeja por estado |
| `leads` | `idx_leads_agent` | btree `(agent_id)` | Leads del asesor |
| `leads` | `idx_leads_created_at` | btree `(created_at DESC)` | Bandeja reciente |
| `appointments` | `idx_appointments_agent_scheduled` | btree `(agent_id, scheduled_at)` | Agenda |
| `property_status_history` | `idx_status_history_property_created` | btree `(property_id, created_at DESC)` | Bitácora |
| `analytics_events` | `idx_analytics_event_type_created` | btree `(event_type, created_at DESC)` | Agregaciones del tablero |

> La definición física de todos los índices se ejecuta en **FASE 3, Misión 28**.

---

## 13. Restricciones y enums (resumen)

| Dominio | Valores permitidos | Tablas que lo usan |
| --- | --- | --- |
| `role` | `direccion`, `asesor` | `profiles` |
| `operation` | `venta`, `renta`, `preventa` | `properties` |
| `property_type` | `casa`, `departamento`, `terreno`, `oficina`, `local`, `bodega` | `properties` |
| `status` (propiedad) | `draft`, `published`, `negotiation`, `reserved`, `sold`, `rented`, `archived` | `properties`, `property_status_history` |
| `status` (lead) | `new`, `contacted`, `appointment`, `qualified`, `closed`, `discarded` | `leads` |
| `status` (cita) | `scheduled`, `confirmed`, `completed`, `no_show`, `cancelled` | `appointments` |
| `source` (lead) | `web`, `whatsapp`, `phone`, `referral`, `social`, `other` | `leads` |
| `event_type` | `site_visit`, `property_view`, `favorite`, `whatsapp_click`, `call_click`, `lead_submitted` | `analytics_events` |
| `currency` | `MXN`, `USD` | `properties` |

**Restricciones transversales:**

- Todas las PK son `uuid` con `DEFAULT gen_random_uuid()` (excepto `profiles.id` y `property_private.property_id`, que heredan su PK de la FK).
- Todas las fechas son `timestamptz` (con zona) para evitar ambigüedad en reportes.
- `updated_at` se mantiene con un trigger `set_updated_at()` común (definido en FASE 3).
- Importes monetarios en `numeric` (nunca `float`) para evitar errores de redondeo.
- Coordenadas en `numeric(9,6)` con `CHECK` de rango geográfico.

---

## 14. Consideraciones de seguridad (RLS)

> El detalle de políticas se implementa en **FASE 10**. Aquí se anticipa el modelo de acceso que el diseño habilita.

| Tabla | Visitante (`anon`) | Asesor (`asesor`) | Dirección (`direccion`) |
| --- | --- | --- | --- |
| `profiles` | ✖ | SELECT (propio) | ALL |
| `properties` | SELECT (`status='published'`) | SELECT/INSERT/UPDATE (propios) | ALL |
| `property_private` | ✖ | SELECT/UPDATE (propios) | ALL |
| `property_images` | SELECT (de propiedades publicadas) | ALL (de sus propiedades) | ALL |
| `leads` | INSERT (público) | SELECT/UPDATE (asignados) | ALL |
| `appointments` | ✖ | ALL (propias) | ALL |
| `property_status_history` | ✖ | SELECT (propios) + INSERT | ALL |
| `settings` | SELECT | SELECT | ALL |
| `analytics_events` | INSERT | SELECT (agregado) | ALL |

**Principios:**

- `property_private` es **inaccesible** para visitantes; sólo staff autorizado (Misión 58).
- Ningún acceso `anon` puede leer PII, comisiones ni historiales.
- La resolución de rol se hace vía `auth.uid()` + `profiles.role` (funciones `SECURITY DEFINER` con `search_path` controlado, Misión 59).

---

## 15. Notas de migración desde el modelo actual

| Actual (`domain.ts` / `seedData.ts`) | Destino PostgreSQL | Nota |
| --- | --- | --- |
| `StaffUser { nombre, email, rol, activo, passwordHash }` | `profiles` + `auth.users` | `passwordHash` **desaparece** (Auth gestiona credenciales). |
| `Property.titulo / operacion / tipo / precio` | `properties.title / operation / property_type / price` | Normalizado a inglés y `snake_case`. |
| `Property.direccionPrivada / propietarioNombre / comisionPorcentaje / exclusividad` | `property_private.exact_address / owner_name / commission_percentage / exclusivity` | **Aislado** en tabla protegida (elimina PII del bundle). |
| `Property.ubicacionPublica { lat, lng }` | `properties.latitude / longitude / public_address` | Solo coordenadas aproximadas en la tabla pública. |
| `Property.fotos[] (base64)` | `property_images.storage_path` | Binarios a Supabase Storage (FASE 11). |
| `Property.estado` | `properties.status` (enum) | Se agrega `property_status_history`. |
| `LeadRequest (folio, estado, asesorAsignadoId…)` | `leads` | El `folio` puede derivarse o guardarse en `settings`/secuencia si se requiere. |
| `SiteConfig` + `OFFICIAL_CONTACTS` | `settings` (clave-valor `jsonb`) | Centralizado y editable por Dirección. |
| `localStorage['lobr_v1_analytics']` | `analytics_events` | Métricas server-side y agregables. |

**Orden de implementación (FASE 3):** `profiles` → `properties` → `property_private` → `property_images` → `leads` → `appointments` → `property_status_history` → `settings` / `analytics_events` → índices. Las FK exigen crear `profiles` y `properties` antes que el resto.

---

*Documento generado en FASE 2 (Misiones 10–19). Fuente de verdad para migraciones SQL, tipos y RLS.*
