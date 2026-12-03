// =============================================================================
// Supabase Edge Function: create-staff-user
// FASE 17 — Misión 74
// =============================================================================
// Crea una cuenta de STAFF completa y consistente:
//   1) usuario real en `auth.users` (Auth) con correo ya confirmado,
//   2) fila correspondiente en `public.profiles` (rol + estado activo).
//
// ¿Por qué una Edge Function?
// - El cliente NUNCA puede usar `service_role` (regla fundamental del proyecto).
// - `supabase.auth.signUp()` desde el navegador iniciaría sesión como el nuevo
//   usuario (expulsando a Dirección), no permite fijar rol/activo y depende de
//   la confirmación por correo.
// - Aquí el secreto `SUPABASE_SERVICE_ROLE_KEY` vive EXCLUSIVAMENTE en el
//   servidor (secretos automáticos de la función). La autorización se resuelve
//   validando el JWT del llamador y leyendo su rol en `public.profiles`.
//
// Seguridad:
// - Exige cabecera `Authorization: Bearer <JWT>` de un usuario real.
// - El llamador debe ser staff ACTIVO con `role = 'direccion'`.
// - Valida y normaliza email/nombre/contraseña (mínimo 6 caracteres).
// - Si falla la creación del perfil, elimina el usuario de Auth (rollback).
// - Nunca devuelve contraseñas ni hashes; sólo id/email creados.
//
// Despliegue:
//   supabase functions deploy create-staff-user
//   # SUPABASE_URL y SUPABASE_SERVICE_ROLE_KEY son secretos automáticos de la
//   # plataforma; no requieren `supabase secrets set`.
// =============================================================================

// @ts-nocheck — runtime Deno de Supabase Edge Functions.
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.45.4';

const CORS_HEADERS: Record<string, string> = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers':
    'authorization, x-client-info, apikey, content-type, x-supabase-client-platform',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Max-Age': '86400',
};

const EMAIL_RE = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;
const MIN_PASSWORD_LENGTH = 6;

interface CreateStaffPayload {
  full_name?: string;
  email?: string;
  password?: string;
  role?: 'direccion' | 'asesor';
}

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' },
  });
}

/** Error con código estable para que el frontend muestre mensajes claros. */
function fail(
  error: string,
  message: string,
  status = 400,
  extra: Record<string, unknown> = {},
): Response {
  return json({ ok: false, error, message, ...extra }, status);
}

/** Cliente administrativo (service_role) — SOLO server-side. */
function adminClient() {
  const url = Deno.env.get('SUPABASE_URL') ?? '';
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';
  if (!url || !serviceKey) return null;
  return createClient(url, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS_HEADERS });
  if (req.method !== 'POST') return fail('method_not_allowed', 'Método no permitido.', 405);

  const admin = adminClient();
  if (!admin) {
    return fail(
      'server_misconfigured',
      'La función no tiene configurados SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY.',
      500,
    );
  }

  // --- 1) Identificar al llamador a partir de su JWT --------------------------
  const authHeader = req.headers.get('Authorization') ?? '';
  const jwt = authHeader.toLowerCase().startsWith('bearer ')
    ? authHeader.slice(7).trim()
    : '';
  if (!jwt) {
    return fail('unauthorized', 'Debes iniciar sesión para crear usuarios.', 401);
  }

  const { data: caller, error: callerError } = await admin.auth.getUser(jwt);
  if (callerError || !caller?.user) {
    return fail('unauthorized', 'Sesión inválida o expirada. Vuelve a iniciar sesión.', 401);
  }

  // --- 2) Autorizar: sólo Dirección activa -----------------------------------
  const { data: callerProfile, error: profileError } = await admin
    .from('profiles')
    .select('id, role, active')
    .eq('id', caller.user.id)
    .maybeSingle();

  if (profileError) {
    return fail('server_error', 'No se pudo verificar tu perfil.', 500);
  }
  if (!callerProfile || callerProfile.role !== 'direccion' || callerProfile.active !== true) {
    return fail(
      'forbidden',
      'Solo Dirección (Luis u Oliver) puede crear cuentas del equipo.',
      403,
    );
  }

  // --- 3) Validar payload ----------------------------------------------------
  let payload: CreateStaffPayload;
  try {
    payload = (await req.json()) as CreateStaffPayload;
  } catch {
    return fail('invalid_json', 'El cuerpo de la petición no es JSON válido.', 400);
  }

  const email = (payload.email ?? '').trim().toLowerCase();
  const fullName = (payload.full_name ?? '').trim();
  const password = payload.password ?? '';
  const role: 'direccion' | 'asesor' = payload.role === 'direccion' ? 'direccion' : 'asesor';

  if (!EMAIL_RE.test(email)) {
    return fail('invalid_email', 'El correo no tiene un formato válido.', 400);
  }
  if (fullName.length < 2) {
    return fail('invalid_name', 'El nombre debe tener al menos 2 caracteres.', 400);
  }
  if (password.length < MIN_PASSWORD_LENGTH) {
    return fail(
      'weak_password',
      `La contraseña debe tener al menos ${MIN_PASSWORD_LENGTH} caracteres.`,
      400,
    );
  }

  // --- 4) Crear el usuario de Auth -------------------------------------------
  const { data: created, error: createError } = await admin.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    user_metadata: { full_name: fullName },
  });

  if (createError || !created?.user) {
    const raw = (createError?.message ?? '').toLowerCase();
    if (raw.includes('already') || raw.includes('registered') || raw.includes('exists')) {
      return fail('email_in_use', 'Ya existe una cuenta registrada con ese correo.', 409);
    }
    if (raw.includes('password')) {
      return fail('weak_password', 'La contraseña no cumple los requisitos mínimos.', 400);
    }
    return fail(
      'auth_error',
      createError?.message ?? 'No se pudo crear la cuenta de acceso.',
      400,
    );
  }

  const userId = created.user.id;

  // --- 5) Crear el perfil de negocio (rollback si falla) ---------------------
  const { error: insertError } = await admin.from('profiles').insert({
    id: userId,
    full_name: fullName,
    email,
    role,
    active: true,
  });

  if (insertError) {
    // Rollback: no dejamos usuarios huérfanos en auth.users sin perfil.
    await admin.auth.admin.deleteUser(userId).catch(() => undefined);
    const raw = (insertError.message ?? '').toLowerCase();
    if (raw.includes('duplicate') || raw.includes('unique')) {
      return fail('email_in_use', 'Ya existe un perfil con ese correo.', 409);
    }
    return fail('profile_error', 'No se pudo crear el perfil del usuario.', 400, {
      detail: insertError.message,
    });
  }

  return json({ ok: true, user: { id: userId, email, role, full_name: fullName } }, 201);
});
