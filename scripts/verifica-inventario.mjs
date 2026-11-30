/**
 * verifica-inventario.mjs — FASE 14, Misión 69
 * ---------------------------------------------------------------------------
 * Verifica (sólo lectura) la correcta asociación de galerías, ubicaciones,
 * precios y estados del inventario sembrado en PostgreSQL por la migración
 * 20260101001800_seed_inventory.sql.
 *
 * Uso (server-side / CLI, NUNCA en el frontend):
 *   SUPABASE_URL=https://<ref>.supabase.co \
 *   SUPABASE_SERVICE_ROLE_KEY=<service_role> \
 *   node scripts/verifica-inventario.mjs
 *
 * Requiere variable de entorno; la service_role NUNCA se commitea ni se expone
 * al cliente. Sólo lee datos para validar el seed.
 */
import { createClient } from '@supabase/supabase-js';

const URL = process.env.SUPABASE_URL;
const KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!URL || !KEY) {
  console.error('❌ Define SUPABASE_URL y SUPABASE_SERVICE_ROLE_KEY (solo entorno servidor).');
  process.exit(1);
}

const supabase = createClient(URL, KEY, { auth: { persistSession: false } });

// Slugs esperados del inventario semilla (15 inmuebles).
const EXPECTED_SLUGS = Array.from({ length: 15 }, (_, i) => `lobr-2026-${String(i + 1).padStart(4, '0')}`);

let failures = 0;
function check(cond, msg) {
  if (cond) {
    console.log(`  ✅ ${msg}`);
  } else {
    console.log(`  ❌ ${msg}`);
    failures++;
  }
}

async function main() {
  console.log('▶ Verificando inventario inicial…\n');

  // 1) Conteo de propiedades y cobertura de slugs.
  const { data: props, error: pErr } = await supabase
    .from('properties')
    .select('id,slug,title,price,currency,status,latitude,longitude,operation,property_type');
  if (pErr) throw pErr;
  console.log(`• Propiedades encontradas: ${props.length}`);
  check(props.length === 15, `Se esperaban 15 propiedades (obtenidas ${props.length})`);
  const slugs = new Set(props.map((p) => p.slug));
  const missingSlugs = EXPECTED_SLUGS.filter((s) => !slugs.has(s));
  check(missingSlugs.length === 0, `Todos los slugs presentes${missingSlugs.length ? ` (faltan: ${missingSlugs.join(', ')})` : ''}`);

  // 2) Ubicaciones: lat/lng plausibles dentro del área de SLP (rango amplio).
  const badGeo = props.filter(
    (p) =>
      p.latitude == null ||
      p.longitude == null ||
      Number(p.latitude) < 20 ||
      Number(p.latitude) > 24 ||
      Number(p.longitude) < -103 ||
      Number(p.longitude) > -99,
  );
  check(badGeo.length === 0, `Coordenadas válidas y dentro de SLP${badGeo.length ? ` (fuera de rango: ${badGeo.map((p) => p.slug).join(', ')})` : ''}`);

  // 3) Precios: positivos y con moneda MXN.
  const badPrice = props.filter((p) => !(Number(p.price) > 0) || p.currency !== 'MXN');
  check(badPrice.length === 0, `Precios > 0 y moneda MXN${badPrice.length ? ` (inválidos: ${badPrice.map((p) => p.slug).join(', ')})` : ''}`);

  // 4) Estados: todos dentro del enum permitido.
  const validStatus = new Set(['draft', 'published', 'negotiation', 'reserved', 'sold', 'rented', 'archived']);
  const badStatus = props.filter((p) => !validStatus.has(p.status));
  check(badStatus.length === 0, `Estados válidos${badStatus.length ? ` (inválidos: ${badStatus.map((p) => p.slug).join(', ')})` : ''}`);
  const published = props.filter((p) => p.status === 'published').length;
  console.log(`  ℹ Propiedades publicadas: ${published}`);

  // 5) Galerías: cada propiedad tiene imágenes y exactamente una portada.
  const { data: imgs, error: iErr } = await supabase
    .from('property_images')
    .select('property_id,is_cover,position,storage_path');
  if (iErr) throw iErr;
  console.log(`• Imágenes encontradas: ${imgs.length}`);
  const byProp = new Map();
  for (const im of imgs) {
    const arr = byProp.get(im.property_id) ?? [];
    arr.push(im);
    byProp.set(im.property_id, arr);
  }
  const propsWithoutImages = props.filter((p) => !byProp.has(p.id));
  check(propsWithoutImages.length === 0, `Todas las propiedades tienen galería${propsWithoutImages.length ? ` (sin imágenes: ${propsWithoutImages.map((p) => p.slug).join(', ')})` : ''}`);

  const multiCover = props.filter((p) => (byProp.get(p.id) ?? []).filter((im) => im.is_cover).length > 1);
  check(multiCover.length === 0, `Portada única por propiedad${multiCover.length ? ` (múltiples portadas: ${multiCover.map((p) => p.slug).join(', ')})` : ''}`);

  const noCover = props.filter((p) => {
    const list = byProp.get(p.id) ?? [];
    return list.length > 0 && list.filter((im) => im.is_cover).length === 0;
  });
  check(noCover.length === 0, `Cada galería con portada${noCover.length ? ` (sin portada: ${noCover.map((p) => p.slug).join(', ')})` : ''}`);

  // 6) storage_path único global (constraint) y no vacío.
  const paths = imgs.map((i) => i.storage_path);
  const dupPaths = paths.filter((p, i) => paths.indexOf(p) !== i);
  check(dupPaths.length === 0, `storage_path únicos (sin duplicados)${dupPaths.length ? ` (dup: ${[...new Set(dupPaths)].slice(0, 3).join(', ')})` : ''}`);
  check(paths.every((p) => typeof p === 'string' && p.length > 0), 'storage_path no vacíos');

  // 7) Datos privados 1:1 con propiedades (para staff).
  const { data: privs, error: prErr } = await supabase
    .from('property_private')
    .select('property_id,owner_phone,commission_percentage');
  if (prErr) throw prErr;
  console.log(`• Registros privados: ${privs.length}`);
  check(privs.length === 15, `Fila privada por propiedad (esperadas 15, obtenidas ${privs.length})`);
  const phoneOk = privs.every((p) => /^\+?[0-9 ()\-]{7,20}$/.test(p.owner_phone));
  check(phoneOk, 'Teléfonos de propietario con formato válido');
  const commOk = privs.every((p) => Number(p.commission_percentage) >= 0 && Number(p.commission_percentage) <= 100);
  check(commOk, 'Comisiones dentro de rango 0–100');

  console.log('\n─────────────────────────────────────────');
  if (failures === 0) {
    console.log('✅ Verificación completa: inventario consistente.');
  } else {
    console.log(`❌ ${failures} verificación(es) fallaron. Revisa el seed y re-ejecuta.`);
    process.exit(2);
  }
}

main().catch((err) => {
  console.error('❌ Error al verificar:', err?.message ?? err);
  process.exit(1);
});
