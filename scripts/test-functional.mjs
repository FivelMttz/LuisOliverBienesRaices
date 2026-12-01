/**
 * test-functional.mjs — FASE 15, Misión 70
 * ---------------------------------------------------------------------------
 * Pruebas funcionales END-TO-END contra una instancia Supabase real:
 *   1. Lectura pública del catálogo (status = 'published' visible por anon).
 *   2. Filtros reales (operación, tipo, precio, recámaras, búsqueda textual).
 *   3. Autenticación (signInWithPassword de Dirección de prueba).
 *   4. CRUD administrativo (crear → leer → actualizar estado → archivar/eliminar).
 *
 * Todas las operaciones usan el cliente oficial @supabase/supabase-js:
 *   - Lectura/filtros públicos con la clave ANON (igual que la app).
 *   - Auth con email/contraseña de un usuario de prueba de Dirección.
 *   - CRUD como el usuario autenticado (respeta RLS; NO se usa service_role
 *     para saltarse políticas — el objetivo es validar el flujo real).
 *
 * Uso (entorno de servidor / CI, NUNCA en el navegador):
 *   SUPABASE_URL=https://<ref>.supabase.co \
 *   SUPABASE_ANON_KEY=<anon/publishable> \
 *   TEST_DIRECCION_EMAIL=direccion-test@example.com \
 *   TEST_DIRECCION_PASSWORD=******** \
 *   node scripts/test-functional.mjs
 *
 * Salida: exit 0 si todas las pruebas pasan; exit 2 si alguna falla.
 */
import { createClient } from '@supabase/supabase-js';

const URL = process.env.SUPABASE_URL;
const ANON = process.env.SUPABASE_ANON_KEY;
const EMAIL = process.env.TEST_DIRECCION_EMAIL;
const PASSWORD = process.env.TEST_DIRECCION_PASSWORD;

function requireEnv() {
  const missing = [];
  if (!URL) missing.push('SUPABASE_URL');
  if (!ANON) missing.push('SUPABASE_ANON_KEY');
  if (!EMAIL) missing.push('TEST_DIRECCION_EMAIL');
  if (!PASSWORD) missing.push('TEST_DIRECCION_PASSWORD');
  if (missing.length) {
    console.error(`❌ Faltan variables de entorno: ${missing.join(', ')}`);
    process.exit(1);
  }
  if (ANON.includes('service_role')) {
    console.error('❌ SUPABASE_ANON_KEY no debe ser service_role (solo clave pública).');
    process.exit(1);
  }
}

let failures = 0;
function ok(cond, msg) {
  if (cond) console.log(`  ✅ ${msg}`);
  else {
    console.log(`  ❌ ${msg}`);
    failures++;
  }
}

async function main() {
  requireEnv();
  const anon = createClient(URL, ANON, { auth: { persistSession: false } });
  const authed = createClient(URL, ANON, { auth: { persistSession: false } });

  // ── 1) Lectura pública del catálogo publicado ────────────────────────────
  console.log('▶ 1) Lectura pública del catálogo');
  const { data: published, error: pErr } = await anon
    .from('properties')
    .select('id,status,operation,property_type,price,bedrooms,title,description')
    .eq('status', 'published')
    .limit(100);
  if (pErr) throw pErr;
  ok(Array.isArray(published), 'anon puede leer propiedades publicadas');
  ok((published ?? []).every((p) => p.status === 'published'), 'todas devueltas están published');

  // La consulta pública NO debe exponer borradores/archivadas ni precios propios de otros.
  const { data: anyStatus } = await anon.from('properties').select('status');
  ok((anyStatus ?? []).every((p) => p.status === 'published'), 'anon nunca ve propiedades no publicadas');

  // ── 2) Filtros reales ────────────────────────────────────────────────────
  console.log('\n▶ 2) Filtros');
  const ops = ['venta', 'renta', 'preventa'];
  for (const op of ops) {
    const { data, error } = await anon
      .from('properties')
      .select('operation')
      .eq('status', 'published')
      .eq('operation', op);
    if (error) { ok(false, `filtro operation=${op} no arroja error (${error.message})`); continue; }
    ok((data ?? []).every((r) => r.operation === op), `filtro operation=${op}`);
  }
  const { data: cheap } = await anon
    .from('properties')
    .select('price')
    .eq('status', 'published')
    .lte('price', 5000000)
    .gte('price', 0);
  ok((cheap ?? []).every((r) => Number(r.price) <= 5000000), 'filtro rango de precio (≤ 5,000,000)');

  const { data: byBeds } = await anon
    .from('properties')
    .select('bedrooms')
    .eq('status', 'published')
    .gte('bedrooms', 3);
  ok((byBeds ?? []).every((r) => (r.bedrooms ?? 0) >= 3), 'filtro recámaras (≥ 3)');

  const { data: search } = await anon
    .from('properties')
    .select('title,description')
    .eq('status', 'published')
    .or('title.ilike.%casa%,description.ilike.%casa%');
  ok(Array.isArray(search), 'búsqueda textual (ilike) responde sin error');

  // ── 3) Autenticación ─────────────────────────────────────────────────────
  console.log('\n▶ 3) Autenticación (Dirección de prueba)');
  const { data: authData, error: authErr } = await authed.auth.signInWithPassword({
    email: EMAIL.trim().toLowerCase(),
    password: PASSWORD,
  });
  ok(!authErr && !!authData?.session, `signInWithPassword ok${authErr ? ` (${authErr.message})` : ''}`);
  if (!authData?.session) {
    console.log('\n❌ Sin sesión no se pueden probar CRUD. Abortando.');
    return report();
  }

  // Perfil de Dirección: rol debe ser 'direccion'.
  const { data: prof } = await authed
    .from('profiles')
    .select('role,active,id')
    .eq('id', authData.user.id)
    .maybeSingle();
  ok(prof?.role === 'direccion', `perfil con rol direccion (obtenido: ${prof?.role ?? 'n/a'})`);

  // ── 4) CRUD administrativo (como usuario autenticado, respeta RLS) ───────
  console.log('\n▶ 4) CRUD administrativo');
  const testSlug = `lobr-test-${Date.now()}`;
  const insertPayload = {
    title: 'QA Inmueble de prueba',
    slug: testSlug,
    description: 'Registro temporal creado por el script de pruebas funcionales (M70).',
    operation: 'venta',
    property_type: 'casa',
    price: 1234567,
    currency: 'MXN',
    city: 'San Luis Potosí',
    state: 'San Luis Potosí',
    status: 'draft',
  };
  const { data: created, error: cErr } = await authed
    .from('properties')
    .insert(insertPayload)
    .select('*')
    .single();
  ok(!cErr && created?.id, `createProperty (crear borrador)${cErr ? ` (${cErr.message})` : ''}`);

  let createdId = created?.id;
  if (createdId) {
    const { data: upd, error: uErr } = await authed
      .from('properties')
      .update({ status: 'published' })
      .eq('id', createdId)
      .select('status')
      .single();
    ok(!uErr && upd?.status === 'published', `updateProperty (borrador → published)${uErr ? ` (${uErr.message})` : ''}`);

    // Visible por anon tras publicarse.
    const { data: vis } = await anon.from('properties').select('id').eq('id', createdId).maybeSingle();
    ok(!!vis, 'el inmueble publicado es visible por anon');

    // Archivar y eliminar (limpieza).
    await authed.from('properties').update({ status: 'archived' }).eq('id', createdId);
    const { data: seenAfterArchive } = await anon
      .from('properties')
      .select('id')
      .eq('id', createdId)
      .maybeSingle();
    ok(!seenAfterArchive, 'inmueble archivado deja de ser visible por anon');

    const { error: dErr } = await authed.from('properties').delete().eq('id', createdId);
    ok(!dErr, `deleteProperty (limpieza)${dErr ? ` (${dErr.message})` : ''}`);
    createdId = null;
  }

  await authed.auth.signOut();
  report();
}

function report() {
  console.log('\n─────────────────────────────────────────');
  if (failures === 0) {
    console.log('✅ Pruebas funcionales (M70): TODAS PASARON.');
    process.exit(0);
  } else {
    console.log(`❌ ${failures} prueba(s) fallaron (M70). Revisa arriba.`);
    process.exit(2);
  }
}

main().catch((err) => {
  console.error('❌ Error inesperado en pruebas funcionales:', err?.message ?? err);
  process.exit(1);
});
