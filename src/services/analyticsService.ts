/**
 * analyticsService — registro y agregación de eventos de navegación.
 *
 * FASE 6, Misión 40.
 */
import { supabase } from './supabaseClient';
import type {
  Tables,
  TablesInsert,
} from '../types/database.types';
import { ServiceError } from './propertyService';

type EventRow = Tables<'analytics_events'>;
type EventInsert = TablesInsert<'analytics_events'>;

export type AnalyticsEventType = EventRow['event_type'];

export interface AnalyticsFilter {
  eventType?: AnalyticsEventType;
  propertyId?: string;
  /** Rango temporal ISO. */
  from?: string;
  to?: string;
}

/** Registra un evento de navegación. */
export async function trackEvent(payload: EventInsert): Promise<void> {
  const { error } = await supabase.from('analytics_events').insert(payload);
  if (error) {
    throw new ServiceError('No se pudo registrar el evento.', error.code, error);
  }
}

/** Lista eventos con filtros (útil para inspección/depuración). */
export async function listEvents(
  filters: AnalyticsFilter = {},
  limit = 200,
): Promise<EventRow[]> {
  let query = supabase
    .from('analytics_events')
    .select('*')
    .order('created_at', { ascending: false })
    .limit(limit);

  if (filters.eventType) query = query.eq('event_type', filters.eventType);
  if (filters.propertyId) query = query.eq('property_id', filters.propertyId);
  if (filters.from) query = query.gte('created_at', filters.from);
  if (filters.to) query = query.lte('created_at', filters.to);

  const { data, error } = await query;
  if (error) {
    throw new ServiceError('No se pudieron obtener los eventos.', error.code, error);
  }
  return (data ?? []) as EventRow[];
}

/** Conteo total de eventos que cumplen el filtro. */
export async function countEvents(filters: AnalyticsFilter = {}): Promise<number> {
  let query = supabase
    .from('analytics_events')
    .select('*', { count: 'exact', head: true });

  if (filters.eventType) query = query.eq('event_type', filters.eventType);
  if (filters.propertyId) query = query.eq('property_id', filters.propertyId);
  if (filters.from) query = query.gte('created_at', filters.from);
  if (filters.to) query = query.lte('created_at', filters.to);

  const { count, error } = await query;
  if (error) {
    throw new ServiceError('No se pudo contar los eventos.', error.code, error);
  }
  return count ?? 0;
}

export interface EventTypeSummary {
  eventType: AnalyticsEventType;
  total: number;
}

/**
 * Resumen agregado por tipo de evento (alimenta el tablero).
 * Se calcula agrupando en cliente a partir de los eventos traídos en el rango.
 */
export async function summarizeByType(
  filters: AnalyticsFilter = {},
): Promise<EventTypeSummary[]> {
  const events = await listEvents(filters, 5000);
  const counts = new Map<AnalyticsEventType, number>();
  for (const e of events) {
    counts.set(e.event_type, (counts.get(e.event_type) ?? 0) + 1);
  }
  return Array.from(counts.entries()).map(([eventType, total]) => ({
    eventType,
    total,
  }));
}
