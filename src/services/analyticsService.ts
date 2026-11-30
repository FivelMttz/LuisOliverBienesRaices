/**
 * analyticsService — registro y agregación de eventos de navegación.
 *
 * FASE 6, Misión 40.
 */
import { supabase } from './supabaseClient';
import { isSupabaseConfigured } from './supabaseClient';
import type {
  Tables,
  TablesInsert,
} from '../types/database.types';
import { ServiceError } from './propertyService';

type EventRow = Tables<'analytics_events'>;
type EventInsert = TablesInsert<'analytics_events'>;

export type AnalyticsEventType = EventRow['event_type'];

/**
 * FASE 13, Misión 66: mapea los tipos de evento del dominio a los del enum de BD.
 * Devuelve `null` para eventos que no tienen equivalente persistible
 * (p. ej. `filter_applied`), de modo que sólo se guardan localmente.
 */
export function mapDomainEventType(
  domainType: string,
): AnalyticsEventType | null {
  switch (domainType) {
    case 'site_visit':
      return 'site_visit';
    case 'property_view':
      return 'property_view';
    case 'favorite_add':
    case 'favorite_remove':
    case 'favorite':
      return 'favorite';
    case 'whatsapp_click':
      return 'whatsapp_click';
    case 'call_click':
      return 'call_click';
    case 'lead_submitted':
      return 'lead_submitted';
    default:
      return null; // filter_applied y otros eventos sólo locales.
  }
}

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

/**
 * FASE 13, Misión 66: registro de telemetría "best-effort".
 * - No-op si Supabase no está configurado (la app funciona sin backend).
 * - Nunca lanza: los fallos se silencian para no afectar la experiencia pública.
 * Devuelve `true` si el evento se envió, `false` en caso contrario.
 */
export async function trackEventSafe(payload: EventInsert): Promise<boolean> {
  if (!isSupabaseConfigured()) return false;
  try {
    const { error } = await supabase.from('analytics_events').insert(payload);
    if (error) return false;
    return true;
  } catch {
    // Silencioso: la analítica nunca debe romper la navegación del visitante.
    return false;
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

// -----------------------------------------------------------------------------
// FASE 13 — Misión 67: métricas agregadas para el Tablero de Indicadores.
// Consultan las vistas creadas en la migración 20260101001700. Son no-throwing
// y devuelven estructuras vacías si Supabase no está configurado o falla.
// -----------------------------------------------------------------------------

export interface DashboardTotals {
  byType: Record<string, number>;
  totalEvents: number;
  totalLeads: number;
}

/** Totales por tipo de evento (tarjetas KPI). Best-effort. */
export async function getTotalsByType(): Promise<EventTypeSummary[]> {
  if (!isSupabaseConfigured()) return [];
  try {
    const { data, error } = await supabase
      .from('analytics_totals_by_type')
      .select('event_type,total');
    if (error) return [];
    return ((data ?? []) as { event_type: AnalyticsEventType; total: number }[]).map((r) => ({
      eventType: r.event_type,
      total: Number(r.total) || 0,
    }));
  } catch {
    return [];
  }
}

/** Conteo diario por tipo de evento. Best-effort. */
export async function getDailySummary(): Promise<
  { day: string; eventType: AnalyticsEventType; total: number }[]
> {
  if (!isSupabaseConfigured()) return [];
  try {
    const { data, error } = await supabase
      .from('analytics_daily_summary')
      .select('day,event_type,total')
      .order('day', { ascending: false })
      .limit(366);
    if (error) return [];
    return ((data ?? []) as { day: string; event_type: AnalyticsEventType; total: number }[]).map(
      (r) => ({ day: r.day, eventType: r.event_type, total: Number(r.total) || 0 }),
    );
  } catch {
    return [];
  }
}

/** Engagement por propiedad. Best-effort. */
export async function getPropertyEngagement(): Promise<
  {
    propertyId: string;
    views: number;
    favorites: number;
    whatsappClicks: number;
    callClicks: number;
    totalEvents: number;
  }[]
> {
  if (!isSupabaseConfigured()) return [];
  try {
    const { data, error } = await supabase
      .from('property_engagement')
      .select('property_id,views,favorites,whatsapp_clicks,call_clicks,total_events')
      .order('total_events', { ascending: false })
      .limit(200);
    if (error) return [];
    return (
      (data ?? []) as {
        property_id: string | null;
        views: number;
        favorites: number;
        whatsapp_clicks: number;
        call_clicks: number;
        total_events: number;
      }[]
    )
      .filter((r) => r.property_id != null)
      .map((r) => ({
        propertyId: r.property_id as string,
        views: Number(r.views) || 0,
        favorites: Number(r.favorites) || 0,
        whatsappClicks: Number(r.whatsapp_clicks) || 0,
        callClicks: Number(r.call_clicks) || 0,
        totalEvents: Number(r.total_events) || 0,
      }));
  } catch {
    return [];
  }
}

/** Totales consolidados del tablero. Best-effort. */
export async function getDashboardTotals(): Promise<DashboardTotals> {
  const byTypeArr = await getTotalsByType();
  const byType: Record<string, number> = {};
  let totalEvents = 0;
  for (const t of byTypeArr) {
    byType[t.eventType] = t.total;
    totalEvents += t.total;
  }
  let totalLeads = 0;
  if (isSupabaseConfigured()) {
    try {
      const { count, error } = await supabase
        .from('leads')
        .select('*', { count: 'exact', head: true });
      if (!error) totalLeads = count ?? 0;
    } catch {
      // ignore
    }
  }
  return { byType, totalEvents, totalLeads };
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
