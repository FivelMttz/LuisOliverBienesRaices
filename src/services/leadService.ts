/**
 * leadService — registro de prospectos, actualización de estados y asignación.
 *
 * FASE 6, Misión 37.
 */
import { supabase } from './supabaseClient';
import type {
  Tables,
  TablesInsert,
  TablesUpdate,
} from '../types/database.types';
import { ServiceError } from './propertyService';

type LeadRow = Tables<'leads'>;
type LeadInsert = TablesInsert<'leads'>;
type LeadUpdate = TablesUpdate<'leads'>;

export interface LeadListFilters {
  status?: LeadRow['status'];
  agentId?: string;
  propertyId?: string;
}

export interface LeadPagination {
  page?: number;
  pageSize?: number;
}

export interface PaginatedLeads {
  data: LeadRow[];
  page: number;
  pageSize: number;
  total: number;
  hasMore: boolean;
}

/**
 * Registra un prospecto (formulario público). Requiere `name` y `phone`.
 * `status` por defecto = 'new' y `source` por defecto = 'web' (definidos en BD).
 */
export async function createLead(payload: LeadInsert): Promise<LeadRow> {
  const { data, error } = await supabase
    .from('leads')
    .insert(payload)
    .select('*')
    .single();
  if (error) {
    throw new ServiceError('No se pudo registrar la solicitud.', error.code, error);
  }
  return data as LeadRow;
}

/** Lista prospectos con filtros y paginación (bandeja del panel). */
export async function listLeads(
  filters: LeadListFilters = {},
  pagination: LeadPagination = {},
): Promise<PaginatedLeads> {
  const page = Math.max(1, pagination.page ?? 1);
  const pageSize = Math.min(100, Math.max(1, pagination.pageSize ?? 20));
  const from = (page - 1) * pageSize;
  const to = from + pageSize - 1;

  let query = supabase
    .from('leads')
    .select('*', { count: 'exact' })
    .order('created_at', { ascending: false })
    .range(from, to);

  if (filters.status) query = query.eq('status', filters.status);
  if (filters.agentId) query = query.eq('agent_id', filters.agentId);
  if (filters.propertyId) query = query.eq('property_id', filters.propertyId);

  const { data, error, count } = await query;
  if (error) {
    throw new ServiceError('No se pudieron obtener las solicitudes.', error.code, error);
  }
  const rows = (data ?? []) as LeadRow[];
  return {
    data: rows,
    page,
    pageSize,
    total: count ?? rows.length,
    hasMore: from + rows.length < (count ?? 0),
  };
}

/** Obtiene un prospecto por id. */
export async function getLead(id: string): Promise<LeadRow | null> {
  const { data, error } = await supabase
    .from('leads')
    .select('*')
    .eq('id', id)
    .maybeSingle();
  if (error) {
    throw new ServiceError('No se pudo obtener la solicitud.', error.code, error);
  }
  return (data as LeadRow | null) ?? null;
}

/** Actualiza el estado de un prospecto. */
export async function updateLeadStatus(
  id: string,
  status: LeadRow['status'],
): Promise<LeadRow> {
  const { data, error } = await supabase
    .from('leads')
    .update({ status })
    .eq('id', id)
    .select('*')
    .single();
  if (error) {
    throw new ServiceError('No se pudo actualizar el estado.', error.code, error);
  }
  return data as LeadRow;
}

/** Asigna (o reasigna) un asesor a un prospecto. */
export async function assignLead(
  id: string,
  agentId: string | null,
): Promise<LeadRow> {
  const { data, error } = await supabase
    .from('leads')
    .update({ agent_id: agentId })
    .eq('id', id)
    .select('*')
    .single();
  if (error) {
    throw new ServiceError('No se pudo asignar el asesor.', error.code, error);
  }
  return data as LeadRow;
}

/** Actualización genérica (seguimiento / notas / mensaje). */
export async function updateLead(id: string, patch: LeadUpdate): Promise<LeadRow> {
  const { data, error } = await supabase
    .from('leads')
    .update(patch)
    .eq('id', id)
    .select('*')
    .single();
  if (error) {
    throw new ServiceError('No se pudo actualizar la solicitud.', error.code, error);
  }
  return data as LeadRow;
}
