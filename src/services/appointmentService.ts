/**
 * appointmentService — programación y consulta de citas/visitas.
 *
 * FASE 6, Misión 38.
 */
import { supabase } from './supabaseClient';
import type {
  Tables,
  TablesInsert,
  TablesUpdate,
} from '../types/database.types';
import { ServiceError } from './propertyService';

type AppointmentRow = Tables<'appointments'>;
type AppointmentInsert = TablesInsert<'appointments'>;
type AppointmentUpdate = TablesUpdate<'appointments'>;

export interface AppointmentFilters {
  agentId?: string;
  propertyId?: string;
  leadId?: string;
  status?: AppointmentRow['status'];
  /** Rango temporal (ISO). */
  from?: string;
  to?: string;
}

/** Crea una cita/visita. */
export async function createAppointment(
  payload: AppointmentInsert,
): Promise<AppointmentRow> {
  const { data, error } = await supabase
    .from('appointments')
    .insert(payload)
    .select('*')
    .single();
  if (error) {
    throw new ServiceError('No se pudo agendar la cita.', error.code, error);
  }
  return data as AppointmentRow;
}

/** Lista citas con filtros (agenda del asesor, por propiedad, etc.). */
export async function listAppointments(
  filters: AppointmentFilters = {},
): Promise<AppointmentRow[]> {
  let query = supabase
    .from('appointments')
    .select('*')
    .order('scheduled_at', { ascending: true });

  if (filters.agentId) query = query.eq('agent_id', filters.agentId);
  if (filters.propertyId) query = query.eq('property_id', filters.propertyId);
  if (filters.leadId) query = query.eq('lead_id', filters.leadId);
  if (filters.status) query = query.eq('status', filters.status);
  if (filters.from) query = query.gte('scheduled_at', filters.from);
  if (filters.to) query = query.lte('scheduled_at', filters.to);

  const { data, error } = await query;
  if (error) {
    throw new ServiceError('No se pudieron obtener las citas.', error.code, error);
  }
  return (data ?? []) as AppointmentRow[];
}

/** Obtiene una cita por id. */
export async function getAppointment(id: string): Promise<AppointmentRow | null> {
  const { data, error } = await supabase
    .from('appointments')
    .select('*')
    .eq('id', id)
    .maybeSingle();
  if (error) {
    throw new ServiceError('No se pudo obtener la cita.', error.code, error);
  }
  return (data as AppointmentRow | null) ?? null;
}

/** Actualiza una cita (reprogramar, cambiar estado, notas). */
export async function updateAppointment(
  id: string,
  patch: AppointmentUpdate,
): Promise<AppointmentRow> {
  const { data, error } = await supabase
    .from('appointments')
    .update(patch)
    .eq('id', id)
    .select('*')
    .single();
  if (error) {
    throw new ServiceError('No se pudo actualizar la cita.', error.code, error);
  }
  return data as AppointmentRow;
}

/** Cancela una cita (cambio de estado a 'cancelled'). */
export async function cancelAppointment(id: string): Promise<AppointmentRow> {
  return updateAppointment(id, { status: 'cancelled' });
}

/** Elimina una cita por id. */
export async function deleteAppointment(id: string): Promise<void> {
  const { error } = await supabase.from('appointments').delete().eq('id', id);
  if (error) {
    throw new ServiceError('No se pudo eliminar la cita.', error.code, error);
  }
}
