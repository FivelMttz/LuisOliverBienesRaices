# Auditoría de Arquitectura — Luis & Oliver Bienes Raíces

> **Documento de auditoría técnica (FASE 1)**
> Objetivo: documentar la arquitectura **actual** del repositorio, la arquitectura **objetivo** (con Supabase), los riesgos detectados, las dependencias y el plan de migración por fases.
>
> Estado: **Previa a la integración de Supabase**. El sistema hoy funciona como aplicación estática (sin backend).
>
> **Nota de nomenclatura:** los nombres en español y/o con mayúsculas usados a lo largo de este documento (`Direccion`, `Asesor`, `Property`, `direccionPrivada`, `propietarioNombre`, `publicadaEn`, etc.) corresponden al **código actual, previo a la migración** (TypeScript + `seedData.ts` + `platformStore.tsx`). En el **esquema objetivo** definido en `TODO_V1.md` estos se normalizan a **`snake_case` en inglés** (p. ej. `Direccion`→`direccion`, `Asesor`→`asesor`, `direccionPrivada`→`exact_address`, `propietarioNombre`→`owner_name`). Las capas de servicio y la compatibilidad con los componentes React se encargarán de ese mapeo en las fases correspondientes.

---

## Índice

1. [Resumen ejecutivo](#1-resumen-ejecutivo)
2. [Arquitectura actual](#2-arquitectura-actual)
3. [Auditoría de configuración base (Misión 4)](#3-auditoría-de-configuración-base-misión-4)
4. [Auditoría de estructura de código (Misión 5)](#4-auditoría-de-estructura-de-código-misión-5)
5. [Carga de propiedades, almacenamiento y datos semilla (Misión 6)](#5-carga-de-propiedades-almacenamiento-y-datos-semilla-misión-6)
6. [Autenticación, roles, leads e imágenes (Misión 7)](#6-autenticación-roles-leads-e-imágenes-misión-7)
7. [Información sensible y funcionalidades simuladas (Misión 8)](#7-información-sensible-y-funcionalidades-simuladas-misión-8)
8. [Arquitectura objetivo](#8-arquitectura-objetivo)
9. [Riesgos](#9-riesgos)
10. [Dependencias](#10-dependencias)
11. [Plan de migración](#11-plan-de-migración)
12. [Conclusión](#12-conclusión)

---

## 1. Resumen ejecutivo

El proyecto es un **catálogo inmobiliario de una sola página** (SPA) con React 19 + Vite 8 + TypeScript + Tailwind 4, desplegado como sitio estático en GitHub Pages.

- **No existe backend.** Toda la lógica de datos, autenticación y persistencia se ejecuta en el navegador.
- **Persistencia:** `localStorage` (datos) + `sessionStorage` (sesión y continuidad de navegación).
- **Datos iniciales:** `src/data/seedData.ts` (13 propiedades, 3 usuarios, 0 leads).
- **Estado global:** `src/services/platformStore.tsx` (React Context) que simula un backend completo: CRUD de propiedades, RBAC, leads, analítica y respaldos.
- **Autenticación:** *simulada* con hash determinista FNV (`simpleLocalHash`) y credenciales en texto plano dentro de `seedData.ts` / `AdminPanel.tsx`.

**Conclusión:** la app es un excelente prototipo funcional, pero **no apta para producción** mientras los datos, credenciales y reglas de negocio vivan en el cliente. La migración a Supabase (Auth + PostgreSQL + RLS + Storage) es obligatoria antes de exponer datos reales de propietarios.

---

## 2. Arquitectura actual

### 2.1 Vista de alto nivel

```
┌─────────────────────────────────────────────────────────────┐
│                        Navegador (Cliente)                   │
│                                                              │
│  index.html → main.tsx                                       │
│    └── <PlatformProvider>  (React Context = "backend" falso)  │
│          └── <App>  (landing | catálogo | admin por hash)     │
│                                                              │
│  Persistencia:                                               │
│    localStorage   → propiedades, leads, staff, config        │
│    sessionStorage → sesión (uid), snapshot de continuidad    │
└─────────────────────────────────────────────────────────────┘
          │
          │ (solo lectura externa)
          ▼
   Google Maps Platform  +  Imágenes hotlink (Google)
```

No hay servidor propio, ni base de datos, ni API. El "backend" es el objeto `platformStore`.

### 2.2 Flujo de una operación (ej. guardar propiedad)

```
Componente (AdminProperties)
   → usePlatform().saveProperty(payload)
      → platformStore aplica RBAC en memoria (currentUser.rol)
         → setProperties()  (estado React)
            → useEffect persiste en localStorage
```

### 2.3 Routing

Hash routing manual en `App.tsx` + `getViewFromHash()`:

| Hash | Vista |
| --- | --- |
| `#/` | Landing |
| `#/catalogo` | Catálogo + mapa |
| `#/admin` | Panel administrativo |

---

## 3. Auditoría de configuración base (Misión 4)

### 3.1 `package.json`

- **Runtime:** React 19, React-DOM 19.
- **Build:** Vite 8, `@vitejs/plugin-react`, `@tailwindcss/vite`, Tailwind 4.
- **Mapas:** `@vis.gl/react-google-maps`, `leaflet` + `@types/leaflet` (Leaflet instalado pero el mapa activo usa Google Maps; Leaflet parece residual).
- **UI:** `lucide-react` (poco usado, la UI casi toda usa Material Symbols), `motion`.
- **IA:** `@google/genai` (capacidad declarada en `metadata.json`, sin uso funcional evidente en componentes).
- **Scripts:** `dev`, `build`, `preview`, `clean`, `lint` (`tsc --noEmit`).
- **Observación:** existe `bun.lock` pero el CI usa `npm`. Inconsistencia de gestor de paquetes.

### 3.2 `vite.config.ts`

- `base: './'` → correcto para GitHub Pages en subruta.
- Inyecta `import.meta.env.VITE_GOOGLE_MAPS_API_KEY` desde `VITE_GOOGLE_MAPS_API_KEY` **o** `GOOGLE_MAPS_API_KEY` (build-time `define`).
- Plugin custom `copy-unbundled-src-assets`: copia `src/assets`, genera `404.html` (copia de `index.html`) y `.nojekyll`. **No eliminar.**
- Alias `@` → raíz del proyecto.
- `server.hmr` deshabilitado vía `DISABLE_HMR` (entorno AI Studio).

### 3.3 `tsconfig.json`

- `target/module` modernos (ES2022/ESNext), `moduleResolution: bundler`, `jsx: react-jsx`.
- `noEmit: true`, `paths` con `@/*`.
- **Riesgo menor:** no hay `strict: true` explícito → el tipado es menos estricto de lo deseable para migración a SDK de Supabase.

### 3.4 `.env.example`

- Define `VITE_GOOGLE_MAPS_API_KEY` y `GOOGLE_MAPS_API_KEY`.
- **Falta** plantilla para `VITE_SUPABASE_URL` y `VITE_SUPABASE_PUBLISHABLE_KEY` (se agregará en FASE 4, Misión 31).

### 3.5 GitHub Actions (`.github/workflows/deploy.yml`)

- Trigger: push a `main`/`master` + `workflow_dispatch`.
- Node 22; instala con `npm ci --legacy-peer-deps` (o `npm install` si no hay lock).
- Build con `VITE_GOOGLE_MAPS_API_KEY` / `GOOGLE_MAPS_API_KEY` desde **Secrets** (correcto: no se exponen en repo).
- Publica `./dist` en GitHub Pages vía `actions/deploy-pages@v4`.
- **Correcto:** los secretos vienen de GitHub Secrets, no del repo. **Acción futura:** agregar secretos de Supabase (`VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY`).

---

## 4. Auditoría de estructura de código (Misión 5)

### 4.1 Árbol real de `src/`

```
src/
├── main.tsx                     # Punto de entrada + detección de cuota Google Maps
├── App.tsx                      # Landing + router hash + estado de UI global
├── index.css                    # Design tokens (Tailwind 4)
├── types/domain.ts              # Tipos de dominio (Property, PublicProperty, LeadRequest, StaffUser...)
├── data/seedData.ts             # Seed + contactos oficiales + hash local
├── services/platformStore.tsx   # Store global (simula backend + RBAC + persistencia)
└── components/
    ├── CatalogView.tsx
    ├── CatalogReelsExplorer.tsx
    ├── PublicPropertyCard.tsx
    ├── PropertyImage.tsx        # <img> con onError → placeholder (gradiente + ícono + fallbackLabel)
    ├── SanLuisMap.tsx           # Google Maps interactivo
    ├── SellerCaptureSection.tsx # Formulario captación de vendedores
    ├── ContactSection.tsx
    ├── ContactModal.tsx
    └── admin/
        ├── AdminPanel.tsx       # Login + shell + navegación
        ├── AdminDashboard.tsx   # 11 indicadores analíticos
        ├── AdminProperties.tsx  # CRUD + revisión pendiente + fotos
        ├── AdminRequests.tsx    # Bandeja de leads
        ├── AdminTeam.tsx        # Gestión de equipo
        └── AdminSettings.tsx    # Config, destacadas, respaldos
```

### 4.2 Observaciones de estructura

- **No existe `src/pages/`.** Las "páginas" (landing/catálogo/admin) son vistas controladas por `App.tsx`. En la arquitectura objetivo conviene introducir `src/pages/` o mantener el patrón actual (decisión a tomar en fases de migración).
- **`services/` contiene un solo archivo** de tipo "store" (no capas de servicio por entidad). La FASE 6 introduce `propertyService`, `leadService`, etc.
- **`types/` contiene un único `domain.ts`**, sin tipos de base de datos (FASE 5 los añade).
- **Componentes de UI muy grandes:** `App.tsx` (~900 líneas), `CatalogView.tsx`, `AdminProperties.tsx` mezclan lógica de negocio y presentación. Considerar división progresiva (sin romper diseño, según regla fundamental).

---

## 5. Carga de propiedades, almacenamiento y datos semilla (Misión 6)

### 5.1 De dónde salen las propiedades

```
localStorage['lobr_v1_properties']  ──(si existe)──►  useState(properties)
                 │                                              │
                 └──(si no existe)──► SEED_PROPERTIES           │
                                                                ▼
                     publicProperties  = properties.filter(...).map(toPublicProperty)
                                                                │
                    App.tsx / CatalogView / SanLuisMap / Admin consumen
```

- La lectura inicial ocurre en `PlatformProvider` con `safeReadJson(STORAGE_KEYS.properties, SEED_PROPERTIES)`.
- Si el JSON falla o no existe, se usa `SEED_PROPERTIES`.

### 5.2 Filtrado público (`publicProperties`)

Definido en `platformStore.tsx`:

- Excluye `Borrador` y `Retirada`.
- Excluye `Vendida`/`Rentada` **salvo** `mostrarCerradaPublicamente === true`.
- Aplica `toPublicProperty()` que **recorta** campos privados (ver §7).

### 5.3 Almacenamiento local (claves reales)

| Clave | Almacén | Contenido |
| --- | --- | --- |
| `lobr_v1_properties` | localStorage | Inventario completo (incluye datos privados) |
| `lobr_v1_leads` | localStorage | Solicitudes de vendedores |
| `lobr_v1_staff` | localStorage | Usuarios + hashes de contraseña |
| `lobr_v1_config` | localStorage | Configuración del sitio |
| `lobr_v1_analytics` | localStorage | Eventos (máx. 2000) |
| `lobr_v1_favorites` | localStorage | Favoritos por navegador |
| `lobr_v1_session_uid` | sessionStorage | Usuario logueado |
| `lobr_v1_continuity` | sessionStorage | Vista/filtros/scroll para continuidad |

### 5.4 `seedData.ts`

- Exporta `SEED_PROPERTIES` (13 inmuebles), `SEED_STAFF` (2 Dirección + 1 Asesor), `SEED_LEADS` (vacío), `DEFAULT_SITE_CONFIG`, `OFFICIAL_CONTACTS` (teléfono/correo/Google Maps reales de la agencia).
- Contiene **URLs hotlink a Google** para imágenes (riesgo de ruptura, ver §9).
- Función `simpleLocalHash`: FNV-1a determinista, **no criptográfica**.

### 5.5 `platformStore.tsx`

Store único que expone todo vía Context (`usePlatform`). Simula:

- CRUD de propiedades + revisiones pendientes (flujo Asesor→Dirección).
- Cambio de estados, destacadas, archivado.
- Leads (crear, actualizar, asignar, reintento de correo simulado).
- Staff (crear, activar/desactivar, cambiar rol, reset contraseña).
- Config del sitio + respaldos JSON (export/import).
- Analítica (`trackEvent`).
- Favoritos (por navegador).

Todas las reglas de negocio y el RBAC viven **en el cliente**, por lo que son **bypasseables** desde DevTools.

---

## 6. Autenticación, roles, leads e imágenes (Misión 7)

### 6.1 Flujo de autenticación actual

```
AdminPanel (form email+password)
  → login(email, password)  [platformStore]
      → busca staff por email
      → compara passwordHash === simpleLocalHash(password)
      → setSessionUserId + sessionStorage['lobr_v1_session_uid']
  → currentUser = staff.find(uid) (si activo)
```

- **Sin tokens, sin expiración, sin servidor.** Cualquiera con acceso al `localStorage` puede editar `staff`/`properties`.
- `AdminPanel` incluso muestra botones "Cuentas de validación" que **rellenan credenciales demo** en el formulario.

### 6.2 Asignación de roles (RBAC simulado)

Roles: `Direccion` y `Asesor`. Reglas aplicadas en `platformStore` (no en el servidor):

| Acción | Dirección | Asesor |
| --- | --- | --- |
| Editar propiedad publicada | directo | → `pendingRevision` (requiere aprobación) |
| Cambiar estado / destacar / archivar | ✅ | ❌ |
| Aprobar/rechazar revisión | ✅ | ❌ |
| Comisión / exclusividad | ✅ (visible) | ❌ (oculta en UI y no se aplica) |
| Gestionar equipo / config / respaldos | ✅ | ❌ |

> **Riesgo:** todas estas reglas viven en el cliente. En Supabase deben replicarse con **RLS** y funciones `SECURITY DEFINER` (FASE 10).

### 6.3 Recepción de leads

```
SellerCaptureSection (form)
  → submitSellerLead({nombre, telefono, zona, tipo, precio, idempotencyKey})
      → genera folio CAP-2026-#### e idempotencyKey (dedupe local)
      → guarda en localStorage['lobr_v1_leads']
      → emailNotificado: true  (SIMULADO, no se envía correo real)
      → trackEvent('lead_submitted')
```

- No hay correo real; `emailNotificado: true` es un **placeholder**. La FASE 12 implementará Edge Functions + Resend/Brevo.
- No hay anti-spam ni validación server-side.

### 6.4 Almacenamiento de imágenes

- Las subidas desde `AdminProperties.tsx` se procesan en cliente: `optimizeImageStripExif()` → canvas → `toDataURL('image/jpeg', 0.86)` → se guarda el **base64 en `fotos[].url`** dentro de la propiedad (y por tanto en `localStorage`).
- También se pueden añadir por URL `https://`.
- **Riesgo:** imágenes base64 en `localStorage` agotan la cuota (~5–10 MB por origen). Sin Storage real. FASE 11 migrará a Supabase Storage.

---

## 7. Información sensible y funcionalidades simuladas (Misión 8)

### 7.1 Datos sensibles presentes en el código del frontend

| Elemento | Ubicación | Riesgo |
| --- | --- | --- |
| Credenciales demo (`Direccion2026!`, `Asesor2026!`) | `seedData.ts`, `AdminPanel.tsx` | **Alto** — passwords en texto plano en el repositorio |
| `simpleLocalHash` (FNV no criptográfico) | `seedData.ts` | **Alto** — hashes triviales de revertir/forzar |
| Datos privados de inmuebles (dirección exacta, propietario, teléfono, comisión) | `seedData.ts` y `localStorage['lobr_v1_properties']` | **Alto** — presentes en el bundle y en el cliente, aunque `toPublicProperty` los recorta en la proyección pública |
| Teléfono/correo/maps oficiales de la agencia | `seedData.ts` (`OFFICIAL_CONTACTS`), `ContactModal`, `PublicPropertyCard` | Medio — son datos de negocio legítimos, pero conviene centralizarlos en `settings` (Supabase) |
| `VITE_GOOGLE_MAPS_API_KEY` | build-time (`vite.config.ts`) | Medio — las claves de Maps son públicas por diseño; **requieren restricciones de referrer/API en Google Cloud** |

> **Nota clave:** `toPublicProperty()` **sí** recorta `direccionPrivada`, `propietarioNombre`, `propietarioTelefono`, `comisionPorcentaje`, `exclusividad`. El problema no es la proyección, sino que **la entidad completa (con datos privados) sigue estando en el cliente** (`localStorage` y el bundle vía seed). En Supabase esto se resolverá con tabla separada `property_private` + RLS.

### 7.2 Funcionalidades simuladas (mock)

- **Autenticación** local (sin servidor/tokens).
- **Notificación por correo** de leads (`emailNotificado: true` fijo; "Reintentar correo" solo actualiza el flag).
- **"Aprobación" de revisiones** en memoria (no hay auditoría ni persistencia server-side).
- **Analítica** local (no llega a ningún backend).
- **Respaldos** JSON descargados en el navegador (no hay almacenamiento remoto).
- **Mapa**: Google Maps es real, pero las ubicaciones son aproximadas por zona (por diseño, `REQ-MAP-002`).

### 7.3 Riesgos de seguridad derivados

1. **Credenciales en repo** → cualquiera con acceso al sitio puede entrar al panel con las cuentas demo.
2. **RBAC en cliente** → bypass trivial abriendo DevTools y mutando estado/localStorage.
3. **PII de propietarios en el cliente** → aunque no se muestren, están en el bundle.
4. **Sin RLS ni validación server-side** → cualquier escritura "confiada" hoy no lo será en producción.
5. **`.env.example` sin claves de Supabase** → falta definir el contrato de variables (FASE 4).

---

## 8. Arquitectura objetivo

```
┌──────────────────────────────┐         ┌──────────────────────────────┐
│        Cliente (SPA)          │         │      Supabase (Backend)       │
│  React 19 + Vite + TS         │  HTTPS  │                               │
│                               │ ─────►  │  Auth (JWT, roles)            │
│  src/services/*Service.ts     │  anon   │  PostgreSQL + RLS             │
│   (propertyService,           │  key    │    ├─ profiles                │
│    leadService,               │         │    ├─ properties (pública)    │
│    profileService...)         │         │    ├─ property_private (RLS)  │
│                               │         │    ├─ property_images        │
│  supabaseClient.ts            │         │    ├─ leads / appointments    │
│  database.types.ts (gen)      │         │    ├─ status_history          │
│                               │         │    ├─ settings / analytics    │
│                               │         │  Storage (property-images)    │
│                               │         │  Edge Functions (correos)     │
└──────────────────────────────┘         └──────────────────────────────┘
        │
        └── Google Maps (solo visualización)
```

**Principios de la arquitectura objetivo:**

- **Seguridad en el servidor:** toda regla de negocio y RBAC se aplica vía **RLS** y `SECURITY DEFINER` con `search_path` controlado.
- **Separación público/privado:** tabla pública `properties` + tabla protegida `property_private` (1:1).
- **Clave pública únicamente:** solo `VITE_SUPABASE_URL` y `VITE_SUPABASE_PUBLISHABLE_KEY` (la antigua *anon key*) llegan al cliente. **Nunca** `service_role`.
- **Auth real:** Supabase Auth (`signInWithPassword`, `onAuthStateChange`), sin contraseñas en el repo.
- **Storage real:** bucket `property-images` con políticas RLS.
- **Tipado:** `database.types.ts` generado por CLI; `SupabaseClient<Database>`.
- **Capas de servicio:** `src/services/*Service.ts` por entidad.

---

## 9. Riesgos

| # | Riesgo | Severidad | Mitigación planificada |
| --- | --- | --- | --- |
| R1 | Credenciales y hashes en repo/cliente | **Alta** | FASE 9 (Supabase Auth) + FASE 10 (RLS); eliminar demo creds |
| R2 | Datos privados (PII) en el bundle/localStorage | **Alta** | FASE 2/3 (`property_private`) + FASE 10 (RLS estricta) |
| R3 | RBAC solo en cliente (bypasseable) | **Alta** | FASE 10 (políticas RLS por rol) |
| R4 | Persistencia frágil (cuota localStorage, base64) | **Alta** | FASE 11 (Storage) + FASE 3 (Postgres) |
| R5 | Correo de leads simulado | Media | FASE 12 (Edge Functions + Resend/Brevo) |
| R6 | Analítica local sin backend | Media | FASE 13 (tabla `analytics_events` + agregados) |
| R7 | Imágenes hotlink pueden romperse | Media | FASE 11/14 (migrar a Storage) |
| R8 | Sin `strict` en TS | Baja | FASE 5 (tipos generados) |
| R9 | Gestor de paquetes inconsistente (`bun.lock` vs npm) | Baja | FASE 4 (unificar `npm ci`) |
| R10 | Clave de Maps sin restricciones | Media | Config externa en Google Cloud (documentar) |
| R11 | `seedData` como fuente real | Media | FASE 7 (Misión 46: fallback explícito de desarrollo) |

---

## 10. Dependencias

### 10.1 Dependencias técnicas a añadir/aplicar

- `@supabase/supabase-js` (FASE 4).
- Supabase CLI para migraciones y generación de tipos (FASE 5/16).
- Opcional: `@supabase/ssr` si se añade render server-side (no requerido hoy: SPA estática).
- Servicio de correo: **Resend** o **Brevo** (Edge Function, FASE 12).

### 10.2 Dependencias externas actuales

- Google Maps Platform (mapa interactivo).
- Google Fonts (Instrument Sans, Mulish, Spline Sans Mono, Material Symbols).
- Imágenes hotlink de Google (seed) — a migrar.

### 10.3 Dependencias de configuración

- GitHub Secrets para build (ya existen Maps; faltarán Supabase).
- Variables de entorno locales en `.env`.
- Proyecto de Supabase (credenciales de proyecto, no de repo).

### 10.4 Orden de dependencia entre fases

```
FASE 2/3 (esquema + migraciones)
   └► FASE 4 (cliente Supabase)
        └► FASE 5 (tipos)
             └► FASE 6 (servicios)
                  └► FASE 7/8 (catálogo + admin)
                       └► FASE 9/10 (Auth + RLS)
                            └► FASE 11/12/13 (Storage + leads + analítica)
                                 └► FASE 14/15/16 (datos + QA + docs)
```

---

## 11. Plan de migración

| Fase | Objetivo | Entregables clave |
| --- | --- | --- |
| **1. Auditoría** | Entender el estado actual | Este documento |
| **2. Diseño BD** | Modelo PostgreSQL | `docs/database-design.md`, tablas |
| **3. Migraciones** | Esquema versionado | `supabase/migrations/*.sql` + índices |
| **4. Integración** | Cliente Supabase | `src/services/supabaseClient.ts`, `.env.example` |
| **5. Tipos** | Tipado del esquema | `src/types/database.types.ts` |
| **6. Servicios** | Capa `src/services/*` | `propertyService`, `leadService`, etc. |
| **7. Catálogo** | Datos reales en público | Catálogo + filtros + mapa + paginación |
| **8. Admin** | CRUD real | Propiedades, leads, usuarios, config |
| **9. Auth** | Auth Supabase | Login real, sesiones, rutas protegidas |
| **10. RLS** | Seguridad | Políticas por rol, `property_private` protegida |
| **11. Storage** | Imágenes | Bucket + subida + orden |
| **12. Leads/Correo** | Notificaciones | Edge Functions + anti-spam |
| **13. Analítica** | Métricas | `analytics_events` + agregados |
| **14. Datos** | Poblar inventario | Script de carga | 
| **15. QA** | Pruebas | Funcional, RLS, `lint`/`build` |
| **16. Docs** | Operación | `docs/supabase-setup.md` |

**Reglas de migración (no negociables):**

- No modificar el diseño visual.
- No eliminar código funcional sin autorización.
- No exponer `service_role` ni claves administrativas en el frontend.
- Avance incremental y reporte por misión.

---

## 12. Conclusión

La base actual es **sólida en UX y lógica de negocio**, y la separación lógica `Property` / `PublicProperty` ya anticipa el modelo objetivo. El trabajo de la FASE 1 confirma que:

1. **No hay backend** y todo el estado vive en el navegador.
2. **Existen datos sensibles y credenciales demo en el repositorio** que deben desaparecer antes de producción.
3. El camino a Supabase está **bien perfilado**: el diseño de `PublicProperty` mapea directo a la tabla pública `properties` + tabla protegida `property_private`.
4. La migración debe ser **por fases**, priorizando (a) esquema y RLS, (b) Auth real y (c) Storage/correo.

**Siguiente fase:** FASE 2 — Diseño de la base de datos PostgreSQL (`docs/database-design.md` + tablas).
