/**
 * test-rls.mjs — FASE 15, Misión 71
 * ---------------------------------------------------------------------------
 * Verifica que las políticas RLS impidan accesos indebidos a datos privados.
 *
 * Dos modos:
 *   A) ESTÁTICO (siempre, sin red): confirma que las migraciones RLS existen y
 *      contienen las políticas clave (anon sin acceso a property_private,
 *      lectura sólo de publicadas, etc.).
 *   B) DINÁMICO (si hay credenciales): con la clave ANON comprueba que:
 *      - anon NO puede leer property_private (0 filas / error),
 *      - anon NO puede leer propiedades no publicadas,
 *      - anon NO puede insertar un lead con agent_id asignado ni status != new,
 *      - anon SÍ puede leer settings y propiedades publicadas,
 *      - anon NO puede escribir en properties.
 *
 * Uso (servidor/CI):
 *   # sólo estático:
 *   node scripts/test-rls.mjs
 *   # estático + dinámico:
 *   SUPABASE_URL=... SUPABASE_ANON_KEY=<anon> node scripts/test-rls.mjs
 */
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { createClient } from '@supabase/supabase-js';

let failures = 0;
function ok(cond, msg) {
  if (cond) console.log(`  ✅ ${msg}`);
  else { console.log(`  ❌ ${msg}`); failures++; }
}

// ── A) Verificación ESTÁTICA de migraciones RLS ────────────────────────────
function staticAudit() {
  console.log('▶ A) Auditoría estática de políticas RLS (migraciones)');
  const dir = 'supabase/migrations';
  let files = [];
  try {
    files = readdirSync(dir).filter((f) => f.includes('rls'));
  } catch {
    ok(false, `no se pudo leer ${dir}`);
    return;
  }
  const all = files.map((f) => readFileSync(join(dir, f), 'utf8')).join('\n');

  ok(files.length >= 4, `existen migraciones RLS (${files.length} archivos)`);
  ok(/enable row level security/i.test(all), 'RLS habilitado (enable row level security)');

  // property_private: NUNCA política para anon.
  const ppFile = files.find((f) => f.includes('property_private'));
  const pp = ppFile ? readFileSync(join(dir, ppFile), 'utf8') : '';
  ok(/property_private_asesor_read/.test(pp), 'property_private: política de lectura para asesor/dirección');
  ok(/drop policy if exists "property_private_anon_read"/.test(pp), 'property_private: se elimina cualquier acceso anon (limpieza defensiva)');
  ok(!/to anon[^;]*property_private/i.test(pp), 'property_private: sin GRANT explícito a anon');

  // properties anon: sólo published.
  ok(/properties_anon_read_published[\s\S]*status = 'published'/.test(all), 'properties: anon sólo lee status = published');

  // leads anon: sólo INSERT con status=new y agent_id null.
  ok(/leads_anon_insert[\s\S]*status = 'new'[\s\S]*agent_id is null/.test(all), 'leads: anon sólo INSERT con status=new y agent_id null');

  // settings anon: lectura.
  ok(/settings_anon_read/.test(all), 'settings: lectura pública definida');

  // Auth-only policies usan helper is_direccion / owns_property.
  ok(/is_direccion\(\)/.test(all) && /owns_property\(/.test(all), 'políticas staff usan helpers is_direccion()/owns_property()');
}

// ── B) Verificación DINÁMICA con clave anon ────────────────────────────────
async function dynamicAudit() {
  const URL = process.env.SUPABASE_URL;
  const ANON = process.env.SUPABASE_ANON_KEY;
  if (!URL || !ANON) {
    console.log('\n▶ B) Auditoría dinámica: OMITIDA (sin SUPABASE_URL/SUPABASE_ANON_KEY).');
    return;
  }
  if (ANON.includes('service_role')) {
    console.log('\n▶ B) Auditoría dinámica: OMITIDA (ANON es service_role; usa la clave pública).');
    return;
  }
  console.log('\n▶ B) Auditoría dinámica (clave ANON)');
  const anon = createClient(URL, ANON, { auth: { persistSession: false } });

  // anon NO debe poder leer property_private (RLS → 0 filas o error).
  const { data: priv, error: privErr } = await anon
    .from('property_private')
    .select('property_id,owner_name,owner_phone')
    .limit(1);
  ok(privErr ? true : (priv ?? []).length === 0, 'anon NO lee property_private (sin filas o denegado)');

  // anon NO ve propiedades no publicadas.
  const { data: drafts } = await anon
    .from('properties')
    .select('id,status')
    .neq('status', 'published');
  ok((drafts ?? []).length === 0, 'anon NO ve propiedades no publicadas');

  // anon SÍ lee propiedades publicadas y settings.
  const { data: pub } = await anon.from('properties').select('id').eq('status', 'published').limit(1);
  ok(Array.isArray(pub), 'anon SÍ lee propiedades publicadas');
  const { error: setErr } = await anon.from('settings').select('key').limit(1);
  ok(!setErr, 'anon SÍ lee settings (configuración pública)');

  // anon NO puede escribir en properties.
  const { error: writeErr } = await anon
    .from('properties')
    .insert({ title: 'x', slug: 'x-qa-blocked', description: 'x', operation: 'venta', property_type: 'casa', price: 1, city: 'SLP', state: 'SLP', status: 'published' });
  ok(!!writeErr, 'anon NO puede insertar en properties (denegado)');

  // anon NO puede auto-asignar un lead (agent_id no nulo) → debe fallar el WITH CHECK.
  const fakeAgent = '00000000-0000-0000-0000-000000000000';
  const { error: leadAgentErr } = await anon
    .from('leads')
    .insert({ name: 'QA bloqueado', phone: '444 000 0000', status: 'new', agent_id: fakeAgent, source: 'web' });
  ok(!!leadAgentErr, 'anon NO puede crear lead con agent_id asignado (RLS WITH CHECK)');

  // anon NO puede leer leads.
  const { data: leadsRead } = await anon.from('leads').select('id').limit(1);
  ok((leadsRead ?? []).length === 0, 'anon NO lee leads');
}

async function main() {
  staticAudit();
  await dynamicAudit();

  console.log('\n─────────────────────────────────────────');
  if (failures === 0) {
    console.log('✅ Auditoría RLS (M71): SIN HALLAZGOS.');
    process.exit(0);
  } else {
    console.log(`❌ ${failures} verificación(es) RLS fallaron (M71).`);
    process.exit(2);
  }
}

main().catch((err) => {
  console.error('❌ Error inesperado en auditoría RLS:', err?.message ?? err);
  process.exit(1);
});
