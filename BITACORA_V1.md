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

---

## FASE 4 — Configuración e Integración de Supabase (Misiones 29–31)

- **Misión 29**: Instalada la dependencia oficial `@supabase/supabase-js@^2.119.2` (con `--legacy-peer-deps`, alineado al CI). Artefacto: `package.json`.
- **Misión 30**: Creado `src/services/supabaseClient.ts` que valida la existencia de `VITE_SUPABASE_URL` y `VITE_SUPABASE_PUBLISHABLE_KEY`, lanza error explícito si faltan y bloquea claves `service_role`. Verificado con `tsc --noEmit` (exit 0). Artefacto: `src/services/supabaseClient.ts`.
- **Misión 31**: Actualizado `.env.example` con plantillas `VITE_SUPABASE_URL` y `VITE_SUPABASE_PUBLISHABLE_KEY`, conservando `VITE_GOOGLE_MAPS_API_KEY`, `GEMINI_API_KEY` y `APP_URL`. Artefacto: `.env.example`.

---

## FASE 5 — Tipos de TypeScript (Misiones 32–34)

- **Misión 32**: Creado `src/types/database.types.ts` en formato compatible con `supabase gen types`, con las 9 tablas (Row/Insert/Update), sus restricciones (uniones de tipos derivadas de los `CHECK`) y relaciones/FKs alineadas con `docs/database-design.md` y `supabase/migrations/`. Incluye helpers `Tables`/`TablesInsert`/`TablesUpdate` y tipo `Database`. Verificado con `tsc --noEmit` (exit 0). Artefacto: `src/types/database.types.ts`.
- **Misión 33**: Actualizado `src/services/supabaseClient.ts` para tipar el cliente como `SupabaseClient<Database>` usando `createClient<Database>`; sin `any`. Verificado con `tsc --noEmit` (exit 0). Artefacto: `src/services/supabaseClient.ts`.
- **Misión 34**: Creado `src/types/mappers.ts` con mapeadores DB row ↔ interfaces de dominio (`mapPublicProperty`, `mapProperty`, `mapImage`, `mapLeadToRequest`, `mapSettingsToRecord` y conversores enum ES↔EN). Se añadieron alias por tabla en `database.types.ts`. NO se modificó `domain.ts` ni componentes React (compatibilidad total con la UI). Verificado con `tsc --noEmit` (exit 0). Artefactos: `src/types/mappers.ts`, `src/types/database.types.ts`.
- **Verificación FASE 5**: `npx tsc --noEmit` sobre todo el proyecto terminó con exit 0. Cliente tipado con `Database`, sin `any`, y mapeadores listos para la capa de servicios (FASE 6). TODO_V1.md marcó Misiones 32–34 en `[x]`.

---

## FASE 6 — Capa de Servicios Organizada (Misiones 35–41)

- **Misión 35 (`propertyService`)**: Creado `src/services/propertyService.ts` con `listPublishedProperties` (filtros por operación/tipo/ciudad/precio/recámaras/baños + búsqueda `ilike` + paginación por `range`), `getPropertyBySlug` (con imágenes y datos privados opcionales), `createProperty`/`updateProperty`/`deleteProperty` y `ServiceError` unificado. Usa cliente tipado y mapeadores. Artefacto: `src/services/propertyService.ts`.
- **Misión 36 (`propertyImageService`)**: Creado `src/services/propertyImageService.ts` con resolución de URLs públicas (`getPublicImageUrl`), listado de metadatos/fotos, registro y actualización de metadatos, `setCoverImage` (portada única), `reorderImages` y eliminación. Bucket `property-images`. Artefacto: `src/services/propertyImageService.ts`.
- **Misión 37 (`leadService`)**: Creado `src/services/leadService.ts` con `createLead` (registro público), `listLeads` (filtros estado/asesor/propiedad + paginación), `getLead`, `updateLeadStatus`, `assignLead` y `updateLead` genérico. Manejo explícito con `ServiceError`. Artefacto: `src/services/leadService.ts`.
- **Misión 38 (`appointmentService`)**: Creado `src/services/appointmentService.ts` con `createAppointment`, `listAppointments` (filtros por asesor/propiedad/lead/estado/rango temporal), `getAppointment`, `updateAppointment`, `cancelAppointment` y `deleteAppointment`. Artefacto: `src/services/appointmentService.ts`.
- **Misión 39 (`profileService`)**: Creado `src/services/profileService.ts` con `listProfiles` (filtros rol/activo), `getProfile`, `createProfile` (id = auth.users), `updateProfile`, `setProfileActive` y `setProfileRole`. La creación de cuentas de Auth queda para FASE 9. Artefacto: `src/services/profileService.ts`.
- **Misión 40 (`analyticsService`)**: Creado `src/services/analyticsService.ts` con `trackEvent` (registro), `listEvents` (filtros por tipo/propiedad/rango), `countEvents` y `summarizeByType` (agregación por tipo para el tablero). Artefacto: `src/services/analyticsService.ts`.
- **Misión 41 (`settingsService`)**: Creado `src/services/settingsService.ts` con `listSettings`, `getSettingsRecord`, `getSetting`, `upsertSetting` (onConflict 'key'), `upsertManySettings` y `deleteSetting`. Artefacto: `src/services/settingsService.ts`.
- **Verificación FASE 6**: `npx tsc --noEmit` sobre todo el proyecto terminó exit 0 tras cada servicio. No se modificaron componentes ni `domain.ts`. TODO_V1.md marcó Misiones 35–41 en `[x]`.

---

## FASE 7 — Migración del Catálogo Inmobiliario (Misiones 42–46)

- **Misión 42 (conectar catálogo a PostgreSQL)**: Creado `src/services/catalogSource.ts` (`isSupabaseCatalogEnabled`, `fetchPublicCatalog` con paginación y fallback). Integrado en `PlatformProvider` (`src/services/platformStore.tsx`) mediante estado `supabaseCatalog` + efecto de carga; `publicProperties` ahora prefiere datos de Supabase (sólo `status='published'`) y cae a la proyección local saneada si no hay configuración o falla. NO se modificaron componentes ni `domain.ts` (UI intacta). Artefactos: `src/services/catalogSource.ts`, `src/services/platformStore.tsx`.
- **Misión 43 (filtros en tiempo real)**: Extendido `CatalogFilters` (`query`, `minSuperficie`, `maxSuperficie` opcionales, retrocompatibles). Añadida búsqueda textual (título/zona/descripción) y filtro de superficie (m²) al motor de filtrado (`baseFilteredProperties`) con `updateFiltersAndResetBatch`, `filterKey` y `activeFilterCount` actualizados; UI de búsqueda y superficie añadida al panel de escritorio con los tokens de diseño existentes. Operación/tipo/ciudad(zona)/precio/recámaras/baños ya existían. `tsc --noEmit` exit 0. Artefactos: `src/types/domain.ts`, `src/components/CatalogView.tsx`.
- **Misión 44 (carga/paginación/estado vacío/errores)**: Expuesto `catalogStatus {loading, error, source}` desde `PlatformProvider`. En `CatalogView` se añadió skeleton de carga, banner discreto de error con fallback a datos locales, conservando la paginación existente ("Cargar más" con `visibleCount`) y el estado vacío con acción de restablecer/contactar. Sin alterar el diseño base. `tsc --noEmit` exit 0. Artefactos: `src/services/platformStore.tsx`, `src/components/CatalogView.tsx`.
- **Misión 45 (sincronización mapa/tarjetas/detalle)**: Verificado que `SanLuisMap` (recibe `baseFilteredProperties`), las tarjetas (`displayedProperties`) y la vista de detalle (`selectedMapPropertyId`/`explorerPropertyId`) siguen derivando de `publicProperties`. Como `mapPublicProperty` entrega `ubicacionPublica` (lat/lng), `precio`, `zonaPublica`, `fotos`, `estado`, `destacada` y `publicadaEn` con la misma forma que `toPublicProperty`, la sincronización se preserva automáticamente con datos de Supabase. Sin cambios de UI. Artefacto: verificación (sin modificación de componentes).
- **Misión 46 (desacoplar seedData como fallback explícito)**: Añadido `isSeedFallbackEnabled()` en `platformStore.tsx` (`import.meta.env.DEV || !isSupabaseCatalogEnabled()`). Los inicializadores de `properties` y `leads` ahora usan `SEED_*` SOLO cuando el fallback está habilitado (dev o sin Supabase); en producción con Supabase configurado arrancan vacíos y el catálogo público se alimenta de PostgreSQL. Configuración y staff conservan sus defaults (inofensivos). `resetSeedData` sigue disponible para Dirección como herramienta explícita. Build de producción (`vite build`) y `tsc --noEmit` exitosos. Artefacto: `src/services/platformStore.tsx`.
- **Verificación FASE 7**: `tsc --noEmit` exit 0 y `vite build` ✓ (solo warnings preexistentes de tamaño de chunk). Catálogo conectado a Supabase con fallback local, filtros (incl. búsqueda textual y superficie), estados de carga/error/vacío/paginación, y sincronización mapa/tarjetas/detalle preservada. TODO_V1.md marcó Misiones 42–46 en `[x]`.

---

## FASE 8 — Migración del Panel Administrativo (Misiones 47–50)

- **Misión 47 (CRUD reales de propiedades)**: Creado `src/services/adminPersistence.ts` (capa write-through tipada) que mapea `Property` de dominio → payloads DB y llama a `propertyService` (`createProperty`/`updateProperty`). Integrado en `platformStore.tsx`: `saveProperty` (alta, edición Dirección y revisión Asesor), `approvePendingRevision` y `updatePropertyStatus` ahora reflejan los cambios en Supabase (`void persist…`, no-op si no hay configuración). El estado local sigue siendo la fuente de la UI y el RBAC existente se preserva. `tsc --noEmit` exit 0. Artefactos: `src/services/adminPersistence.ts`, `src/services/platformStore.tsx`.
- **Misión 48 (módulo de Leads)**: Conectado el flujo de leads a Supabase vía write-through: `submitSellerLead` persiste el nuevo lead (`persistLead` → `leadService.createLead`, mapeando zona/notas a `message`, `source:'web'`, `status:'new'`) y `updateLead` persiste cambios de estado/asignación/notas (`persistLeadUpdate` → `leadService.updateLead` con `status`/`agent_id`/`message`). El panel (`AdminRequests`) no cambió. `tsc --noEmit` exit 0. Artefacto: `src/services/platformStore.tsx`.
- **Misión 49 (módulo de Usuarios)**: Conectadas las mutaciones de equipo a Supabase con write-through: `createStaffMember` (`persistProfile` → `profileService.createProfile`/`updateProfile`), `toggleStaffActive` (`persistProfileActive`) y `updateStaffRole` (`persistProfileRole`). Los helpers sólo actúan con ids UUID reales (`auth.users`); los ids locales `usr-*` se omiten hasta la FASE 9 (Auth). El panel (`AdminTeam`) no cambió. `tsc --noEmit` exit 0. Artefacto: `src/services/platformStore.tsx`.
- **Misión 50 (módulo de Configuración)**: `updateSiteConfig` persiste la configuración en Supabase vía `persistSiteConfig` → `settingsService.upsertManySettings` (clave `site_config`, JSON completo del `SiteConfig`). El panel (`AdminSettings`) no cambió. `tsc --noEmit` exit 0. Artefacto: `src/services/platformStore.tsx`.
- **Verificación FASE 8**: `tsc --noEmit` exit 0 y `vite build` ✓. Panel administrativo conectado a Supabase mediante capa write-through no invasiva (`adminPersistence.ts`), preservando el estado local como fuente de la UI, el RBAC y el diseño visual. TODO_V1.md marcó Misiones 47–50 en `[x]`.

---

## Ajustes previos a FASE 9 (sin nuevas misiones)

- **Corrección de arranque sin `.env`**: `src/services/supabaseClient.ts` ahora es import-safe: no lanza excepción al importar; expone `isSupabaseConfigured()`, `getSupabase()` (nullable) y un proxy perezoso para `supabase` que sólo lanza `SupabaseConfigError` al usarse sin configuración. Se mantiene la **prohibición de `service_role`** (degrada a cliente desactivado). `src/services/catalogSource.ts` delega en `isSupabaseConfigured()`. Verificado por smoke test (importa sin `.env`, degrada a modo local) y por `tsc --noEmit`/`npm run build`.
- **Trazabilidad**: Añadida la sección de **FASE 1** (Misiones 4–9) para completar la bitácora desde el inicio.
- **Respaldo**: Commit de las Fases 4–8 + estos ajustes (incluye `package-lock.json`) empujado a `origin/main`.

---

## FASE 9 — Autenticación con Supabase Auth (Misiones 51–54)

- **Misión 51 (`authService`)**: Creado `src/services/authService.ts` con flujos públicos de Supabase Auth — `signInWithPassword`, `signOut`, `getUser`, `getSession`, `onAuthStateChange` (con `unsubscribe`) y `resolveProfile` (busca/crea el perfil en `public.profiles`; si la cuenta está `active=false` cierra sesión). Import-safe vía `getSupabase()`/`isSupabaseConfigured()`; sin `service_role`. Errores mapeados a mensajes amigables. Se exportó `ProfileRow` desde `profileService`. Artefacto: `src/services/authService.ts`, `src/services/profileService.ts`.
- **Misión 52 (contexto de autenticación)**: Integrada la auth real en `platformStore.tsx` (estado `authUser`/`authLoading`/`authEnabled`, listener `onAuthStateChange`, `login`/`logout` async auth-aware con fallback local). Creado `src/services/authStore.tsx` (`AuthProvider`/`useAuth`: `user`, `isAuthenticated`, `isLoading`, `isSupabaseAuth`, `isDirector`, `signIn`, `signOut`) anidado dentro de `PlatformProvider` en `main.tsx`. `AdminPanel.handleLogin` ahora es `async/await`. Sin cambios de diseño. Artefactos: `src/services/platformStore.tsx`, `src/services/authStore.tsx`, `src/main.tsx`, `src/components/admin/AdminPanel.tsx`.
- **Misión 53 (eliminar credenciales demo)**: Retiradas las contraseñas demo `Direccion2026!`/`Asesor2026!` de `seedData.ts` (ahora `passwordHash` vacío por defecto; opcional vía `VITE_LOCAL_ADMIN_PASSWORD`) y eliminados los botones "Cuentas de validación" de `AdminPanel.tsx`. El modo local sigue funcional sólo si el operador configura la contraseña por entorno. Artefactos: `src/data/seedData.ts`, `src/components/admin/AdminPanel.tsx`.
- **Misión 54 (primera cuenta Dirección)**: Creado `docs/supabase-setup.md` con el procedimiento seguro (crear usuario en Dashboard → insertar/actualizar fila en `profiles` con `role='direccion'` → login), checklist del Dashboard y de `.env`, notas de seguridad y prueba local. Artefacto: `docs/supabase-setup.md`.
- **Verificación FASE 9**: `tsc --noEmit` exit 0 y `npm run build` ✓; smoke test confirma import-safe sin `.env` (`STORE_IMPORT_OK`). TODO_V1.md marcó Misiones 51–54 en `[x]`.

---

## FASE 10 — Seguridad RLS (Misiones 55–59)

- **M59 (helpers SECURITY DEFINER)**: `supabase/migrations/20260101001100_rls_helpers.sql` — funciones `current_role()`, `is_direccion()`, `is_staff()`, `is_asesor()`, `owns_property(uuid)`, `owns_lead(uuid)` con `security definer`, `stable` y `search_path = ''` (referencias totalmente calificadas). Se crean antes que las políticas.
- **M55 (Visitantes/anon)**: `20260101001200_rls_visitor_policies.sql` — RLS activado; anon lee `properties` (status='published') e imágenes de publicadas, lee `settings`, inserta `leads` (sólo `status='new'`, `agent_id` null) y `analytics_events`. Sin acceso a `property_private`/`profiles`/citas/historial.
- **M56 (Asesores)**: `20260101001300_rls_asesor_policies.sql` — SELECT de propiedades publicadas+propias; INSERT/UPDATE de propias (`agent_id=auth.uid()`); escritura de imágenes/PII propias; SELECT/UPDATE de leads asignados; ALL de citas propias; SELECT/INSERT de historial de sus propiedades.
- **M57 (Dirección)**: `20260101001400_rls_direccion_policies.sql` — ALL sobre propiedades, imágenes, leads, citas, historial y `profiles`; escritura de `settings`; lectura de staff en `settings`/`analytics_events`; `profiles` self-read para asesor.
- **M58 (property_private)**: `20260101001500_rls_property_private.sql` — anon sin acceso; asesor SELECT/UPDATE sólo de sus inmuebles; Dirección ALL. Separación estricta respecto a `properties`.
- **Nota**: RLS habilitado en las 9 tablas. Migraciones versionadas (no se editaron las ya aplicadas). Verificación de estructura revisada; ejecución real requiere `supabase db push`/`psql` (no disponible en el entorno local). `tsc --noEmit` y `npm run build` sin cambios de código TS.

---

## FASE 11 — Supabase Storage para Imágenes (Misiones 60–62)

- **M60 (bucket + políticas)**: `supabase/migrations/20260101001600_storage_property_images.sql` — crea/actualiza el bucket público `property-images` (8 MB, MIME jpeg/png/webp/avif) y políticas sobre `storage.objects`: lectura pública (anon+authenticated), INSERT/UPDATE/DELETE sólo staff autenticado (`public.is_staff()`).
- **M61 (subida con validación)**: `src/services/propertyImageService.ts` — añadidas `uploadPropertyImage` (ruta `properties/<id>/<unique>-<nombre>`, sanitiza nombre), `validateImageFile` (MIME permitido + 8 MB), `uploadAndRegisterImage` (sube + registra metadatos, limpia portada previa), `deletePropertyImage` (borra objeto Storage + metadatos), constantes `ALLOWED_IMAGE_MIME_TYPES`/`MAX_IMAGE_SIZE_BYTES`. Integración en `AdminProperties.handlePhotoUpload`: sube a Storage cuando Supabase está configurado y la propiedad ya existe; conserva el flujo base64 local en alta/offline.
- **M62 (orden y portada)**: `reorderImages`/`setCoverImage` (ya existentes en el servicio, portada única por propiedad vía índice parcial) + alias `reorderPhotos`. El panel ya expone mover/reordenar y "hacer portada" sin cambios visuales.
- **Verificación**: `tsc --noEmit` exit 0 y `npm run build` OK.

---

## FASE 12 — Sistema de Leads y Notificaciones (Misiones 63–65)

- **M63 (formulario público → leads)**: El formulario «Quiero vender mi propiedad» (`SellerCaptureSection` → `submitSellerLead` → `persistLead` → `createLead`) ya persistía en Supabase; se enriqueció el mapeo en `src/services/adminPersistence.ts` para guardar contexto completo (Zona/Tipo/Precio aproximado) en `message`, `source='web'`, `status='new'`. La gestión en el panel ya existe (`AdminRequests`: estado, notas, asignación).
- **M64 (notificaciones por correo)**: Creada Edge Function `supabase/functions/notify-lead/index.ts` (Deno) que envía correo vía **Resend** o **Brevo** leyendo `RESEND_API_KEY`/`BREVO_API_KEY` y `NOTIFY_TO_EMAIL`/`NOTIFY_FROM_EMAIL`/`EMAIL_PROVIDER` **como secretos de Edge Function** (nunca en el frontend). Incluye CORS y validación mínima. Wiring recomendado: Database Webhook en `leads` INSERT (server-side, no invocable por anon).
- **M65 (anti-spam)**: En `platformStore.submitSellerLead` se añadieron: honeypot (rechazo silencioso), tiempo mínimo de llenado (1500 ms) y rate-limit (máx. 5 envíos/min por sesión). En `SellerCaptureSection` se agregó input honeypot oculto (`aria-hidden`, offscreen, `tabIndex=-1`) y medición `elapsedMs`; reset en `handleReset`.
- **Verificación**: `tsc --noEmit` exit 0 y `npm run build` OK.

---

## FASE 13 — Analítica de Navegación (Misiones 66–67)

- **M66 (captura de eventos)**: `src/services/analyticsService.ts` — añadido `mapDomainEventType` (dominio→enum BD: favorite_add/remove→favorite; filter_applied sin equivalente → sólo local) y `trackEventSafe` (best-effort: no-op sin Supabase, nunca lanza, no bloquea). El `trackEvent` del `platformStore` ahora persiste en `analytics_events` de forma fire-and-forget además del estado local. Eventos: site_visit, property_view, favorite, whatsapp_click, call_click, lead_submitted.
- **M67 (vistas agregadas para el Tablero)**: migración `supabase/migrations/20260101001700_analytics_dashboard_views.sql` con vistas `security_invoker=true` (respetan RLS): `analytics_daily_summary`, `analytics_totals_by_type`, `property_engagement`, `leads_daily_summary`. Servicio: `getTotalsByType`, `getDailySummary`, `getPropertyEngagement`, `getDashboardTotals` (no-throwing, vacíos sin Supabase).
- **Verificación**: `tsc --noEmit` exit 0 y `npm run build` ✓.

---

## FASE 14 — Migración de Datos de Inventario (Misiones 68–69)

- **M68 (script de migración idempotente)**: creado `supabase/migrations/20260101001800_seed_inventory.sql` que puebla PostgreSQL con los 15 inmuebles de `SEED_PROPERTIES`: `properties` (15 filas, UUIDs deterministas, slug en minúsculas, enums validados, city/state, lat/lng, status mapeado published/reserved/sold), `property_private` (15 filas 1:1), `property_images` (23 filas, portada única por inmueble, `storage_path` único vía query `?i=n`) y `settings` (hero, banner, contactos oficiales, títulos). `agent_id=NULL` (staff sin auth.users real, reasignable en panel). Idempotente vía `ON CONFLICT DO NOTHING`. Añadidos `npm run seed:inventory` (= `supabase db push`) y `npm run verify:inventory`.
- **M69 (verificación de asociaciones)**: creado `scripts/verifica-inventario.mjs` (sólo lectura, `SUPABASE_SERVICE_ROLE_KEY` por entorno servidor, nunca frontend) que valida: 15 propiedades/slugs, coordenadas dentro de SLP, precios >0 MXN, estados en enum, galería por propiedad con portada única, `storage_path` únicos/no vacíos, 15 filas privadas con teléfono y comisión válidos. Validación estática del SQL confirmada: 4 INSERT / 4 ON CONFLICT, aridad correcta (15×24, 15×8, 23×6, 8×2), paréntesis balanceados, 15 portadas (una por inmueble).
- **Verificación**: `tsc --noEmit` exit 0 y `npm run build` ✓.

---

## FASE 15 — Pruebas y Control de Calidad (Misiones 70–72)

- **M70 (pruebas funcionales)**: creado `scripts/test-functional.mjs` (Node, `.mjs`, servidor/CI) que ejercita contra una instancia Supabase real: lectura pública del catálogo (`status='published'` visible por anon, no publicadas nunca visibles), filtros (operación, rango de precio, recámaras, búsqueda `ilike`), autenticación (`signInWithPassword` de un usuario de prueba de Dirección + verificación de `profiles.role='direccion'`) y CRUD administrativo (crear borrador → publicar → verificar visible por anon → archivar → eliminar, con limpieza). Usa **solo** `@supabase/supabase-js` con clave ANON (misma ruta que la app; no se salta RLS). Script: `npm run test:functional` (requiere `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `TEST_DIRECCION_EMAIL/PASSWORD`).
- **M71 (verificación RLS)**: creado `scripts/test-rls.mjs` con modo **estático** (siempre, sin red) que audita las migraciones RLS: `property_private` sin acceso anon (limpieza defensiva + política asesor/dirección), `properties` anon sólo `status='published'`, `leads` anon sólo INSERT con `status='new' and agent_id is null`, `settings` lectura pública y helpers `is_direccion()`/`owns_property()`. Modo **dinámico** opcional con clave ANON: confirma que anon NO lee `property_private`, NO ve no-publicadas, NO lee leads, NO escribe en `properties`, NO crea lead con `agent_id`, y SÍ lee publicadas/settings. Script: `npm run test:rls`. Ejecución local (estática) → **SIN HALLAZGOS** (9/9 checks).
- **M72 (lint + build)**: `npm run lint` (`tsc --noEmit`) exit 0 y `npm run build` (vite) exit 0; ambos scripts `.mjs` validan con `node --check`. Añadidos `test:functional` y `test:rls` a `package.json`.
- **Nota de ejecución**: las pruebas dinámicas (M70 completa y M71 parte B) requieren credenciales/instancia Supabase accesibles, no disponibles en este entorno; quedan listas para `npm run test:functional` y `npm run test:rls` con las variables indicadas. Sin `service_role` en frontend.

---

## FASE 16 — Documentación del Sistema / Cierre de V1 (Misión 73)

- **M73 (docs/supabase-setup.md — guía maestra de instalación, despliegue y cierre)**: reescrito `docs/supabase-setup.md` como documento maestro end-to-end: instalación de la Supabase CLI (`brew`/`npm`), vinculación (`supabase login` + `link --project-ref`), aplicación de migraciones (`db push`/`migration up`) con tabla de las **19 migraciones**, generación de tipos (`gen types typescript`), Auth (Email provider, primera cuenta de Dirección + `profiles.role='direccion'`, alta de asesores, flujo de login), Storage (bucket `property-images` + políticas + prueba), Edge Functions (`deploy notify-lead`, `secrets set`, webhook en `leads` INSERT), **respaldos** (`db dump`, `storage cp`, PITR, restauración) y **despliegue a producción** (env prod, migraciones, Auth URLs, build Vite, verificación post-deploy). Incluye **checklist de cierre V1 (73/73)**, cómo ejecutar las pruebas de QA (M70/M71) y tabla de humo RLS.
- **Verificación final (exit 0)**: `npm run lint` (tsc --noEmit) = 0 · `npm run build` (Vite) = 0 · `npm run test:rls` (modo estático) = 0 (sin hallazgos).
- **Cierre**: `TODO_V1.md` marca **73/73 misiones completadas** (0 pendientes). Sin cambios de diseño visual ni de código funcional; no se expone `service_role` (la guía sólo documenta variables y ubicación server-side).

### Resumen de cierre de la V1
- **Frontend** React+Vite conectado a Supabase usando sólo clave pública.
- **Backend** Postgres con 9 tablas núcleo, RLS por rol (anon/asesor/direccion), 4 vistas de analítica, 19 migraciones versionadas y seed idempotente del inventario.
- **Auth** (sesión persistente + roles), **Storage** (imágenes validadas, EXIF eliminado), **Edge Function** de notificación de leads, **analítica** de navegación.
- **QA**: suites `test:functional` (E2E, anon) y `test:rls` (estática+dinámica); `verify:inventory` (server-side).
- **Documentación**: `architecture-audit.md`, `database-design.md`, `supabase-setup.md`, `BITACORA_V1.md`, `TODO_V1.md`.
- **Pendiente para producción** (no bloqueante del cierre de código): ejecutar dinámicas contra la instancia real, crear cuenta Dirección, deployar Edge Function + secretos + webhook, configurar Auth URLs y backups/PITR según plan.

---

## FASE 17 — Corrección del Alta de Usuarios (Auth real + profiles)

- **M74 (Edge Function `create-staff-user`)**: verificada `supabase/functions/create-staff-user/index.ts`: valida el JWT del llamador (`admin.auth.getUser(jwt)`), exige perfil activo con `role='direccion'` en `public.profiles`, crea el usuario en `auth.users` con `email_confirm:true` y luego la fila en `profiles`; si falla el insert hace rollback (`deleteUser`). Usa `SUPABASE_SERVICE_ROLE_KEY` sólo server-side y devuelve errores con códigos estables (`unauthorized`, `forbidden`, `email_in_use`, `weak_password`…).
- **M75 (`staffAdminService.ts`)**: verificado el cliente que invoca `create-staff-user`, `update-staff-profile` y `reset-staff-password` con `isStaffAdminEnabled()` (requiere `SUPABASE_URL` + `VITE_SUPABASE_ANON_KEY`), enviando sólo el JWT del usuario de Dirección (nunca `service_role`) y mapeando errores legibles.
- **M76 (`createStaffMember` real)**: `src/services/platformStore.tsx` ahora tipa las mutaciones de staff como `Promise<ActionResult>`. Con backend (`staffAdminEnabled`) el alta llama a `createStaffUserRemote`, construye el `StaffUser` desde la fila devuelta y refresca el equipo real; en modo local sigue usando el hash simulado. `src/components/admin/AdminTeam.tsx` consume el resultado con `await`, botón «Creando…» y feedback.
- **M77 (`toggleStaffActive` / `updateStaffRole` + lectura real del equipo)**: añadidos `staffLoading` y `refreshStaff()` al contexto. `refreshStaff` lee `public.profiles` con `listProfiles()` y mapea con `profileToStaffUser`; se dispara automáticamente al iniciar sesión de Dirección. `toggleStaffActive` y `updateStaffRole` llaman a `updateStaffProfileRemote({ userId, activo|rol })` y actualizan el estado local sólo si el servidor confirma.
- **M78 (`resetStaffPassword` real)**: el botón «Clave» invoca `resetStaffPasswordRemote(userId, newPassword)` (Edge Function con service_role server-side) para cambiar la contraseña real en Supabase Auth; en modo local mantiene el hash simulado de respaldo.
- **M79 (`AdminTeam` async + despliegue documentado)**: `AdminTeam.tsx` reescrito para usar todas las mutaciones con `await`, estados `creating/resetSaving/busyUserId`, mensajes de error en rojo vs. éxito, botón «Actualizar» y contador de integrantes; validaciones de frontend (mín. 6 caracteres) sincronizadas con las del servidor. Despliegue documentado: `supabase functions deploy create-staff-user update-staff-profile reset-staff-password` (los secretos `SUPABASE_URL`/`SUPABASE_SERVICE_ROLE_KEY` son automáticos).
- **Verificación**: `npx tsc --noEmit` exit 0 (sin errores). `TODO_V1.md`: Fase 17 marcada 74–79 completadas (0 pendientes).
