// =============================================================================
// Supabase Edge Function: update-staff-profile
// FASE 17 — Misión 77
// =============================================================================
// Actualiza rol y/o estado activo de un integrante del equipo.
//
// Problema que resuelve:
//   las mutaciones del panel (cambiar rol, activar/desactivar) sólo afectaban
//   localStorage; en producción los perfiles reales viven en `public.profiles`
//   y esas operaciones no se reflejaban allí.
//
// Cómo:
//   - Sólo Dirección ACTIVA puede invocarla (JWT + profiles.role).
//   - No permite que Dirección se degrade ni se desactive a sí misma.
//   - Impide dejar el sistema sin ninguna cuenta de Dirección activa.
//   - Usa service_role (server-side) para poder modificar cualquier perfil.
//
// Despliegue:
//   supabase functions deploy update-staff-profile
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

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

interface UpdatePayload {
  user_id?: string;
  role?: 'direccion' | 'asesor';
  active?: boolean;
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
    return fail('forbidden', 'Solo Dirección puede administrar el equipo.', 403);
  }

  // --- 2) Validar payload ----------------------------------------------------
  let payload: UpdatePayload;
  try {
    payload = (await req.json()) as UpdatePayload;
  } catch {
    return fail('invalid_json', 'El cuerpo de la petición no es JSON válido.', 400);
  }

  const userId = (payload.user_id ?? '').trim();
  if (!UUID_RE.test(userId)) {
    return fail('invalid_user', 'El usuario indicado no es válido.', 400);
  }

  const patch: { role?: 'direccion' | 'asesor'; active?: boolean } = {};
  if (payload.role !== undefined) {
    if (payload.role !== 'direccion' && payload.role !== 'asesor') {
      return fail('invalid_role', 'El rol debe ser "direccion" o "asesor".', 400);
    }
    patch.role = payload.role;
  }
  if (payload.active !== undefined) {
    if (typeof payload.active !== 'boolean') {
      return fail('invalid_active', 'El estado activo debe ser booleano.', 400);
    }
    patch.active = payload.active;
  }
  if (Object.keys(patch).length === 0) {
    return fail('empty_patch', 'No se recibió ningún cambio para aplicar.', 400);
  }

  // --- 3) Reglas de negocio ------------------------------------------------
  if (userId === caller.user.id) {
    if (patch.role === 'asesor') {
      return fail('self_demotion', 'No puedes degradar tu propio rol de Dirección.', 400);
    }
    if (patch.active === false) {
      return fail('self_deactivation', 'No puedes desactivar tu propia sesión activa.', 400);
    }
  }

  // --- 4) Verificar el perfil destino ---------------------------------------
  const { data: target, error: targetError } = await admin
    .from('profiles')
    .select('id, role, active')
    .eq('id', userId)
    .maybeSingle();

  if (targetError) return fail('server_error', 'No se pudo verificar el usuario.', 500);
  if (!target) return fail('invalid_user', 'El usuario no pertenece al equipo interno.', 404);

  // No permitir quedarse sin Dirección activa.
  const pierdeDireccion =
    target.role === 'direccion' &&
    target.active === true &&
    (patch.role === 'asesor' || patch.active === false);

  if (pierdeDireccion) {
    const { count, error: countError } = await admin
      .from('profiles')
      .select('id', { count: 'exact', head: true })
      .eq('role', 'direccion')
      .eq('active', true);

    if (countError) return fail('server_error', 'No se pudo verificar la Dirección.', 500);
    if ((count ?? 0) <= 1) {
      return fail(
        'last_direccion',
        'Debe existir al menos una cuenta de Dirección activa.',
        400,
      );
    }
  }

  // --- 5) Aplicar el cambio -------------------------------------------------
  const { data: updated, error: updateError } = await admin
    .from('profiles')
    .update(patch)
    .eq('id', userId)
    .select('id, full_name, email, role, active')
    .single();

  if (updateError) {
    return fail('update_failed', updateError.message ?? 'No se pudo actualizar el usuario.', 400);
  }

  return json({ ok: true, profile: updated });
});
