# Guía de Configuración de Supabase — Autenticación y Operación

> Documento de referencia (FASE 9, Misión 54). Describe el procedimiento seguro
> para crear la **primera cuenta de Dirección** y la configuración necesaria en
> el Dashboard de Supabase y en el archivo `.env` local para probar la
> autenticación real. **Nunca** se usa `service_role` en el frontend.

---

## 1. Variables de entorno (.env local)

Crea un archivo `.env` en la raíz (no se versiona; sólo `.env.example` está en git):

```bash
VITE_SUPABASE_URL="https://<PROJECT_REF>.supabase.co"
VITE_SUPABASE_PUBLISHABLE_KEY="<ANON_OR_PUBLISHABLE_KEY>"
# Opcional: contraseña para el modo local de respaldo (sin Supabase).
# Si no se define, el acceso local queda deshabilitado (ya no hay credenciales demo).
VITE_LOCAL_ADMIN_PASSWORD=""
```

- La clave `PUBLISHABLE`/`anon` es **pública** y segura en el cliente.
- **Prohibido** colocar aquí `service_role` u otras credenciales administrativas:
  el cliente las detecta y desactiva la conexión.
- Sin `.env`, la app arranca igual y degrada a **modo local** (sin crash).

## 2. Diagrama del flujo de autenticación

```
AdminPanel (form email+password)
   └─ usePlatform().login()  →  authService.signInWithPassword()
        └─ supabase.auth.signInWithPassword({email,password})
             ├─ éxito → resolveProfile(user) → getProfile(id) (public.profiles)
             │            └─ si no existe perfil → createProfile (role: asesor, active: true)
             │            └─ si profile.active === false → signOut + error
             └─ error → mensaje amigable (mapAuthError)
   └─ currentUser (StaffUser) ← profileToStaffUser(profile)
- Listener: supabase.auth.onAuthStateChange() mantiene la sesión sincronizada.
- Logout: authService.signOut().
```

## 3. Crear la PRIMERA cuenta de Dirección (procedimiento seguro)

Como la app no puede crear un usuario con rol Dirección por sí misma (las
cuentas de Auth se crean fuera del cliente), sigue este procedimiento **una vez**:

1. **Dashboard → Authentication → Users → Add user**
   - Email: correo corporativo de Dirección (p. ej. `oliver@luisoliver.mx`).
   - Password: contraseña robusta (mín. 12 caracteres, única).
   - Marca **Auto Confirm User** (o confirma el correo por email).
   - Copia el **UID** del usuario creado.

2. **Crear su perfil en `profiles`** (Dashboard → Table editor → `profiles`, o SQL):
   ```sql
   insert into public.profiles (id, full_name, email, role, active)
   values ('<UID_AUTH_USERS>', 'Oliver (Dirección)', 'oliver@luisoliver.mx', 'direccion', true)
   on conflict (id) do update set role = 'direccion', active = true;
   ```
   > Si te autenticas antes de crear el perfil, la app aprovisiona uno con rol
   > `asesor`; en ese caso ejecuta el `update` para promoverlo a `direccion`.

3. **Inicia sesión** en `#/admin` con ese correo/contraseña. Verás el panel con
   rol Dirección (Equipo y Configuración habilitados).

4. A partir de ahí, **alta de asesores**: Dirección → Equipo → "Nuevo integrante"
   (crea el perfil). La creación del usuario de Auth del asesor puede hacerse por
   Dashboard o por invitación (según el plan). El perfil se vincula por el UID.

## 4. Checklist manual en el Dashboard de Supabase

- [ ] Proyecto creado y URL del proyecto copiada (`Settings → API`).
- [ ] Clave **anon/publishable** copiada (NO la `service_role`).
- [ ] `Authentication → Providers → Email`: **Enabled**.
- [ ] `Authentication → Users`: primera cuenta de Dirección creada y **confirmada**.
- [ ] Fila en `profiles` con `role='direccion'` para ese UID.
- [ ] (Recomendado) `Authentication → URL Configuration`: define *Site URL* y
      *Redirect URLs* con el dominio de la app.
- [ ] Migraciones aplicadas (`supabase/migrations/`) — tablas `profiles`,
      `properties`, `property_private`, `leads`, etc.
- [ ] (FASE 10) Políticas RLS activadas antes de ir a producción.

## 5. Cómo probar

1. `.env` con `VITE_SUPABASE_URL` y `VITE_SUPABASE_PUBLISHABLE_KEY`.
2. `npm run dev` → abre `#/admin`.
3. Login con la cuenta de Dirección creada en el paso 3.
4. Verifica: nombre y rol en la barra lateral; acceso a Equipo/Configuración.
5. Cierra sesión → vuelve al formulario de login.
6. Recarga la página: la sesión persiste (Supabase la restaura vía
   `onAuthStateChange` + `getUser`).
7. **Modo local (sin `.env`)**: la app arranca; el login local sólo funciona si
   defines `VITE_LOCAL_ADMIN_PASSWORD` (no hay credenciales demo hardcodeadas).

## 6. Notas de seguridad

- El cliente sólo maneja la sesión de Auth (JWT) y la clave pública.
- Los `passwordHash` locales quedaron **vacíos** por defecto (Misión 53); no hay
  contraseñas de demostración en el código.
- La autorización fina de datos (quién puede leer/escribir qué fila) se
  implementa con **RLS en la FASE 10**; hasta entonces NO desplegar a producción
  sin esas políticas.

---

## 7. FASE 10 — Aplicar migraciones RLS

Las políticas viven en `supabase/migrations/2026*-rls_*.sql` y `storage_*.sql`. Aplícalas con la CLI (respeta el orden por nombre):

```bash
supabase db push            # aplica todas las migraciones pendientes
# o, en local:
supabase migration up
```

Migraciones de esta fase:
- `20260101001100_rls_helpers.sql` — funciones `SECURITY DEFINER` (`search_path=''`).
- `20260101001200_rls_visitor_policies.sql` — anon (published, imágenes, settings, insert leads/analytics).
- `20260101001300_rls_asesor_policies.sql` — asesor (propias).
- `20260101001400_rls_direccion_policies.sql` — Dirección (ALL) + profiles/settings.
- `20260101001500_rls_property_private.sql` — PII estricta.

**Verifica RLS** en Dashboard → Authentication → Policies (o `select * from pg_policies`).

## 8. FASE 11 — Storage (bucket + pruebas)

- La migración `20260101001600_storage_property_images.sql` crea el bucket público `property-images` (8 MB; jpeg/png/webp/avif) y sus políticas.
- Si el bucket no aparece: crea manualmente en Dashboard → Storage → New bucket `property-images`, **Public**, límite 8 MB, MIME permitidos.
- Políticas esperadas en `storage.objects`: lectura pública; INSERT/UPDATE/DELETE sólo staff autenticado.
- **Prueba**: como staff, edita una propiedad existente y sube una imagen → debe aparecer en `property-images/properties/<id>/…` y registrarse en `property_images`. Prueba un archivo >8 MB o PDF → debe rechazarse.

## 9. FASE 12 — Edge Function de notificación + anti-spam

- Despliega la función:
  ```bash
  supabase functions deploy notify-lead
  supabase secrets set RESEND_API_KEY=re_xxx        # o BREVO_API_KEY=xkeysib-xxx
  supabase secrets set NOTIFY_TO_EMAIL=ventas@luisoliver.mx
  supabase secrets set NOTIFY_FROM_EMAIL=notificaciones@luisoliver.mx
  # opcional: supabase secrets set EMAIL_PROVIDER=resend|brevo
  ```
- **Wiring recomendado (server-side, sin exponer claves)**: Dashboard → Database → Webhooks → New webhook sobre `leads` (evento INSERT) → tipo *Supabase Edge Function* → `notify-lead`. Así el correo se dispara al entrar un lead y **no** es invocable por anon (evita spam).
- Anti-spam ya activo en cliente: honeypot + tiempo mínimo (1.5 s) + rate-limit (5/min por sesión).
- **Prueba**: envía el formulario público → verifica fila en `leads` (status `new`) y recepción del correo.

## 10. FASE 13 — Vistas de analítica

- La migración `20260101001700_analytics_dashboard_views.sql` crea las vistas `analytics_daily_summary`, `analytics_totals_by_type`, `property_engagement`, `leads_daily_summary` (security_invoker, respetan RLS).
- **Prueba**: navega el sitio (vistas, favoritos, clics) → consulta `select * from analytics_totals_by_type;` como staff. La telemetría es best-effort: si Supabase no está configurado, no falla ni bloquea.

## 11. Checklist de verificación RLS (humo)

| Rol | Acción | Esperado |
| --- | --- | --- |
| anon | `select` de `properties` | Sólo `status='published'` |
| anon | `select` de `property_private` | **0 filas / permiso denegado** |
| anon | `insert` en `leads` con `status='new'` | OK |
| anon | `insert` en `leads` con `agent_id` no nulo | Rechazado |
| asesor | `update` de propiedad ajena | Denegado |
| asesor | `select` PII de propiedad ajena | Denegado |
| direccion | cualquier operación | Permitida |
