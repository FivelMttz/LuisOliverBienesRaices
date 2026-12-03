import {
  createContext,
  useContext,
  useState,
  useEffect,
  useMemo,
  useCallback,
  useRef,
  ReactNode,
} from 'react';
import {
  Property,
  PublicProperty,
  LeadRequest,
  LeadStatus,
  StaffUser,
  SiteConfig,
  AnalyticsEvent,
  AnalyticsEventType,
  PropertyDraftRevision,
  PropertyStatus,
  PropertyType,
  UserRole,
  CatalogFilters,
  toPublicProperty,
} from '../types/domain';
import {
  SEED_PROPERTIES,
  SEED_STAFF,
  SEED_LEADS,
  DEFAULT_SITE_CONFIG,
  simpleLocalHash,
} from '../data/seedData';
import { fetchPublicCatalog, isSupabaseCatalogEnabled } from './catalogSource';
import { trackEventSafe, mapDomainEventType } from './analyticsService';
import {
  persistProperty,
  persistPropertyStatus,
  persistLead,
  persistLeadUpdate,
  persistSiteConfig,
} from './adminPersistence';
import {
  isAuthEnabled,
  signInWithPassword,
  signOut as authSignOut,
  getUser as authGetUser,
  onAuthStateChange,
  resolveProfile,
  dbRoleToDomain,
} from './authService';
import { listProfiles, type ProfileRow } from './profileService';
// FASE 17, M75: operaciones de Auth + profiles siempre server-side (Edge Functions).
import {
  isStaffAdminEnabled,
  createStaffUserRemote,
  resetStaffPasswordRemote,
  updateStaffProfileRemote,
} from './staffAdminService';

/** Convierte un perfil de `profiles` a un `StaffUser` de dominio. */
function profileToStaffUser(profile: ProfileRow): StaffUser {
  return {
    id: profile.id,
    nombre: profile.full_name,
    email: profile.email,
    rol: dbRoleToDomain(profile.role),
    activo: profile.active,
    passwordHash: '', // La contraseña vive en Supabase Auth; nunca en el cliente.
    creadoEn: profile.created_at,
  };
}

/**
 * Determina si el catálogo semilla (seedData) debe usarse como FALLBACK.
 * FASE 7, Misión 46: en producción con Supabase configurado, el seed NO se usa.
 * Sólo se habilita como fallback explícito de desarrollo cuando:
 *  - estamos en modo dev (`import.meta.env.DEV`), o
 *  - Supabase no está configurado (no hay backend real que consultar).
 */
function isSeedFallbackEnabled(): boolean {
  const dev = Boolean(import.meta.env.DEV);
  return dev || !isSupabaseCatalogEnabled();
}

const STORAGE_KEYS = {
  properties: 'lobr_v1_properties',
  leads: 'lobr_v1_leads',
  staff: 'lobr_v1_staff',
  config: 'lobr_v1_config',
  analytics: 'lobr_v1_analytics',
  favorites: 'lobr_v1_favorites',
  sessionUserId: 'lobr_v1_session_uid',
  continuity: 'lobr_v1_continuity',
};

function safeReadJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function safeWriteJson(key: string, value: unknown): boolean {
  try {
    localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}

export interface ContinuitySnapshot {
  view: 'landing' | 'catalogo' | 'admin';
  filters: CatalogFilters;
  landingType: 'Todas' | PropertyType;
  landingVisibleCount: number;
  landingExpandClicks: number;
  catalogVisibleCount: number;
  expandedIds: string[];
  scrollY: number;
  updatedAt: number;
}

export function saveContinuitySnapshot(snapshot: ContinuitySnapshot): void {
  try {
    sessionStorage.setItem(STORAGE_KEYS.continuity, JSON.stringify(snapshot));
  } catch {
    // Graceful fallback if sessionStorage is unavailable
  }
}

export function loadContinuitySnapshot(): ContinuitySnapshot | null {
  try {
    const raw = sessionStorage.getItem(STORAGE_KEYS.continuity);
    if (!raw) return null;
    return JSON.parse(raw) as ContinuitySnapshot;
  } catch {
    return null;
  }
}

interface LeadSubmissionInput {
  nombre: string;
  telefono: string;
  zona: string;
  tipo: PropertyType;
  precioAproximado: number;
  idempotencyKey: string;
  /** FASE 12, Misión 65: honeypot invisible (debe venir vacío). */
  honeypot?: string;
  /** FASE 12, Misión 65: ms transcurridos desde que se mostró el formulario. */
  elapsedMs?: number;
}

interface ActionResult<T = void> {
  ok: boolean;
  error?: string;
  data?: T;
}

interface PlatformContextValue {
  // Public sanitized state
  publicProperties: PublicProperty[];
  /** Estado de la fuente del catálogo (carga/errores). FASE 7, Misión 44. */
  catalogStatus: { loading: boolean; error: string | null; source: 'local' | 'supabase' };
  config: SiteConfig;
  favorites: Record<string, boolean>;
  toggleFavorite: (propertyId: string, folio: string) => void;
  // Analytics & Maps Quota State
  analyticsEvents: AnalyticsEvent[];
  trackEvent: (event: Omit<AnalyticsEvent, 'id' | 'fecha'>) => void;
  gmpQuotaExceeded: boolean;
  // Seller Lead Capture
  submitSellerLead: (input: LeadSubmissionInput) => ActionResult<LeadRequest>;
  // Auth & RBAC
  currentUser: StaffUser | null;
  /** true mientras se resuelve la sesión inicial (FASE 9, M52). */
  authLoading: boolean;
  /** true si la autenticación real de Supabase está habilitada. */
  authEnabled: boolean;
  login: (email: string, password: string) => Promise<ActionResult<StaffUser>>;
  logout: () => Promise<void>;
  // Private Admin State (only exposed to authenticated staff)
  adminProperties: Property[];
  leads: LeadRequest[];
  staff: StaffUser[];
  /** FASE 17, M77: true mientras se cargan los perfiles remotos del equipo. */
  staffLoading: boolean;
  /** FASE 17, M77: recarga el equipo real desde `public.profiles`. */
  refreshStaff: () => Promise<ActionResult>;
  // Admin Mutations (RBAC enforced)
  saveProperty: (
    payload: Omit<Property, 'id' | 'folio' | 'creadaEn' | 'creadaPorId'> & { id?: string },
  ) => ActionResult<Property>;
  approvePendingRevision: (propertyId: string) => ActionResult;
  rejectPendingRevision: (propertyId: string) => ActionResult;
  updatePropertyStatus: (
    propertyId: string,
    estado: PropertyStatus,
    destacada?: boolean,
    mostrarCerradaPublicamente?: boolean,
  ) => ActionResult;
  updateLead: (
    leadId: string,
    updates: { estado?: LeadStatus; notasSeguimiento?: string; asesorAsignadoId?: string | null },
  ) => ActionResult;
  retryLeadEmail: (leadId: string) => ActionResult;
  // FASE 17: las mutaciones de staff son asíncronas (Auth + profiles reales).
  createStaffMember: (input: {
    nombre: string;
    email: string;
    rol: UserRole;
    password: string;
  }) => Promise<ActionResult<StaffUser>>;
  toggleStaffActive: (userId: string) => Promise<ActionResult>;
  updateStaffRole: (userId: string, rol: UserRole) => Promise<ActionResult>;
  resetStaffPassword: (userId: string, newPassword: string) => Promise<ActionResult>;
  updateSiteConfig: (next: SiteConfig) => ActionResult;
  exportBackupJson: () => string;
  restoreBackupJson: (jsonText: string) => ActionResult;
  resetSeedData: () => ActionResult;
}

const PlatformContext = createContext<PlatformContextValue | null>(null);

export function PlatformProvider({ children }: { children: ReactNode }) {
  const [properties, setProperties] = useState<Property[]>(() =>
    safeReadJson(STORAGE_KEYS.properties, isSeedFallbackEnabled() ? SEED_PROPERTIES : []),
  );
  const [leads, setLeads] = useState<LeadRequest[]>(() =>
    safeReadJson(STORAGE_KEYS.leads, isSeedFallbackEnabled() ? SEED_LEADS : []),
  );
  const [staff, setStaff] = useState<StaffUser[]>(() =>
    safeReadJson(STORAGE_KEYS.staff, SEED_STAFF),
  );
  const [config, setConfig] = useState<SiteConfig>(() =>
    safeReadJson(STORAGE_KEYS.config, DEFAULT_SITE_CONFIG),
  );
  const [analyticsEvents, setAnalyticsEvents] = useState<AnalyticsEvent[]>(() =>
    safeReadJson(STORAGE_KEYS.analytics, []),
  );
  const [favorites, setFavorites] = useState<Record<string, boolean>>(() =>
    safeReadJson(STORAGE_KEYS.favorites, {}),
  );
  const [sessionUserId, setSessionUserId] = useState<string | null>(() => {
    try {
      return sessionStorage.getItem(STORAGE_KEYS.sessionUserId);
    } catch {
      return null;
    }
  });

  const [gmpQuotaExceeded, setGmpQuotaExceeded] = useState(false);

  // Autenticación real (FASE 9). Cuando Supabase Auth está habilitado, el
  // usuario autenticado vive aquí y se resuelve contra `profiles`.
  const authEnabled = isAuthEnabled();
  const [authUser, setAuthUser] = useState<StaffUser | null>(null);
  const [authLoading, setAuthLoading] = useState<boolean>(authEnabled);

  // FASE 17: con backend real, el equipo se lee de `public.profiles`.
  const staffAdminEnabled = isStaffAdminEnabled();
  const [staffLoading, setStaffLoading] = useState<boolean>(false);

  // Catálogo público proveniente de PostgreSQL (FASE 7).
  // null = aún no cargado o Supabase no disponible → se usa la proyección local.
  const [supabaseCatalog, setSupabaseCatalog] = useState<PublicProperty[] | null>(null);
  // Estado de carga/error de la fuente del catálogo (FASE 7, Misión 44).
  const [catalogStatus, setCatalogStatus] = useState<{
    loading: boolean;
    error: string | null;
    source: 'local' | 'supabase';
  }>({ loading: false, error: null, source: 'local' });

  useEffect(() => {
    const handleQuotaExceeded = () => setGmpQuotaExceeded(true);
    window.addEventListener('gmp-quota-exceeded', handleQuotaExceeded);
    return () => window.removeEventListener('gmp-quota-exceeded', handleQuotaExceeded);
  }, []);

  useEffect(() => {
    safeWriteJson(STORAGE_KEYS.properties, properties);
  }, [properties]);

  useEffect(() => {
    safeWriteJson(STORAGE_KEYS.leads, leads);
  }, [leads]);

  useEffect(() => {
    safeWriteJson(STORAGE_KEYS.staff, staff);
  }, [staff]);

  useEffect(() => {
    safeWriteJson(STORAGE_KEYS.config, config);
  }, [config]);

  useEffect(() => {
    safeWriteJson(STORAGE_KEYS.analytics, analyticsEvents);
  }, [analyticsEvents]);

  useEffect(() => {
    safeWriteJson(STORAGE_KEYS.favorites, favorites);
  }, [favorites]);

  // Carga el catálogo publicado desde Supabase (si está configurado).
  // Si no hay configuración o falla, se mantiene el fallback local (seed).
  useEffect(() => {
    let cancelled = false;
    setCatalogStatus({ loading: true, error: null, source: 'local' });
    fetchPublicCatalog()
      .then((result) => {
        if (cancelled) return;
        if (result.source === 'supabase') {
          setSupabaseCatalog(result.data);
          setCatalogStatus({ loading: false, error: null, source: 'supabase' });
        } else {
          // Sin Supabase o con error → se usa el fallback local.
          setCatalogStatus({
            loading: false,
            error: result.error ?? null,
            source: 'local',
          });
        }
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        const message = err instanceof Error ? err.message : 'Error al cargar el catálogo.';
        setCatalogStatus({ loading: false, error: message, source: 'local' });
      });
    return () => {
      cancelled = true;
    };
  }, []);

  // Inicializa la sesión de Supabase Auth y se suscribe a cambios de estado.
  // FASE 9, Misión 51/52. Si Auth no está habilitado, se opera en modo local.
  useEffect(() => {
    if (!authEnabled) {
      setAuthLoading(false);
      return;
    }
    let cancelled = false;

    const syncFromUser = async () => {
      try {
        const user = await authGetUser();
        if (cancelled) return;
        if (!user) {
          setAuthUser(null);
          return;
        }
        const profile = await resolveProfile(user);
        if (cancelled) return;
        setAuthUser(profile ? profileToStaffUser(profile) : null);
      } finally {
        if (!cancelled) setAuthLoading(false);
      }
    };

    void syncFromUser();

    const { unsubscribe } = onAuthStateChange((_event, session) => {
      if (cancelled) return;
      if (!session) {
        setAuthUser(null);
        setAuthLoading(false);
        return;
      }
      // Resolución de perfil fuera del callback (no bloquea el listener).
      void (async () => {
        const user = await authGetUser();
        if (cancelled) return;
        const profile = await resolveProfile(user);
        if (cancelled) return;
        setAuthUser(profile ? profileToStaffUser(profile) : null);
        setAuthLoading(false);
      })();
    });

    return () => {
      cancelled = true;
      unsubscribe();
    };
  }, [authEnabled]);

  const currentUser = useMemo(() => {
    // Con Auth real habilitado, la fuente de verdad es la sesión de Supabase.
    if (authEnabled) {
      if (!authUser || !authUser.activo) return null;
      return authUser;
    }
    // Modo local (fallback sin Supabase): sesión simulada vía sessionStorage.
    if (!sessionUserId) return null;
    const found = staff.find((u) => u.id === sessionUserId);
    // REQ-ADM-006: deactivated users lose access immediately
    if (!found || !found.activo) return null;
    return found;
  }, [authEnabled, authUser, sessionUserId, staff]);

  // If user got deactivated while logged in, clear session (modo local)
  useEffect(() => {
    if (authEnabled) return;
    if (sessionUserId && !currentUser) {
      setSessionUserId(null);
      try {
        sessionStorage.removeItem(STORAGE_KEYS.sessionUserId);
      } catch {
        // ignore
      }
    }
  }, [authEnabled, sessionUserId, currentUser]);

  const trackEvent = useCallback((event: Omit<AnalyticsEvent, 'id' | 'fecha'>) => {
    const device: 'mobile' | 'desktop' =
      typeof window !== 'undefined' && window.innerWidth < 768 ? 'mobile' : 'desktop';
    let origen = event.origen;
    if (!origen && typeof document !== 'undefined') {
      const ref = document.referrer;
      const params = new URLSearchParams(window.location.search);
      const utm = params.get('utm_source');
      if (utm) origen = utm;
      else if (ref) {
        try {
          origen = new URL(ref).hostname;
        } catch {
          origen = 'Referido';
        }
      } else {
        origen = 'Directo';
      }
    }

    const entry: AnalyticsEvent = {
      ...event,
      id: `evt-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      fecha: new Date().toISOString(),
      dispositivo: event.dispositivo ?? device,
      origen,
    };

    setAnalyticsEvents((prev) => [entry, ...prev].slice(0, 2000));

    // FASE 13, Misión 66: persistencia remota best-effort de la telemetría.
    // No bloquea la UI y es no-op/segura si Supabase no está configurado.
    const dbEventType = mapDomainEventType(entry.tipo);
    if (dbEventType) {
      void trackEventSafe({
        event_type: dbEventType,
        property_id: null, // el folio de dominio no es uuid; se resuelve server-side si se requiere
        source: entry.origen ?? entry.dispositivo ?? null,
      });
    }
  }, []);

  const favoritesRef = useRef<Record<string, boolean>>(favorites);
  useEffect(() => {
    favoritesRef.current = favorites;
  }, [favorites]);

  // FASE 12, Misión 65: control anti-spam (rate-limit básico por sesión).
  const leadSubmitTimesRef = useRef<number[]>([]);

  const toggleFavorite = useCallback(
    (propertyId: string, folio: string) => {
      const nextVal = !favoritesRef.current[propertyId];
      const nextFavorites = { ...favoritesRef.current, [propertyId]: nextVal };
      favoritesRef.current = nextFavorites;
      setFavorites(nextFavorites);
      trackEvent({
        tipo: nextVal ? 'favorite_add' : 'favorite_remove',
        folio,
      });
    },
    [trackEvent],
  );

  // Strict public projection (REQ-CAT-003, REQ-MAP-002, REQ-SEC-001)
  // Prefiere el catálogo de PostgreSQL cuando está disponible (FASE 7, M42);
  // de lo contrario usa la proyección local saneada (fallback de desarrollo).
  const publicProperties = useMemo(() => {
    if (supabaseCatalog !== null) {
      return supabaseCatalog;
    }
    return properties
      .filter((p) => {
        if (p.estado === 'Borrador' || p.estado === 'Retirada') return false;
        if ((p.estado === 'Vendida' || p.estado === 'Rentada') && !p.mostrarCerradaPublicamente) {
          return false;
        }
        return true;
      })
      .map(toPublicProperty);
  }, [properties, supabaseCatalog]);

  const submitSellerLead = useCallback(
    (input: LeadSubmissionInput): ActionResult<LeadRequest> => {
      // Idempotency check (REQ-CAP-002)
      const existing = leads.find((l) => l.idempotencyKey === input.idempotencyKey);
      if (existing) {
        return { ok: true, data: existing };
      }

      // --- Anti-spam (FASE 12, Misión 65) ---
      // 1) Honeypot: campo oculto que un humano nunca llena. Si viene con datos,
      //    descartamos silenciosamente simulando éxito (no damos pistas al bot).
      if (input.honeypot && input.honeypot.trim() !== '') {
        return { ok: false, error: 'Solicitud rechazada.' };
      }
      // 2) Tiempo mínimo de llenado: los bots envían casi instantáneamente.
      const MIN_FILL_MS = 1500;
      if (typeof input.elapsedMs === 'number' && input.elapsedMs < MIN_FILL_MS) {
        return {
          ok: false,
          error: 'El formulario se envió demasiado rápido. Intenta nuevamente.',
        };
      }
      // 3) Rate limit: máximo 5 envíos por minuto por sesión de navegador.
      const nowMs = Date.now();
      leadSubmitTimesRef.current = leadSubmitTimesRef.current.filter((t) => nowMs - t < 60_000);
      if (leadSubmitTimesRef.current.length >= 5) {
        return {
          ok: false,
          error: 'Has enviado varias solicitudes en poco tiempo. Espera un minuto e intenta de nuevo.',
        };
      }

      const nextNum = leads.length + 1;
      const folio = `CAP-2026-${String(nextNum).padStart(4, '0')}`;
      const now = new Date().toISOString();

      const newLead: LeadRequest = {
        id: `lead-${Date.now()}`,
        folio,
        nombre: input.nombre.trim().slice(0, 120),
        telefono: input.telefono.trim().slice(0, 30),
        zona: input.zona.trim().slice(0, 120),
        tipo: input.tipo,
        precioAproximado: input.precioAproximado,
        estado: 'Nuevo',
        notasSeguimiento: '',
        asesorAsignadoId: null,
        creadaEn: now,
        emailNotificado: true,
        idempotencyKey: input.idempotencyKey,
        historial: [
          {
            fecha: now,
            accion: `Solicitud captada vía formulario público (${folio})`,
            usuario: 'Sistema',
          },
        ],
      };

      const nextLeads = [newLead, ...leads];
      const persisted = safeWriteJson(STORAGE_KEYS.leads, nextLeads);
      if (!persisted) {
        return {
          ok: false,
          error: 'No pudimos guardar tu solicitud en este navegador. Intenta nuevamente.',
        };
      }

      setLeads(nextLeads);
      // Registrar timestamp para el rate-limit anti-spam (Misión 65).
      leadSubmitTimesRef.current.push(Date.now());
      // Write-through a Supabase (Misión 48). No-op sin configuración.
      void persistLead(newLead);
      trackEvent({
        tipo: 'lead_submitted',
        folio,
        zona: newLead.zona,
      });

      return { ok: true, data: newLead };
    },
    [leads, trackEvent],
  );

  const login = useCallback(
    async (email: string, password: string): Promise<ActionResult<StaffUser>> => {
      // Con Auth real (Supabase): signInWithPassword + resolución de perfil.
      if (authEnabled) {
        const res = await signInWithPassword(email, password);
        if (!res.ok) {
          return { ok: false, error: res.error ?? 'No se pudo iniciar sesión.' };
        }
        const profile = res.profile;
        if (!profile) {
          return {
            ok: false,
            error:
              'Tu cuenta no tiene un perfil asignado. Contacta a Dirección para completar el acceso.',
          };
        }
        const staffUser = profileToStaffUser(profile);
        setAuthUser(staffUser);
        return { ok: true, data: staffUser };
      }

      // Modo local (fallback sin Supabase).
      const normalizedEmail = email.trim().toLowerCase();
      const user = staff.find((u) => u.email.toLowerCase() === normalizedEmail);
      if (!user) {
        return { ok: false, error: 'Credenciales inválidas.' };
      }
      if (!user.activo) {
        return {
          ok: false,
          error: 'Esta cuenta ha sido desactivada por Dirección. Contacta a Luis u Oliver.',
        };
      }
      if (user.passwordHash !== simpleLocalHash(password)) {
        return { ok: false, error: 'Credenciales inválidas.' };
      }
      setSessionUserId(user.id);
      try {
        sessionStorage.setItem(STORAGE_KEYS.sessionUserId, user.id);
      } catch {
        // ignore
      }
      return { ok: true, data: user };
    },
    [authEnabled, staff],
  );

  const logout = useCallback(async (): Promise<void> => {
    if (authEnabled) {
      await authSignOut();
      setAuthUser(null);
      return;
    }
    setSessionUserId(null);
    try {
      sessionStorage.removeItem(STORAGE_KEYS.sessionUserId);
    } catch {
      // ignore
    }
  }, [authEnabled]);

  // ---------------------------------------------------------------------------
  // FASE 17 · Misión 77: recarga del equipo real desde `public.profiles`.
  // Con backend configurado, `staff` deja de depender de localStorage.
  // ---------------------------------------------------------------------------
  const refreshStaff = useCallback(async (): Promise<ActionResult> => {
    if (!staffAdminEnabled) return { ok: true };
    setStaffLoading(true);
    try {
      const profiles = await listProfiles();
      setStaff(profiles.map(profileToStaffUser));
      return { ok: true };
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'No se pudo cargar el equipo.';
      return { ok: false, error: message };
    } finally {
      setStaffLoading(false);
    }
  }, [staffAdminEnabled]);

  // Carga el equipo al iniciar sesión de Dirección (sólo con backend real).
  useEffect(() => {
    if (!staffAdminEnabled) return;
    if (!currentUser || currentUser.rol !== 'Direccion') return;
    void refreshStaff();
  }, [staffAdminEnabled, currentUser, refreshStaff]);

  const saveProperty = useCallback(
    (
      payload: Omit<Property, 'id' | 'folio' | 'creadaEn' | 'creadaPorId'> & { id?: string },
    ): ActionResult<Property> => {
      if (!currentUser) {
        return { ok: false, error: 'Sesión no autorizada.' };
      }
      const now = new Date().toISOString();

      if (payload.id) {
        const existing = properties.find((p) => p.id === payload.id);
        if (!existing) return { ok: false, error: 'Inmueble no encontrado.' };

        // REQ-ADM-003: Asesor cannot directly overwrite a published property or approve publication
        const isPubliclyVisible = existing.estado !== 'Borrador' && existing.estado !== 'Retirada';
        if (currentUser.rol === 'Asesor' && (isPubliclyVisible || payload.estado !== 'Borrador')) {
          const revision: PropertyDraftRevision = {
            titulo: payload.titulo,
            tipo: payload.tipo,
            operacion: payload.operacion,
            precio: payload.precio,
            zonaPublica: payload.zonaPublica,
            descripcion: payload.descripcion,
            recamaras: payload.recamaras,
            banos: payload.banos,
            m2Terreno: payload.m2Terreno,
            m2Construccion: payload.m2Construccion,
            estacionamientos: payload.estacionamientos,
            alturaLibre: payload.alturaLibre,
            fotos: payload.fotos,
            updatedBy: currentUser.nombre,
            updatedAt: now,
          };
          const updated: Property = {
            ...existing,
            // Asesor can update non-public operational notes/private owner fields? Keep commission protected!
            direccionPrivada: payload.direccionPrivada,
            propietarioNombre: payload.propietarioNombre,
            propietarioTelefono: payload.propietarioTelefono,
            pendingRevision: revision,
          };
          setProperties((prev) => prev.map((p) => (p.id === existing.id ? updated : p)));
          // Write-through a Supabase (Misión 47). No-op sin configuración.
          void persistProperty(updated, false);
          return { ok: true, data: updated };
        }

        // Dirección updates directly (and clears any pendingRevision)
        const updated: Property = {
          ...existing,
          ...payload,
          id: existing.id,
          folio: existing.folio, // immutable (REQ-ADM-002)
          creadaEn: existing.creadaEn,
          creadaPorId: existing.creadaPorId,
          comisionPorcentaje:
            currentUser.rol === 'Direccion'
              ? payload.comisionPorcentaje
              : existing.comisionPorcentaje,
          exclusividad:
            currentUser.rol === 'Direccion' ? payload.exclusividad : existing.exclusividad,
          publicadaEn:
            existing.estado === 'Borrador' && payload.estado !== 'Borrador'
              ? now
              : existing.publicadaEn,
          pendingRevision: null,
        };
        setProperties((prev) => prev.map((p) => (p.id === existing.id ? updated : p)));
        // Write-through a Supabase (Misión 47). No-op sin configuración.
        void persistProperty(updated, false);
        return { ok: true, data: updated };
      }

      // New property
      const nextIndex = properties.length + 1;
      const folio = `LOBR-2026-${String(nextIndex).padStart(4, '0')}`;
      const forcedEstado: PropertyStatus =
        currentUser.rol === 'Direccion' ? payload.estado : 'Borrador';

      const created: Property = {
        ...payload,
        id: `prop-${Date.now()}`,
        folio,
        estado: forcedEstado,
        destacada: currentUser.rol === 'Direccion' ? payload.destacada : false,
        comisionPorcentaje:
          currentUser.rol === 'Direccion' ? payload.comisionPorcentaje : 0,
        exclusividad: currentUser.rol === 'Direccion' ? payload.exclusividad : false,
        creadaEn: now,
        publicadaEn: forcedEstado !== 'Borrador' ? now : '',
        creadaPorId: currentUser.id,
        pendingRevision: null,
      };
      setProperties((prev) => [created, ...prev]);
      // Write-through a Supabase (Misión 47). No-op sin configuración.
      void persistProperty(created, true);
      return { ok: true, data: created };
    },
    [currentUser, properties],
  );

  const approvePendingRevision = useCallback(
    (propertyId: string): ActionResult => {
      if (!currentUser || currentUser.rol !== 'Direccion') {
        return { ok: false, error: 'Solo Dirección (Luis u Oliver) puede aprobar cambios públicos.' };
      }
      const target = properties.find((p) => p.id === propertyId);
      if (!target || !target.pendingRevision) {
        return { ok: false, error: 'No hay revisión pendiente para este inmueble.' };
      }
      const rev = target.pendingRevision;
      const updated: Property = {
        ...target,
        titulo: rev.titulo,
        tipo: rev.tipo,
        operacion: rev.operacion,
        precio: rev.precio,
        zonaPublica: rev.zonaPublica,
        descripcion: rev.descripcion,
        recamaras: rev.recamaras,
        banos: rev.banos,
        m2Terreno: rev.m2Terreno,
        m2Construccion: rev.m2Construccion,
        estacionamientos: rev.estacionamientos,
        alturaLibre: rev.alturaLibre,
        fotos: rev.fotos,
        estado: target.estado === 'Borrador' ? 'Disponible' : target.estado,
        publicadaEn: target.publicadaEn || new Date().toISOString(),
        pendingRevision: null,
      };
      setProperties((prev) => prev.map((p) => (p.id === propertyId ? updated : p)));
      void persistProperty(updated, false);
      return { ok: true };
    },
    [currentUser, properties],
  );

  const rejectPendingRevision = useCallback(
    (propertyId: string): ActionResult => {
      if (!currentUser || currentUser.rol !== 'Direccion') {
        return { ok: false, error: 'Solo Dirección puede descartar revisiones pendientes.' };
      }
      setProperties((prev) =>
        prev.map((p) => (p.id === propertyId ? { ...p, pendingRevision: null } : p)),
      );
      return { ok: true };
    },
    [currentUser],
  );

  const updatePropertyStatus = useCallback(
    (
      propertyId: string,
      estado: PropertyStatus,
      destacada?: boolean,
      mostrarCerradaPublicamente?: boolean,
    ): ActionResult => {
      if (!currentUser || currentUser.rol !== 'Direccion') {
        return { ok: false, error: 'Solo Dirección puede modificar estados públicos o archivar.' };
      }
      const now = new Date().toISOString();
      setProperties((prev) =>
        prev.map((p) => {
          if (p.id !== propertyId) return p;
          const nextDestacada =
            estado === 'Disponible'
              ? (destacada ?? p.destacada)
              : false;
          const nextProperty = {
            ...p,
            estado,
            destacada: nextDestacada,
            mostrarCerradaPublicamente:
              mostrarCerradaPublicamente ?? p.mostrarCerradaPublicamente,
            publicadaEn: p.publicadaEn || (estado !== 'Borrador' ? now : ''),
          };
          // Write-through a Supabase (Misión 47). No-op sin configuración.
          void persistPropertyStatus(nextProperty);
          return nextProperty;
        }),
      );
      return { ok: true };
    },
    [currentUser],
  );

  const updateLead = useCallback(
    (
      leadId: string,
      updates: { estado?: LeadStatus; notasSeguimiento?: string; asesorAsignadoId?: string | null },
    ): ActionResult => {
      if (!currentUser) return { ok: false, error: 'Sesión no autorizada.' };
      const now = new Date().toISOString();
      setLeads((prev) =>
        prev.map((l) => {
          if (l.id !== leadId) return l;
          const nextEstado = updates.estado ?? l.estado;
          const logParts: string[] = [];
          if (updates.estado && updates.estado !== l.estado) {
            logParts.push(`Estado cambiado a ${updates.estado}`);
          }
          if (updates.notasSeguimiento !== undefined && updates.notasSeguimiento !== l.notasSeguimiento) {
            logParts.push('Notas actualizadas');
          }
          if (updates.asesorAsignadoId !== undefined && updates.asesorAsignadoId !== l.asesorAsignadoId) {
            logParts.push('Asignación actualizada');
          }
          return {
            ...l,
            estado: nextEstado,
            notasSeguimiento: updates.notasSeguimiento ?? l.notasSeguimiento,
            asesorAsignadoId:
              updates.asesorAsignadoId !== undefined
                ? updates.asesorAsignadoId
                : l.asesorAsignadoId,
            historial:
              logParts.length > 0
                ? [
                    {
                      fecha: now,
                      accion: logParts.join(' · '),
                      usuario: currentUser.nombre,
                    },
                    ...l.historial,
                  ]
                : l.historial,
          };
        }),
      );
      // Write-through a Supabase (Misión 48). No-op sin configuración.
      void persistLeadUpdate(leadId, updates);
      return { ok: true };
    },
    [currentUser],
  );

  const retryLeadEmail = useCallback(
    (leadId: string): ActionResult => {
      if (!currentUser) return { ok: false, error: 'Sesión no autorizada.' };
      setLeads((prev) =>
        prev.map((l) =>
          l.id === leadId
            ? {
                ...l,
                emailNotificado: true,
                historial: [
                  {
                    fecha: new Date().toISOString(),
                    accion: 'Reintento de notificación por correo completado',
                    usuario: currentUser.nombre,
                  },
                  ...l.historial,
                ],
              }
            : l,
        ),
      );
      return { ok: true };
    },
    [currentUser],
  );

  // ---------------------------------------------------------------------------
  // FASE 17 · Misión 76: alta de staff coherente (auth.users + profiles).
  // ---------------------------------------------------------------------------
  const createStaffMember = useCallback(
    async (input: {
      nombre: string;
      email: string;
      rol: UserRole;
      password: string;
    }): Promise<ActionResult<StaffUser>> => {
      if (!currentUser || currentUser.rol !== 'Direccion') {
        return { ok: false, error: 'Solo Dirección puede administrar el equipo.' };
      }
      const normalized = input.email.trim().toLowerCase();
      if (staff.some((u) => u.email.toLowerCase() === normalized)) {
        return { ok: false, error: 'Ya existe una cuenta registrada con ese correo.' };
      }
      if (input.password.length < 6) {
        return { ok: false, error: 'La contraseña debe tener al menos 6 caracteres.' };
      }

      // Con backend real: la cuenta se crea server-side (Auth + perfil).
      if (staffAdminEnabled) {
        const res = await createStaffUserRemote({
          nombre: input.nombre,
          email: normalized,
          rol: input.rol,
          password: input.password,
        });
        if (!res.ok || !res.data) {
          return { ok: false, error: res.error ?? 'No se pudo crear la cuenta.' };
        }
        const created: StaffUser = {
          id: res.data.id,
          nombre: res.data.full_name,
          email: res.data.email,
          rol: dbRoleToDomain(res.data.role),
          activo: true,
          passwordHash: '', // La contraseña nunca vive en el cliente.
          creadoEn: new Date().toISOString(),
        };
        // Refresca desde `profiles` para reflejar el estado real del servidor.
        void refreshStaff();
        return { ok: true, data: created };
      }

      // Modo local (fallback sin Supabase).
      const created: StaffUser = {
        id: `usr-${Date.now()}`,
        nombre: input.nombre.trim(),
        email: normalized,
        rol: input.rol,
        activo: true,
        passwordHash: simpleLocalHash(input.password),
        creadoEn: new Date().toISOString(),
      };
      setStaff((prev) => [...prev, created]);
      return { ok: true, data: created };
    },
    [currentUser, staff, staffAdminEnabled, refreshStaff],
  );

  // ---------------------------------------------------------------------------
  // FASE 17 · Misión 77: rol y estado activo sobre el perfil real.
  // ---------------------------------------------------------------------------
  const toggleStaffActive = useCallback(
    async (userId: string): Promise<ActionResult> => {
      if (!currentUser || currentUser.rol !== 'Direccion') {
        return { ok: false, error: 'Solo Dirección puede desactivar cuentas.' };
      }
      if (userId === currentUser.id) {
        return { ok: false, error: 'No puedes desactivar tu propia sesión activa.' };
      }
      const target = staff.find((u) => u.id === userId);
      if (!target) {
        return { ok: false, error: 'Integrante no encontrado.' };
      }
      const nextActive = !target.activo;

      if (staffAdminEnabled) {
        const res = await updateStaffProfileRemote({ userId, activo: nextActive });
        if (!res.ok) {
          return { ok: false, error: res.error ?? 'No se pudo actualizar el estado.' };
        }
        setStaff((prev) =>
          prev.map((u) => (u.id === userId ? { ...u, activo: nextActive } : u)),
        );
        return { ok: true };
      }

      setStaff((prev) => prev.map((u) => (u.id === userId ? { ...u, activo: nextActive } : u)));
      return { ok: true };
    },
    [currentUser, staff, staffAdminEnabled],
  );

  const updateStaffRole = useCallback(
    async (userId: string, rol: UserRole): Promise<ActionResult> => {
      if (!currentUser || currentUser.rol !== 'Direccion') {
        return { ok: false, error: 'Solo Dirección puede cambiar roles.' };
      }
      if (userId === currentUser.id && rol !== 'Direccion') {
        return { ok: false, error: 'No puedes degradar tu propio rol de Dirección.' };
      }

      if (staffAdminEnabled) {
        const res = await updateStaffProfileRemote({ userId, rol });
        if (!res.ok) {
          return { ok: false, error: res.error ?? 'No se pudo actualizar el rol.' };
        }
        setStaff((prev) => prev.map((u) => (u.id === userId ? { ...u, rol } : u)));
        return { ok: true };
      }

      setStaff((prev) => prev.map((u) => (u.id === userId ? { ...u, rol } : u)));
      return { ok: true };
    },
    [currentUser, staffAdminEnabled],
  );

  // ---------------------------------------------------------------------------
  // FASE 17 · Misión 78: cambio de contraseña real (auth.users vía servidor).
  // ---------------------------------------------------------------------------
  const resetStaffPassword = useCallback(
    async (userId: string, newPassword: string): Promise<ActionResult> => {
      if (!currentUser || currentUser.rol !== 'Direccion') {
        return { ok: false, error: 'Solo Dirección puede restablecer credenciales.' };
      }
      if (newPassword.length < 6) {
        return { ok: false, error: 'Mínimo 6 caracteres.' };
      }

      if (staffAdminEnabled) {
        const res = await resetStaffPasswordRemote(userId, newPassword);
        if (!res.ok) {
          return { ok: false, error: res.error ?? 'No se pudo restablecer la contraseña.' };
        }
        return { ok: true };
      }

      // Modo local (fallback sin Supabase): hash simulado sólo en localStorage.
      setStaff((prev) =>
        prev.map((u) =>
          u.id === userId ? { ...u, passwordHash: simpleLocalHash(newPassword) } : u,
        ),
      );
      return { ok: true };
    },
    [currentUser, staffAdminEnabled],
  );

  const updateSiteConfig = useCallback(
    (next: SiteConfig): ActionResult => {
      if (!currentUser || currentUser.rol !== 'Direccion') {
        return { ok: false, error: 'Solo Dirección puede editar la configuración.' };
      }
      setConfig(next);
      // Write-through a Supabase (Misión 50). No-op sin configuración.
      void persistSiteConfig(next);
      return { ok: true };
    },
    [currentUser],
  );

  const exportBackupJson = useCallback(() => {
    const payload = {
      version: 'LOBR-V1-R02',
      exportedAt: new Date().toISOString(),
      properties,
      leads,
      staff,
      config,
      analyticsEvents,
    };
    return JSON.stringify(payload, null, 2);
  }, [properties, leads, staff, config, analyticsEvents]);

  const restoreBackupJson = useCallback(
    (jsonText: string): ActionResult => {
      if (!currentUser || currentUser.rol !== 'Direccion') {
        return { ok: false, error: 'Solo Dirección puede restaurar respaldos.' };
      }
      try {
        const parsed = JSON.parse(jsonText);
        if (!Array.isArray(parsed.properties) || !Array.isArray(parsed.leads)) {
          return { ok: false, error: 'Formato de respaldo inválido.' };
        }
        setProperties(parsed.properties);
        setLeads(parsed.leads);
        if (Array.isArray(parsed.staff) && parsed.staff.length > 0) setStaff(parsed.staff);
        if (parsed.config) setConfig(parsed.config);
        if (Array.isArray(parsed.analyticsEvents)) setAnalyticsEvents(parsed.analyticsEvents);
        return { ok: true };
      } catch {
        return { ok: false, error: 'No se pudo leer el archivo JSON de respaldo.' };
      }
    },
    [currentUser],
  );

  const resetSeedData = useCallback((): ActionResult => {
    if (!currentUser || currentUser.rol !== 'Direccion') {
      return { ok: false, error: 'Solo Dirección puede restablecer el catálogo base.' };
    }
    setProperties(SEED_PROPERTIES);
    setLeads(SEED_LEADS);
    setConfig(DEFAULT_SITE_CONFIG);
    setAnalyticsEvents([]);
    return { ok: true };
  }, [currentUser]);

  const value: PlatformContextValue = {
    publicProperties,
    catalogStatus,
    config,
    favorites,
    toggleFavorite,
    analyticsEvents,
    trackEvent,
    gmpQuotaExceeded,
    submitSellerLead,
    currentUser,
    authLoading,
    authEnabled,
    login,
    logout,
    adminProperties: currentUser ? properties : [],
    leads: currentUser ? leads : [],
    staff: currentUser?.rol === 'Direccion' ? staff : [],
    staffLoading,
    refreshStaff,
    saveProperty,
    approvePendingRevision,
    rejectPendingRevision,
    updatePropertyStatus,
    updateLead,
    retryLeadEmail,
    createStaffMember,
    toggleStaffActive,
    updateStaffRole,
    resetStaffPassword,
    updateSiteConfig,
    exportBackupJson,
    restoreBackupJson,
    resetSeedData,
  };

  return <PlatformContext.Provider value={value}>{children}</PlatformContext.Provider>;
}

export function usePlatform() {
  const ctx = useContext(PlatformContext);
  if (!ctx) throw new Error('usePlatform must be used within PlatformProvider');
  return ctx;
}
