// =============================================================================
// Supabase Edge Function: reset-staff-password
// FASE 17 — Misión 78
// =============================================================================
// Restablece la contraseña de un integrante del equipo.
//
// Problema que resuelve:
//   el botón «Clave» del panel sólo cambiaba un hash en localStorage y no tenía
//   efecto real sobre `auth.users`, por lo que la nueva contraseña nunca servía.
//
// Cómo:
//   - Sólo Dirección ACTIVA puede invocarla (JWT del llamador + profiles.role).
//   - Usa `auth.admin.updateUserById` con el cliente service_role, que vive
//     ÚNICAMENTE en el servidor.
//   - No permite cambiar la contraseña de cuentas que no existan en profiles.
//
// Despliegue:
//   supabase functions deploy reset-staff-password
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

const MIN_PASSWORD_LENGTH = 6;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

interface ResetPayload {
  user_id?: string;
  password?: string;
}

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' },
  });
}

function fail(error: string, message: string, status = 400): Response {
  return json({ ok: false, error, message }, status);
}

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

  // --- 1) Identificar y autorizar al llamador --------------------------------
  const authHeader = req.headers.get('Authorization') ?? '';
  const jwt = authHeader.toLowerCase().startsWith('bearer ')
    ? authHeader.slice(7).trim()
    : '';
  if (!jwt) return fail('unauthorized', 'Debes iniciar sesión.', 401);

  const { data: caller, error: callerError } = await admin.auth.getUser(jwt);
  if (callerError || !caller?.user) {
    return fail('unauthorized', 'Sesión inválida o expirada. Vuelve a iniciar sesión.', 401);
  }

  const { data: callerProfile, error: profileError } = await admin
    .from('profiles')
    .select('role, active')
    .eq('id', caller.user.id)
    .maybeSingle();

  if (profileError) return fail('server_error', 'No se pudo verificar tu perfil.', 500);
  if (!callerProfile || callerProfile.role !== 'direccion' || callerProfile.active !== true) {
    return fail('forbidden', 'Solo Dirección puede restablecer credenciales.', 403);
  }

  // --- 2) Validar payload ----------------------------------------------------
  let payload: ResetPayload;
  try {
    payload = (await req.json()) as ResetPayload;
  } catch {
    return fail('invalid_json', 'El cuerpo de la petición no es JSON válido.', 400);
  }

  const userId = (payload.user_id ?? '').trim();
  const password = payload.password ?? '';

  if (!UUID_RE.test(userId)) {
    return fail(
      'invalid_user',
      'El usuario indicado no corresponde a una cuenta real de acceso.',
      400,
    );
  }
  if (password.length < MIN_PASSWORD_LENGTH) {
    return fail(
      'weak_password',
      `La contraseña debe tener al menos ${MIN_PASSWORD_LENGTH} caracteres.`,
      400,
    );
  }

  // --- 3) Verificar que sea un integrante del equipo -------------------------
  const { data: target, error: targetError } = await admin
    .from('profiles')
    .select('id')
    .eq('id', userId)
    .maybeSingle();

  if (targetError) return fail('server_error', 'No se pudo verificar el usuario.', 500);
  if (!target) {
    return fail('invalid_user', 'El usuario no pertenece al equipo interno.', 404);
  }

  // --- 4) Actualizar la contraseña en Auth -----------------------------------
  const { error: updateError } = await admin.auth.admin.updateUserById(userId, { password });

  if (updateError) {
    return fail(
      'password_update_failed',
      updateError.message ?? 'No se pudo actualizar la contraseña.',
      400,
    );
  }

  return json({ ok: true });
});
