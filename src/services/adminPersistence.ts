/**
 * adminPersistence — capa de "write-through" para el panel administrativo.
 *
 * FASE 8 (Misiones 47–50).
 *
 * Objetivo: reflejar en PostgreSQL (vía los servicios de la FASE 6) las
 * mutaciones que el panel ya realiza sobre el estado local (localStorage).
 * El estado local sigue siendo la fuente de verdad para la UI, de modo que:
 *   - La interfaz NO cambia.
 *   - El RBAC existente se respeta (se evalúa antes de llamar aquí).
 *   - Si Supabase no está configurado o falla, todo sigue funcionando en local.
 *
 * Estas funciones NUNCA lanzan: registran el fallo de forma discreta para no
 * romper la experiencia del panel. Devuelven `true` si persistió en Supabase.
 */
import { isSupabaseCatalogEnabled } from './catalogSource';
import { createProperty, updateProperty } from './propertyService';
import { createProfile, updateProfile, setProfileActive, setProfileRole } from './profileService';
import { createLead, updateLead } from './leadService';
import { upsertManySettings } from './settingsService';
import type {
  TablesInsert,
  TablesUpdate,
  Json,
} from '../types/database.types';
import {
  propertyTypeToDb,
  operationToDb,
  statusToDb,
  leadStatusToDb,
  roleToDb,
} from '../types/mappers';
import type { Property, LeadRequest, StaffUser, UserRole, SiteConfig } from '../types/domain';

function enabled(): boolean {
  return isSupabaseCatalogEnabled();
}

/** Logging discreto: no rompe la UI si una escritura remota falla. */
function warn(context: string, err: unknown): void {
  if (import.meta.env.DEV) {
    // eslint-disable-next-line no-console
    console.warn(`[adminPersistence] ${context}`, err);
  }
}

/** Genera un slug válido a partir del folio o título. */
function toSlug(input: string): string {
  return (
    input
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 80) || `prop-${Date.now()}`
  );
}

// ─── Propiedades (Misión 47) ─────────────────────────────────────────────────

/** Construye el payload de inserción de una propiedad de dominio → DB. */
function toPropertyInsert(p: Property): TablesInsert<'properties'> {
  return {
    title: p.titulo,
    slug: toSlug(p.folio || p.titulo),
    description: p.descripcion,
    operation: operationToDb(p.operacion),
    property_type: propertyTypeToDb(p.tipo),
    price: p.precio,
    currency: 'MXN',
    bedrooms: p.recamaras,
    bathrooms: p.banos,
    parking_spaces: p.estacionamientos,
    construction_area: p.m2Construccion,
    land_area: p.m2Terreno,
    city: p.zonaPublica,
    state: 'San Luis Potosí',
    neighborhood: p.zonaPublica,
    public_address: null,
    latitude: p.ubicacionPublica.lat || null,
    longitude: p.ubicacionPublica.lng || null,
    status: statusToDb(p.estado),
    featured: p.destacada,
    agent_id: null,
  };
}

/** Construye el payload de actualización de una propiedad de dominio → DB. */
function toPropertyUpdate(p: Property): TablesUpdate<'properties'> {
  const insert = toPropertyInsert(p) as TablesUpdate<'properties'>;
  // No actualizamos el slug en updates para preservar la URL pública estable.
  delete (insert as { slug?: string }).slug;
  return insert;
}

/** Persiste (crea o actualiza) una propiedad del dominio en Supabase. */
export async function persistProperty(property: Property, isNew: boolean): Promise<boolean> {
  if (!enabled()) return false;
  try {
    if (isNew) {
      await createProperty(toPropertyInsert(property));
    } else {
      await updateProperty(property.id, toPropertyUpdate(property));
    }
    return true;
  } catch (err) {
    warn('persistProperty', err);
    return false;
  }
}

/** Persiste un cambio de estado de propiedad. */
export async function persistPropertyStatus(
  property: Pick<Property, 'id' | 'estado' | 'destacada'>,
): Promise<boolean> {
  if (!enabled()) return false;
  try {
    await updateProperty(property.id, {
      status: statusToDb(property.estado),
      featured: property.destacada,
    });
    return true;
  } catch (err) {
    warn('persistPropertyStatus', err);
    return false;
  }
}

// ─── Leads (Misión 48) ───────────────────────────────────────────────────────

/** Persiste un lead creado desde el sitio público en Supabase. */
export async function persistLead(lead: LeadRequest): Promise<boolean> {
  if (!enabled()) return false;
  try {
    // FASE 12, Misión 63: capturamos el contexto completo del formulario público
    // en `message` (zona, tipo, precio aproximado) para la bandeja del panel.
    const contextParts = [
      lead.zona ? `Zona: ${lead.zona}` : '',
      lead.tipo ? `Tipo: ${lead.tipo}` : '',
      lead.precioAproximado ? `Precio aprox.: ${lead.precioAproximado}` : '',
      lead.notasSeguimiento || '',
    ].filter(Boolean);
    await createLead({
      name: lead.nombre,
      phone: lead.telefono,
      email: null,
      message: contextParts.join(' · ') || null,
      source: 'web',
      status: 'new',
    });
    return true;
  } catch (err) {
    warn('persistLead', err);
    return false;
  }
}

/** Persiste la actualización de un lead (estado / asignación / notas). */
export async function persistLeadUpdate(
  leadId: string,
  updates: {
    estado?: LeadRequest['estado'];
    notasSeguimiento?: string;
    asesorAsignadoId?: string | null;
  },
): Promise<boolean> {
  if (!enabled()) return false;
  try {
    const patch: TablesUpdate<'leads'> = {};
    if (updates.estado) patch.status = leadStatusToDb(updates.estado);
    if (updates.asesorAsignadoId !== undefined) patch.agent_id = updates.asesorAsignadoId;
    if (updates.notasSeguimiento !== undefined) patch.message = updates.notasSeguimiento;
    if (Object.keys(patch).length === 0) return true;
    await updateLead(leadId, patch);
    return true;
  } catch (err) {
    warn('persistLeadUpdate', err);
    return false;
  }
}

// ─── Usuarios internos (Misión 49) ───────────────────────────────────────────

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Persiste un perfil interno en Supabase.
 * NOTA: `profiles.id` referencia `auth.users`; sólo se intenta cuando el id es
 * un UUID real (no los ids locales `usr-*`). La creación de cuentas de Auth se
 * cubre en la FASE 9.
 */
export async function persistProfile(profile: StaffUser): Promise<boolean> {
  if (!enabled()) return false;
  if (!UUID_RE.test(profile.id)) {
    // Id local (no Auth): no hay usuario auth.users al que enlazar todavía.
    return false;
  }
  try {
    await createProfile({
      id: profile.id,
      full_name: profile.nombre,
      email: profile.email,
      role: roleToDb(profile.rol),
      active: profile.activo,
    });
    return true;
  } catch (err) {
    // Si ya existe, intentamos update.
    try {
      await updateProfile(profile.id, {
        full_name: profile.nombre,
        role: roleToDb(profile.rol),
        active: profile.activo,
      });
      return true;
    } catch (err2) {
      warn('persistProfile', err2 ?? err);
      return false;
    }
  }
}

/** Persiste la activación/desactivación de un perfil. */
export async function persistProfileActive(userId: string, active: boolean): Promise<boolean> {
  if (!enabled() || !UUID_RE.test(userId)) return false;
  try {
    await setProfileActive(userId, active);
    return true;
  } catch (err) {
    warn('persistProfileActive', err);
    return false;
  }
}

/** Persiste el cambio de rol de un perfil. */
export async function persistProfileRole(userId: string, rol: UserRole): Promise<boolean> {
  if (!enabled() || !UUID_RE.test(userId)) return false;
  try {
    await setProfileRole(userId, roleToDb(rol));
    return true;
  } catch (err) {
    warn('persistProfileRole', err);
    return false;
  }
}

// ─── Configuración (Misión 50) ───────────────────────────────────────────────

/** Persiste la configuración del sitio en la tabla `settings` (clave-valor). */
export async function persistSiteConfig(config: SiteConfig): Promise<boolean> {
  if (!enabled()) return false;
  try {
    await upsertManySettings({
      site_config: config as unknown as Json,
    });
    return true;
  } catch (err) {
    warn('persistSiteConfig', err);
    return false;
  }
}
