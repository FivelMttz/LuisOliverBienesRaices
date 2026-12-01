# Guía de Instalación, Despliegue y Cierre de V1 — Supabase

> **Documento maestro (FASE 16, Misión 73 — cierre de V1).**
> Cubre de extremo a extremo: instalación de la Supabase CLI, vinculación del
> proyecto, aplicación de migraciones, generación de tipos, Auth, Storage,
> Edge Functions, respaldos, despliegue a producción y el **checklist de cierre
> de la V1**.
>
> Referencias: `docs/database-design.md`, `docs/architecture-audit.md`,
> `supabase/migrations/`, `supabase/functions/notify-lead/`.
>
> **Regla de oro:** la `service_role` y cualquier credencial administrativa
> **NUNCA** van al frontend ni al repositorio. En el cliente sólo se usa la
> clave pública (`anon`/`publishable`).

---

## 0. Resumen del estado de la V1

- **Arquitectura:** React + Vite (frontend) → Supabase (Postgres + RLS + Auth +
  Storage + Edge Functions). El frontend sólo usa claves públicas.
- **Base de datos:** 9 tablas núcleo (`profiles`, `properties`,
  `property_private`, `property_images`, `leads`, `appointments`,
  `property_status_history`, `settings`, `analytics_events`), RLS por rol
  (anon / asesor / direccion), 4 vistas de analítica y datos semilla del
  inventario inicial.
- **Migraciones:** 19 archivos versionados en `supabase/migrations/` (ver §3).
- **Edge Functions:** `notify-lead` (notificación por correo vía Resend/Brevo).
- **Tipos TypeScript:** `src/types/database.types.ts` (ver §4).
- **Estado de misiones:** 73/73 completadas (ver §10).

---

## 1. Requisitos previos

- Node.js 20+ y npm.
- [Supabase CLI](https://supabase.com/docs/guides/cli) (`supabase`).
- Un proyecto Supabase (plan gratuito sirve para staging).
- (Opcional) Cuenta de Resend **o** Brevo para el correo de leads.

### Instalar la Supabase CLI

```bash
# macOS (Homebrew)
brew install supabase/tap/supabase

# o vía npm como dependencia de desarrollo del repo
npm install --save-dev supabase

# Verificar
supabase --version
```

---

## 2. Variables de entorno (.env local)

Crea un `.env` en la raíz (**no se versiona**; sólo `.env.example` está en git):

```bash
VITE_SUPABASE_URL="https://<PROJECT_REF>.supabase.co"
VITE_SUPABASE_PUBLISHABLE_KEY="<ANON_OR_PUBLISHABLE_KEY>"
# Opcional: contraseña para el modo local de respaldo (sin Supabase).
VITE_LOCAL_ADMIN_PASSWORD=""
```

- La clave `PUBLISHABLE`/`anon` es **pública** y segura en el cliente.
- **Prohibido** colocar `service_role` en `.env`: `src/services/supabaseClient.ts`
  la detecta y desactiva la conexión (`isSupabaseConfigured()` devuelve `false`).
- Sin `.env`, la app arranca y degrada a **modo local** de desarrollo (sin crash).

`.gitignore` ya excluye `.env*` excepto `.env.example`.

---

## 3. Vincular el proyecto y aplicar migraciones

### 3.1 Vinculación

```bash
supabase login                 # autentica la CLI (token de la cuenta)
supabase link --project-ref <PROJECT_REF>
# PROJECT_REF es el subdominio: https://<PROJECT_REF>.supabase.co
```

### 3.2 Aplicar todas las migraciones (orden por nombre)

```bash
# Remoto (staging/producción vinculado)
supabase db push

# o, entorno local (Docker)
supabase start
supabase migration up
```

> El seed del inventario (`20260101001800_seed_inventory.sql`) es **idempotente**
> (`ON CONFLICT DO NOTHING`), seguro de re-ejecutar. En producción puedes omitirlo
> o adaptarlo según tu inventario real.

### 3.3 Inventario de migraciones (`supabase/migrations/`)

| # | Archivo | Contenido |
| --- | --- | --- |
| 1 | `20260101000000_create_shared_helpers.sql` | Helpers y `updated_at`. |
| 2 | `20260101000100_create_profiles.sql` | `profiles` (↔ `auth.users`). |
| 3 | `20260101000200_create_properties.sql` | `properties` (público). |
| 4 | `20260101000300_create_property_private.sql` | PII 1:1 protegida. |
| 5 | `20260101000400_create_property_images.sql` | Galería + portada única. |
| 6 | `20260101000500_create_leads.sql` | Prospectos. |
| 7 | `20260101000600_create_appointments.sql` | Citas. |
| 8 | `20260101000700_create_property_status_history.sql` | Auditoría de estados. |
| 9 | `20260101000800_create_settings.sql` | Configuración del sitio. |
| 10 | `20260101000900_create_analytics_events.sql` | Telemetría. |
| 11 | `20260101001000_create_search_indexes.sql` | Índices de búsqueda. |
| 12 | `20260101001100_rls_helpers.sql` | `SECURITY DEFINER` (`search_path=''`). |
| 13 | `20260101001200_rls_visitor_policies.sql` | anon. |
| 14 | `20260101001300_rls_asesor_policies.sql` | asesor. |
| 15 | `20260101001400_rls_direccion_policies.sql` | direccion. |
| 16 | `20260101001500_rls_property_private.sql` | PII estricta. |
| 17 | `20260101001600_storage_property_images.sql` | Bucket + políticas Storage. |
| 18 | `20260101001700_analytics_dashboard_views.sql` | 4 vistas de analítica. |
| 19 | `20260101001800_seed_inventory.sql` | Seed idempotente del inventario. |

Verifica que RLS quede activo: Dashboard → Authentication → Policies, o:
```sql
select schemaname, tablename, policyname, roles, cmd
from pg_policies where schemaname = 'public' order by tablename, policyname;
```

---

## 4. Generación de tipos TypeScript

`src/types/database.types.ts` tipa el cliente (`SupabaseClient<Database>`), sin
`any`. Regenerar tras cambios de esquema:

```bash
# Remoto (vinculado)
supabase gen types typescript --project-id <PROJECT_REF> --schema public \
  > src/types/database.types.ts

# o local
supabase gen types typescript --local --schema public \
  > src/types/database.types.ts
```

> El archivo actual fue generado a mano (estructura equivalente) y está marcado
> como tal en su cabecera. Al regenerar con la CLI, mantén el formato para no
> romper `src/services/*` y `src/types/mappers.ts`.

---

## 5. Autenticación (Supabase Auth)

### 5.1 Configuración en el Dashboard

- `Authentication → Providers → Email`: **Enabled**.
- (Recomendado) `Authentication → URL Configuration`: define *Site URL* y
  *Redirect URLs* con el dominio de producción.

### 5.2 Crear la PRIMERA cuenta de Dirección (una vez)

La app no crea usuarios de Auth por sí misma; las cuentas se crean fuera del
cliente. Procedimiento seguro:

1. **Dashboard → Authentication → Users → Add user**
   - Email corporativo de Dirección; contraseña robusta (≥ 12 chars, única).
   - Marca **Auto Confirm User** (o confirma por correo). Copia el **UID**.
2. **Crear su perfil** (`profiles`):
   ```sql
   insert into public.profiles (id, full_name, email, role, active)
   values ('<UID_AUTH_USERS>', 'Dirección', 'direccion@dominio.mx', 'direccion', true)
   on conflict (id) do update set role = 'direccion', active = true;
   ```
   > Si inicias sesión antes de crear el perfil, la app aprovisiona uno con rol
   > `asesor`; ejecuta el `update` para promoverlo a `direccion`.
3. Inicia sesión en `#/admin` con esa cuenta.

### 5.3 Alta de asesores

Dirección → Equipo → "Nuevo integrante" (crea el perfil; el usuario de Auth se
crea por Dashboard/invitación y se vincula por UID).

### 5.4 Flujo de autenticación en el código

```
AdminPanel (email+password)
  └─ usePlatform().login() → authService.signInWithPassword()
       └─ supabase.auth.signInWithPassword()
            ├─ ok → resolveProfile(user) → getProfile / createProfile(asesor)
            │        └─ profile.active === false → signOut + error
            └─ error → mapAuthError
  └─ onAuthStateChange() mantiene la sesión; logout → authService.signOut()
```

---

## 6. Storage (bucket `property-images`)

La migración `20260101001600_storage_property_images.sql` crea:
- Bucket **público** `property-images` (límite 8 MB; MIME jpeg/png/webp/avif).
- Políticas `storage.objects`: lectura pública; INSERT/UPDATE/DELETE sólo staff
  autenticado (`public.is_staff()`).

Si el bucket no aparece, créalo manualmente: Dashboard → Storage → New bucket
`property-images`, **Public**, 8 MB, MIME permitidos.

**Prueba:** como staff, edita una propiedad y sube una imagen → debe quedar en
`property-images/properties/<id>/…` y registrarse en `property_images`. Un
archivo >8 MB o un PDF debe rechazarse (`validateImageFile`).

> Nota: el pipeline del panel re-codifica la imagen en `<canvas>` antes de subir,
> lo que **elimina metadatos EXIF/GPS** (REQ-ADM-004).

---

## 7. Edge Functions (notificación de leads)

Función: `supabase/functions/notify-lead/` (Deno). Envía correo vía **Resend**
o **Brevo** leyendo secretos **server-side**.

```bash
supabase functions deploy notify-lead
supabase secrets set RESEND_API_KEY=re_xxxxxxxx        # o BREVO_API_KEY=xkeysib-xxxx
supabase secrets set NOTIFY_TO_EMAIL=ventas@dominio.mx
supabase secrets set NOTIFY_FROM_EMAIL=notificaciones@dominio.mx
# opcional: supabase secrets set EMAIL_PROVIDER=resend|brevo
```

**Wiring recomendado (sin exponer claves):** Dashboard → Database → Webhooks →
New webhook sobre `leads` (evento **INSERT**) → tipo *Supabase Edge Function* →
`notify-lead`. Así el correo se dispara al entrar un lead y **no** es invocable
por anon (evita spam).

Anti-spam ya activo en cliente: honeypot + tiempo mínimo (1.5 s) + rate-limit
(5/min por sesión).

**Prueba:** envía el formulario público → fila en `leads` (`status='new'`) +
recepción del correo.

---

## 8. Respaldos (Backups)

### 8.1 Automáticos (Dashboard)

- Planes de pago: `Settings → Database → Backups` (diarios, retención según plan).
  Habilita **Point-in-Time Recovery (PITR)** si está disponible.

### 8.2 Respaldo lógico manual (recomendado antes de migraciones grandes)

```bash
# Esquema + datos en un dump comprimido
supabase db dump --db-url "postgresql://postgres:<PASS>@db.<REF>.supabase.co:5432/postgres" \
  -f backup_$(date +%Y%m%d).sql

# Sólo esquema (para control de versiones / auditoría)
supabase db dump --db-url "postgresql://..." --schema public -f schema.sql
```

> La cadena de conexión y la contraseña de Postgres son **secretos de servidor**;
> nunca las incluyas en el repo ni en el frontend. Ejecuta los dumps desde una
> máquina/CI con acceso directo a la base.

### 8.3 Respaldo del Storage

```bash
# Lista y descarga objetos del bucket (requiere credenciales de servidor)
supabase storage cp -r ss:///property-images ./backup-property-images
```

### 8.4 Restauración

```bash
psql "postgresql://postgres:<PASS>@db.<REF>.supabase.co:5432/postgres" -f backup_YYYYMMDD.sql
```

---

## 9. Despliegue a producción

1. **Configura `.env` de producción** con la URL y clave **anon/publishable**
   del proyecto de producción. Nunca `service_role`.
2. **Aplica migraciones** en producción (`supabase link --project-ref <PROD>` →
   `supabase db push`). Considera omitir `*_seed_inventory` en producción.
3. **Auth:** *Site URL* / *Redirect URLs* con el dominio final; Email habilitado;
   crear la cuenta de Dirección y su fila en `profiles`.
4. **Storage:** confirmar bucket `property-images` público + políticas.
5. **Edge Functions:** `deploy notify-lead` + `secrets set` + webhook en `leads`.
6. **Build del frontend:** `npm run build` (Vite) → publicar `dist/` en tu host
   (Vercel/Netlify/Cloudflare Pages/estático). Variables `VITE_*` en el host.
7. **Verificación post-deploy:**
   - Catálogo público muestra sólo propiedades `published`.
   - Login de Dirección funciona; sesión persiste al recargar.
   - Subida de imagen a Storage OK; archivo inválido rechazado.
   - Formulario público crea `leads` (status `new`) y dispara correo.
   - `property_private` **no** es accesible desde el cliente.

---

## 10. Checklist de cierre de la V1 (73/73)

### Calidad y compilación
- [x] `npm run lint` (`tsc --noEmit`) → exit 0.
- [x] `npm run build` (Vite) → exit 0.
- [x] `npm run test:rls` (modo estático) → sin hallazgos (exit 0).
- [x] Scripts dinámicos disponibles: `npm run test:functional`, `npm run test:rls`
      con credenciales (§11).

### Base de datos y seguridad
- [x] 19 migraciones versionadas (tablas, índices, RLS, Storage, vistas, seed).
- [x] RLS activo en todas las tablas de negocio (anon/asesor/direccion).
- [x] `property_private` sin acceso para anon.
- [x] `service_role` prohibida en el cliente (validación en `supabaseClient.ts`).
- [x] Settings públicos sólo lectura para anon.

### Funcionalidad
- [x] Catálogo público conectado a Postgres (sólo `published`).
- [x] Filtros (operación, tipo, precio, recámaras, búsqueda textual).
- [x] Auth con sesión persistente + roles (Dirección/Asesor).
- [x] CRUD administrativo de propiedades.
- [x] Leads (captación pública + gestión interna + notificación).
- [x] Storage de imágenes (subida validada, orden, portada única).
- [x] Analítica (eventos + vistas agregadas del tablero).

### Documentación de entrega
- [x] `docs/architecture-audit.md` (auditoría y arquitectura).
- [x] `docs/database-design.md` (diseño de BD).
- [x] `docs/supabase-setup.md` (este documento).
- [x] `BITACORA_V1.md` (bitácora por fase).
- [x] `TODO_V1.md` (73/73 misiones).

---

## 11. Cómo ejecutar las pruebas de QA

```bash
# Auditoría RLS estática (sin red) — siempre disponible
npm run test:rls

# Auditoría RLS dinámica + pruebas funcionales E2E (requieren instancia y credenciales)
SUPABASE_URL="https://<REF>.supabase.co" \
SUPABASE_ANON_KEY="<anon>" \
npm run test:rls

SUPABASE_URL="https://<REF>.supabase.co" \
SUPABASE_ANON_KEY="<anon>" \
TEST_DIRECCION_EMAIL="direccion-test@dominio.mx" \
TEST_DIRECCION_PASSWORD="********" \
npm run test:functional

# Verificación del inventario sembrado (server-side, service_role vía entorno)
SUPABASE_URL="https://<REF>.supabase.co" \
SUPABASE_SERVICE_ROLE_KEY="<service_role>" \
npm run verify:inventory
```

> `verify:inventory` es el **único** script que usa `service_role`, y lo hace
> desde un proceso **server-side/CLI** con variable de entorno. Nunca en el
> frontend.

---

## 12. Tabla de humo RLS

| Rol | Acción | Esperado |
| --- | --- | --- |
| anon | `select` de `properties` | Sólo `status='published'` |
| anon | `select` de `property_private` | **0 filas / permiso denegado** |
| anon | `select` de `leads` | 0 filas |
| anon | `insert` en `leads` (`status='new'`, `agent_id` null) | OK |
| anon | `insert` en `leads` con `agent_id` no nulo | Rechazado |
| anon | `insert`/`update` en `properties` | Denegado |
| asesor | `update` de propiedad ajena | Denegado |
| asesor | `select` PII de propiedad ajena | Denegado |
| direccion | cualquier operación | Permitida |

---

## 13. Notas de seguridad finales

- El cliente sólo maneja la sesión (JWT) y la clave pública.
- No hay contraseñas de demostración ni `passwordHash` locales (Misión 53).
- La autorización fina se implementa con **RLS** (FASE 10) y se refuerza en
  Storage (FASE 11) y Edge Functions (secretos server-side, FASE 12).
- Las cadenas de conexión de Postgres y las `service_role`/API keys de
  proveedor de correo son **secretos de servidor**: jamás en el repo ni en el
  bundle del frontend.

---

_V1 cerrada. Para cambios posteriores, seguir el flujo por fases de
`TODO_V1.md` + `BITACORA_V1.md` y regenerar tipos (§4) tras migraciones._
