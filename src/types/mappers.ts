/**
 * Mapeadores entre las filas de la base de datos (PostgreSQL / Supabase) y las
 * interfaces de dominio que consumen los componentes React (`src/types/domain.ts`).
 *
 * Objetivo (FASE 5, Misión 34): mantener compatibilidad total con la UI actual
 * SIN modificar las interfaces de dominio ni el diseño visual. La base de datos
 * usa `snake_case` en inglés; el dominio usa `camelCase` en español.
 *
 * Reglas de negocio preservadas:
 * - `property_private` sólo se mapea cuando se dispone de los datos privados
 *   (staff autorizado). Los campos privados nunca deben exponerse públicamente.
 */
import type {
  TableRowProperties,
  TableRowPropertyPrivate,
  TableRowPropertyImage,
  TableRowLeads,
  TableRowProfiles,
  TableRowSettings,
} from './database.types';
import type {
  Property,
  PublicProperty,
  PropertyPhoto,
  PropertyType,
  OperationType,
  PropertyStatus,
  LeadStatus,
  UserRole,
  PropertyDraftRevision,
} from './domain';

// ─── Enums: DB (inglés/minúsculas) → Dominio (español) ────────────────────────

const PROPERTY_TYPE_TO_DOMAIN: Record<TableRowProperties['property_type'], PropertyType> = {
  casa: 'Casa',
  departamento: 'Departamento',
  terreno: 'Terreno',
  oficina: 'Oficina',
  local: 'Local',
  bodega: 'Bodega',
};

const OPERATION_TO_DOMAIN: Record<TableRowProperties['operation'], OperationType> = {
  venta: 'Venta',
  renta: 'Renta',
  preventa: 'Preventa',
};

const STATUS_TO_DOMAIN: Record<TableRowProperties['status'], PropertyStatus> = {
  draft: 'Borrador',
  published: 'Disponible',
  negotiation: 'En negociación',
  reserved: 'Apartada',
  sold: 'Vendida',
  rented: 'Rentada',
  archived: 'Retirada',
};

const LEAD_STATUS_TO_DOMAIN: Record<TableRowLeads['status'], LeadStatus> = {
  new: 'Nuevo',
  contacted: 'En contacto',
  appointment: 'En contacto',
  qualified: 'Atendido',
  closed: 'Atendido',
  discarded: 'Descartado',
};

const ROLE_TO_DOMAIN: Record<TableRowProfiles['role'], UserRole> = {
  direccion: 'Direccion',
  asesor: 'Asesor',
};

// ─── Enums: Dominio (español) → DB (inglés/minúsculas) ────────────────────────

export const propertyTypeToDb = (t: PropertyType): TableRowProperties['property_type'] =>
  (Object.keys(PROPERTY_TYPE_TO_DOMAIN) as TableRowProperties['property_type'][]).find(
    (k) => PROPERTY_TYPE_TO_DOMAIN[k] === t,
  ) ?? 'casa';

export const operationToDb = (o: OperationType): TableRowProperties['operation'] =>
  (Object.keys(OPERATION_TO_DOMAIN) as TableRowProperties['operation'][]).find(
    (k) => OPERATION_TO_DOMAIN[k] === o,
  ) ?? 'venta';

export const statusToDb = (s: PropertyStatus): TableRowProperties['status'] =>
  (Object.keys(STATUS_TO_DOMAIN) as TableRowProperties['status'][]).find(
    (k) => STATUS_TO_DOMAIN[k] === s,
  ) ?? 'draft';

export const leadStatusToDb = (s: LeadStatus): TableRowLeads['status'] =>
  (Object.keys(LEAD_STATUS_TO_DOMAIN) as TableRowLeads['status'][]).find(
    (k) => LEAD_STATUS_TO_DOMAIN[k] === s,
  ) ?? 'new';

export const roleToDb = (r: UserRole): TableRowProfiles['role'] =>
  r === 'Direccion' ? 'direccion' : 'asesor';

// ─── Imágenes ────────────────────────────────────────────────────────────────

/** Construye la URL pública de una imagen a partir de su `storage_path`. */
function imageUrl(storagePath: string): string {
  // Si ya es una URL absoluta (p. ej. semilla/datos heredados), se respeta.
  if (/^https?:\/\//i.test(storagePath)) return storagePath;
  return storagePath;
}

export function mapImage(image: TableRowPropertyImage): PropertyPhoto {
  return {
    id: image.id,
    url: imageUrl(image.storage_path),
    orden: image.position,
    esPortada: image.is_cover,
  };
}

// ─── Propiedad pública (proyección sanitizada) ───────────────────────────────

export function mapPublicProperty(
  row: TableRowProperties,
  images: TableRowPropertyImage[] = [],
): PublicProperty {
  return {
    id: row.id,
    folio: row.slug,
    titulo: row.title,
    tipo: PROPERTY_TYPE_TO_DOMAIN[row.property_type],
    operacion: OPERATION_TO_DOMAIN[row.operation],
    precio: Number(row.price),
    zonaPublica: row.neighborhood ?? row.city,
    ubicacionPublica: {
      lat: row.latitude ?? 0,
      lng: row.longitude ?? 0,
      radioAproxMetros: 350,
    },
    recamaras: row.bedrooms,
    banos: row.bathrooms,
    m2Terreno: row.land_area,
    m2Construccion: row.construction_area,
    estacionamientos: row.parking_spaces,
    alturaLibre: null,
    descripcion: row.description,
    fotos: [...images]
      .sort((a, b) => a.position - b.position)
      .map(mapImage),
    estado: STATUS_TO_DOMAIN[row.status],
    destacada: row.featured,
    publicadaEn: row.updated_at,
  };
}

// ─── Propiedad completa (staff autorizado) ───────────────────────────────────

export function mapProperty(
  row: TableRowProperties,
  images: TableRowPropertyImage[] = [],
  priv?: TableRowPropertyPrivate | null,
  pendingRevision?: PropertyDraftRevision | null,
): Property {
  return {
    id: row.id,
    folio: row.slug,
    titulo: row.title,
    tipo: PROPERTY_TYPE_TO_DOMAIN[row.property_type],
    operacion: OPERATION_TO_DOMAIN[row.operation],
    precio: Number(row.price),
    zonaPublica: row.neighborhood ?? row.city,
    ubicacionPublica: {
      lat: row.latitude ?? 0,
      lng: row.longitude ?? 0,
      radioAproxMetros: 350,
    },
    direccionPrivada: priv?.exact_address ?? row.public_address ?? '',
    propietarioNombre: priv?.owner_name ?? '',
    propietarioTelefono: priv?.owner_phone ?? '',
    exclusividad: priv?.exclusivity ?? false,
    comisionPorcentaje: priv?.commission_percentage ?? 0,
    recamaras: row.bedrooms,
    banos: row.bathrooms,
    m2Terreno: row.land_area,
    m2Construccion: row.construction_area,
    estacionamientos: row.parking_spaces,
    alturaLibre: null,
    descripcion: row.description,
    fotos: [...images]
      .sort((a, b) => a.position - b.position)
      .map(mapImage),
    estado: STATUS_TO_DOMAIN[row.status],
    destacada: row.featured,
    mostrarCerradaPublicamente: false,
    creadaEn: row.created_at,
    publicadaEn: row.updated_at,
    creadaPorId: row.agent_id ?? '',
    pendingRevision: pendingRevision ?? null,
  };
}

// ─── Lead ───────────────────────────────────────────────────────────────────

export function mapLeadToRequest(
  row: TableRowLeads,
  extra: {
    folio?: string;
    zona?: string;
    tipo?: PropertyType;
    precioAproximado?: number;
    historial?: { fecha: string; accion: string; usuario: string }[];
  } = {},
) {
  return {
    id: row.id,
    folio: extra.folio ?? row.id,
    nombre: row.name,
    telefono: row.phone,
    zona: extra.zona ?? '',
    tipo: extra.tipo ?? 'Casa',
    precioAproximado: extra.precioAproximado ?? 0,
    estado: LEAD_STATUS_TO_DOMAIN[row.status],
    notasSeguimiento: row.message ?? '',
    asesorAsignadoId: row.agent_id,
    creadaEn: row.created_at,
    emailNotificado: true,
    idempotencyKey: row.id,
    historial: extra.historial ?? [],
  };
}

// ─── Settings ───────────────────────────────────────────────────────────────

export function mapSettingsToRecord(
  rows: TableRowSettings[],
): Record<string, unknown> {
  return rows.reduce<Record<string, unknown>>((acc, row) => {
    acc[row.key] = row.value;
    return acc;
  }, {});
}

export { ROLE_TO_DOMAIN };
