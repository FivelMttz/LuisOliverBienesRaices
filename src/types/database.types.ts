/**
 * Tipos del esquema de base de datos.
 *
 * Reflejan las tablas, columnas, relaciones y restricciones definidas en
 * `docs/database-design.md` y en las migraciones de `supabase/migrations/`.
 *
 * Formato compatible con Supabase CLI (`supabase gen types typescript`).
 * Permite tipar el cliente como `SupabaseClient<Database>` (FASE 5, Misión 33).
 *
 * NOTA: generado manualmente porque el proyecto aún no está vinculado a una
 * instancia remota. Al vincular (FASE 16) puede regenerarse con la CLI; la
 * estructura seguirá siendo equivalente.
 */

export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[];

export interface Database {
  public: {
    Tables: {
      profiles: {
        Row: {
          id: string;
          full_name: string;
          email: string;
          role: 'direccion' | 'asesor';
          active: boolean;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id: string;
          full_name: string;
          email: string;
          role?: 'direccion' | 'asesor';
          active?: boolean;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          full_name?: string;
          email?: string;
          role?: 'direccion' | 'asesor';
          active?: boolean;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'profiles_id_fkey';
            columns: ['id'];
            isOneToOne: true;
            referencedRelation: 'users';
            referencedColumns: ['id'];
          },
        ];
      };
      properties: {
        Row: {
          id: string;
          title: string;
          slug: string;
          description: string;
          operation: 'venta' | 'renta' | 'preventa';
          property_type:
            | 'casa'
            | 'departamento'
            | 'terreno'
            | 'oficina'
            | 'local'
            | 'bodega';
          price: number;
          currency: 'MXN' | 'USD';
          bedrooms: number | null;
          bathrooms: number | null;
          parking_spaces: number | null;
          construction_area: number | null;
          land_area: number | null;
          city: string;
          state: string;
          neighborhood: string | null;
          public_address: string | null;
          latitude: number | null;
          longitude: number | null;
          status:
            | 'draft'
            | 'published'
            | 'negotiation'
            | 'reserved'
            | 'sold'
            | 'rented'
            | 'archived';
          featured: boolean;
          agent_id: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          title: string;
          slug: string;
          description: string;
          operation: 'venta' | 'renta' | 'preventa';
          property_type:
            | 'casa'
            | 'departamento'
            | 'terreno'
            | 'oficina'
            | 'local'
            | 'bodega';
          price: number;
          currency?: 'MXN' | 'USD';
          bedrooms?: number | null;
          bathrooms?: number | null;
          parking_spaces?: number | null;
          construction_area?: number | null;
          land_area?: number | null;
          city: string;
          state: string;
          neighborhood?: string | null;
          public_address?: string | null;
          latitude?: number | null;
          longitude?: number | null;
          status?:
            | 'draft'
            | 'published'
            | 'negotiation'
            | 'reserved'
            | 'sold'
            | 'rented'
            | 'archived';
          featured?: boolean;
          agent_id?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          title?: string;
          slug?: string;
          description?: string;
          operation?: 'venta' | 'renta' | 'preventa';
          property_type?:
            | 'casa'
            | 'departamento'
            | 'terreno'
            | 'oficina'
            | 'local'
            | 'bodega';
          price?: number;
          currency?: 'MXN' | 'USD';
          bedrooms?: number | null;
          bathrooms?: number | null;
          parking_spaces?: number | null;
          construction_area?: number | null;
          land_area?: number | null;
          city?: string;
          state?: string;
          neighborhood?: string | null;
          public_address?: string | null;
          latitude?: number | null;
          longitude?: number | null;
          status?:
            | 'draft'
            | 'published'
            | 'negotiation'
            | 'reserved'
            | 'sold'
            | 'rented'
            | 'archived';
          featured?: boolean;
          agent_id?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'properties_agent_id_fkey';
            columns: ['agent_id'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
        ];
      };
      property_private: {
        Row: {
          property_id: string;
          exact_address: string;
          owner_name: string;
          owner_phone: string;
          owner_email: string | null;
          commission_percentage: number;
          exclusivity: boolean;
          private_notes: string | null;
        };
        Insert: {
          property_id: string;
          exact_address: string;
          owner_name: string;
          owner_phone: string;
          owner_email?: string | null;
          commission_percentage?: number;
          exclusivity?: boolean;
          private_notes?: string | null;
        };
        Update: {
          property_id?: string;
          exact_address?: string;
          owner_name?: string;
          owner_phone?: string;
          owner_email?: string | null;
          commission_percentage?: number;
          exclusivity?: boolean;
          private_notes?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: 'property_private_property_id_fkey';
            columns: ['property_id'];
            isOneToOne: true;
            referencedRelation: 'properties';
            referencedColumns: ['id'];
          },
        ];
      };
      property_images: {
        Row: {
          id: string;
          property_id: string;
          storage_path: string;
          alt_text: string | null;
          position: number;
          is_cover: boolean;
          created_at: string;
        };
        Insert: {
          id?: string;
          property_id: string;
          storage_path: string;
          alt_text?: string | null;
          position?: number;
          is_cover?: boolean;
          created_at?: string;
        };
        Update: {
          id?: string;
          property_id?: string;
          storage_path?: string;
          alt_text?: string | null;
          position?: number;
          is_cover?: boolean;
          created_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'property_images_property_id_fkey';
            columns: ['property_id'];
            isOneToOne: false;
            referencedRelation: 'properties';
            referencedColumns: ['id'];
          },
        ];
      };
      leads: {
        Row: {
          id: string;
          property_id: string | null;
          agent_id: string | null;
          name: string;
          email: string | null;
          phone: string;
          message: string | null;
          source: 'web' | 'whatsapp' | 'phone' | 'referral' | 'social' | 'other';
          status:
            | 'new'
            | 'contacted'
            | 'appointment'
            | 'qualified'
            | 'closed'
            | 'discarded';
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          property_id?: string | null;
          agent_id?: string | null;
          name: string;
          email?: string | null;
          phone: string;
          message?: string | null;
          source?: 'web' | 'whatsapp' | 'phone' | 'referral' | 'social' | 'other';
          status?:
            | 'new'
            | 'contacted'
            | 'appointment'
            | 'qualified'
            | 'closed'
            | 'discarded';
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          property_id?: string | null;
          agent_id?: string | null;
          name?: string;
          email?: string | null;
          phone?: string;
          message?: string | null;
          source?: 'web' | 'whatsapp' | 'phone' | 'referral' | 'social' | 'other';
          status?:
            | 'new'
            | 'contacted'
            | 'appointment'
            | 'qualified'
            | 'closed'
            | 'discarded';
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'leads_property_id_fkey';
            columns: ['property_id'];
            isOneToOne: false;
            referencedRelation: 'properties';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'leads_agent_id_fkey';
            columns: ['agent_id'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
        ];
      };
      appointments: {
        Row: {
          id: string;
          property_id: string;
          lead_id: string;
          agent_id: string | null;
          scheduled_at: string;
          status:
            | 'scheduled'
            | 'confirmed'
            | 'completed'
            | 'no_show'
            | 'cancelled';
          notes: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          property_id: string;
          lead_id: string;
          agent_id?: string | null;
          scheduled_at: string;
          status?:
            | 'scheduled'
            | 'confirmed'
            | 'completed'
            | 'no_show'
            | 'cancelled';
          notes?: string | null;
          created_at?: string;
        };
        Update: {
          id?: string;
          property_id?: string;
          lead_id?: string;
          agent_id?: string | null;
          scheduled_at?: string;
          status?:
            | 'scheduled'
            | 'confirmed'
            | 'completed'
            | 'no_show'
            | 'cancelled';
          notes?: string | null;
          created_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'appointments_property_id_fkey';
            columns: ['property_id'];
            isOneToOne: false;
            referencedRelation: 'properties';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'appointments_lead_id_fkey';
            columns: ['lead_id'];
            isOneToOne: false;
            referencedRelation: 'leads';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'appointments_agent_id_fkey';
            columns: ['agent_id'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
        ];
      };
      property_status_history: {
        Row: {
          id: string;
          property_id: string;
          previous_status:
            | 'draft'
            | 'published'
            | 'negotiation'
            | 'reserved'
            | 'sold'
            | 'rented'
            | 'archived'
            | null;
          new_status:
            | 'draft'
            | 'published'
            | 'negotiation'
            | 'reserved'
            | 'sold'
            | 'rented'
            | 'archived';
          changed_by: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          property_id: string;
          previous_status?:
            | 'draft'
            | 'published'
            | 'negotiation'
            | 'reserved'
            | 'sold'
            | 'rented'
            | 'archived'
            | null;
          new_status:
            | 'draft'
            | 'published'
            | 'negotiation'
            | 'reserved'
            | 'sold'
            | 'rented'
            | 'archived';
          changed_by?: string | null;
          created_at?: string;
        };
        Update: {
          id?: string;
          property_id?: string;
          previous_status?:
            | 'draft'
            | 'published'
            | 'negotiation'
            | 'reserved'
            | 'sold'
            | 'rented'
            | 'archived'
            | null;
          new_status?:
            | 'draft'
            | 'published'
            | 'negotiation'
            | 'reserved'
            | 'sold'
            | 'rented'
            | 'archived';
          changed_by?: string | null;
          created_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'property_status_history_property_id_fkey';
            columns: ['property_id'];
            isOneToOne: false;
            referencedRelation: 'properties';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'property_status_history_changed_by_fkey';
            columns: ['changed_by'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
        ];
      };
      settings: {
        Row: {
          id: string;
          key: string;
          value: Json;
          updated_at: string;
        };
        Insert: {
          id?: string;
          key: string;
          value: Json;
          updated_at?: string;
        };
        Update: {
          id?: string;
          key?: string;
          value?: Json;
          updated_at?: string;
        };
        Relationships: [];
      };
      analytics_events: {
        Row: {
          id: string;
          property_id: string | null;
          event_type:
            | 'site_visit'
            | 'property_view'
            | 'favorite'
            | 'whatsapp_click'
            | 'call_click'
            | 'lead_submitted';
          source: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          property_id?: string | null;
          event_type:
            | 'site_visit'
            | 'property_view'
            | 'favorite'
            | 'whatsapp_click'
            | 'call_click'
            | 'lead_submitted';
          source?: string | null;
          created_at?: string;
        };
        Update: {
          id?: string;
          property_id?: string | null;
          event_type?:
            | 'site_visit'
            | 'property_view'
            | 'favorite'
            | 'whatsapp_click'
            | 'call_click'
            | 'lead_submitted';
          source?: string | null;
          created_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'analytics_events_property_id_fkey';
            columns: ['property_id'];
            isOneToOne: false;
            referencedRelation: 'properties';
            referencedColumns: ['id'];
          },
        ];
      };
    };
    Views: Record<string, never>;
    Functions: {
      set_updated_at: {
        Args: Record<string, never>;
        Returns: unknown;
      };
    };
    Enums: Record<string, never>;
    CompositeTypes: Record<string, never>;
  };
}

// ─── Helpers de conveniencia para acceso tipado ──────────────────────────────
type PublicSchema = Database['public'];

/** Fila completa de una tabla. */
export type Tables<T extends keyof PublicSchema['Tables']> =
  PublicSchema['Tables'][T]['Row'];

/** Payload de inserción de una tabla. */
export type TablesInsert<T extends keyof PublicSchema['Tables']> =
  PublicSchema['Tables'][T]['Insert'];

/** Payload de actualización de una tabla. */
export type TablesUpdate<T extends keyof PublicSchema['Tables']> =
  PublicSchema['Tables'][T]['Update'];

// ─── Alias directos por tabla (para mapeadores de dominio) ───────────────────
export type TableRowProfiles = Tables<'profiles'>;
export type TableRowProperties = Tables<'properties'>;
export type TableRowPropertyPrivate = Tables<'property_private'>;
export type TableRowPropertyImage = Tables<'property_images'>;
export type TableRowLeads = Tables<'leads'>;
export type TableRowAppointments = Tables<'appointments'>;
export type TableRowPropertyStatusHistory = Tables<'property_status_history'>;
export type TableRowSettings = Tables<'settings'>;
export type TableRowAnalyticsEvents = Tables<'analytics_events'>;
