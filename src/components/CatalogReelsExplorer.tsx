import { useState, useEffect, useRef, useCallback, MouseEvent } from 'react';
import { PublicProperty, formatMXN } from '../types/domain';
import { OFFICIAL_CONTACTS } from '../data/seedData';
import { PropertyImage } from './PropertyImage';

const HINT_STORAGE_KEY = 'lobr_v1_reels_hint_seen';

function hasSeenNavigationHint(): boolean {
  try {
    return localStorage.getItem(HINT_STORAGE_KEY) === '1';
  } catch {
    return false;
  }
}

function markNavigationHintSeen(): void {
  try {
    localStorage.setItem(HINT_STORAGE_KEY, '1');
  } catch {
    // Ignore storage failure
  }
}

interface CatalogReelsExplorerProps {
  properties: PublicProperty[];
  totalCount: number;
  hasMore: boolean;
  onLoadMore: () => void;
  initialPropertyId: string;
  favorites: Record<string, boolean>;
  galleryIndices: Record<string, number>;
  onGalleryIndexChange: (propertyId: string, index: number) => void;
  onToggleFavorite: (propertyId: string, folio: string) => void;
  onTrackPropertyView: (folio: string) => void;
  onTrackWhatsApp: (folio: string) => void;
  onTrackCall: (folio: string) => void;
  onOpenContactSection: () => void;
  onClose: () => void;
}

interface ReelSlideProps {
  property: PublicProperty;
  isFavorite: boolean;
  photoIndex: number;
  isActive: boolean;
  onRegisterTrackRef: (propertyId: string, el: HTMLDivElement | null) => void;
  onPhotoIndexChange: (propertyId: string, nextIndex: number) => void;
  onToggleFavorite: (propertyId: string, folio: string) => void;
  onTrackWhatsApp: (folio: string) => void;
  onTrackCall: (folio: string) => void;
  onUserNavigate: () => void;
  onDescriptionToggle: (expanded: boolean) => void;
}

function ReelSlide({
  property,
  isFavorite,
  photoIndex,
  onRegisterTrackRef,
  onPhotoIndexChange,
  onToggleFavorite,
  onTrackWhatsApp,
  onTrackCall,
  onUserNavigate,
  onDescriptionToggle,
}: ReelSlideProps) {
  const trackRef = useRef<HTMLDivElement | null>(null);
  const [descExpanded, setDescExpanded] = useState(false);
  const [heartAnimating, setHeartAnimating] = useState(false);

  const photos = property.fotos.length > 0 ? property.fotos : [];
  const hasGallery = photos.length > 1;
  const clampedIndex = photos.length > 0 ? Math.min(photoIndex, photos.length - 1) : 0;
  const canPrev = hasGallery && clampedIndex > 0;
  const canNext = hasGallery && clampedIndex < photos.length - 1;

  const isClosed = property.estado === 'Vendida' || property.estado === 'Rentada';
  const isReserved = property.estado === 'Apartada' || property.estado === 'En negociación';
  const hasLongDescription = property.descripcion.trim().length > 95;

  const setTrackElement = useCallback(
    (el: HTMLDivElement | null) => {
      trackRef.current = el;
      onRegisterTrackRef(property.id, el);
    },
    [onRegisterTrackRef, property.id],
  );

  // Restore horizontal gallery scroll offset when mounted or resized
  useEffect(() => {
    const el = trackRef.current;
    if (!el || !hasGallery) return;
    const targetLeft = clampedIndex * el.clientWidth;
    if (Math.abs(el.scrollLeft - targetLeft) > 4) {
      el.scrollTo({ left: targetLeft, behavior: 'auto' });
    }
  }, [hasGallery, clampedIndex]);

  useEffect(() => {
    const el = trackRef.current;
    if (!el || !hasGallery) return;
    const handleResize = () => {
      el.scrollTo({ left: clampedIndex * el.clientWidth, behavior: 'auto' });
    };
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, [hasGallery, clampedIndex]);

  const handleHorizontalScroll = () => {
    const el = trackRef.current;
    if (!el || !hasGallery || el.clientWidth === 0) return;
    const nextIdx = Math.max(
      0,
      Math.min(photos.length - 1, Math.round(el.scrollLeft / el.clientWidth)),
    );
    if (nextIdx !== clampedIndex) {
      onPhotoIndexChange(property.id, nextIdx);
      onUserNavigate();
    }
  };

  const scrollToPhoto = (targetIdx: number, e?: MouseEvent) => {
    e?.stopPropagation();
    const el = trackRef.current;
    if (!el || targetIdx < 0 || targetIdx >= photos.length) return;
    onPhotoIndexChange(property.id, targetIdx);
    onUserNavigate();
    el.scrollTo({ left: targetIdx * el.clientWidth, behavior: 'smooth' });
  };

  const handleHeartClick = (e: MouseEvent) => {
    e.stopPropagation();
    setHeartAnimating(true);
    setTimeout(() => setHeartAnimating(false), 240);
    onToggleFavorite(property.id, property.folio);
  };

  const buildWhatsAppHref = () => {
    const msg = `Hola, me interesa obtener información sobre ${property.titulo}, ${formatMXN(
      property.precio,
      property.operacion,
    )}, folio ${property.folio}.`;
    return `https://wa.me/${OFFICIAL_CONTACTS.phoneDigits}?text=${encodeURIComponent(msg)}`;
  };

  const attributeChips: string[] = [];
  if (property.recamaras !== null) attributeChips.push(`${property.recamaras} rec.`);
  if (property.banos !== null) attributeChips.push(`${property.banos} baños`);
  if (property.m2Construccion !== null) {
    attributeChips.push(`${property.m2Construccion} m² const.`);
  } else if (property.m2Terreno !== null) {
    attributeChips.push(`${property.m2Terreno} m² terreno`);
  }
  if (property.estacionamientos !== null) attributeChips.push(`${property.estacionamientos} cochera`);
  if (property.alturaLibre !== null) attributeChips.push(`Altura ${property.alturaLibre} m`);

  return (
    <div className="relative w-full h-full bg-zinc-950 select-none overflow-hidden md:rounded-2xl md:border md:border-white/15">
      {/* Horizontal Finite Photo Track */}
      <div
        ref={setTrackElement}
        onScroll={handleHorizontalScroll}
        className="w-full h-full flex overflow-x-auto snap-x snap-mandatory no-scrollbar"
        role="region"
        aria-roledescription="carrusel"
        aria-label={`Galería de ${property.titulo}`}
      >
        {photos.length === 0 ? (
          <div className="w-full h-full shrink-0 snap-center">
            <PropertyImage
              src=""
              alt={`${property.tipo} en ${property.zonaPublica}, San Luis Potosí`}
              fallbackLabel={property.zonaPublica}
              className="w-full h-full object-cover md:object-contain"
            />
          </div>
        ) : (
          photos.map((photo, idx) => (
            <div key={photo.id} className="w-full h-full shrink-0 snap-center flex items-center justify-center bg-zinc-950">
              <PropertyImage
                src={photo.url}
                alt={`${property.titulo} - fotografía ${idx + 1} de ${photos.length}`}
                fallbackLabel={property.zonaPublica}
                className={`w-full h-full object-cover md:object-contain ${
                  isClosed ? 'opacity-85 grayscale-[20%]' : ''
                }`}
              />
            </div>
          ))
        )}
      </div>

      {/* Top Subtle Scrim & Photo Position Indicator */}
      <div className="pointer-events-none absolute inset-x-0 top-0 h-24 bg-gradient-to-b from-black/70 via-black/30 to-transparent z-10" />
      {hasGallery && (
        <div
          className="pointer-events-none absolute top-[max(1rem,env(safe-area-inset-top))] right-4 z-20 flex items-center gap-2"
          aria-live="polite"
        >
          <div className="hidden sm:flex items-center gap-1">
            {photos.map((photo, idx) => (
              <span
                key={photo.id}
                className={`h-1.5 rounded-full transition-all duration-150 ${
                  idx === clampedIndex ? 'w-4 bg-white' : 'w-1.5 bg-white/45'
                }`}
              />
            ))}
          </div>
          <span className="rounded-full bg-black/55 backdrop-blur-xs border border-white/15 px-2.5 py-0.5 font-mono text-[11px] text-white tabular-nums">
            {clampedIndex + 1}/{photos.length}
          </span>
        </div>
      )}

      {/* Discrete Edge Photo Navigation Arrows (strictly finite, clear of right action column) */}
      {canPrev && (
        <button
          type="button"
          onClick={(e) => scrollToPhoto(clampedIndex - 1, e)}
          aria-label="Fotografía anterior"
          className="absolute left-2.5 md:left-4 top-1/2 -translate-y-1/2 z-20 w-11 h-11 rounded-full bg-black/45 hover:bg-black/75 border border-white/20 text-white flex items-center justify-center backdrop-blur-xs transition-colors"
        >
          <span className="material-symbols-outlined text-headline-md" aria-hidden="true">
            chevron_left
          </span>
        </button>
      )}
      {canNext && (
        <button
          type="button"
          onClick={(e) => scrollToPhoto(clampedIndex + 1, e)}
          aria-label="Siguiente fotografía"
          className="absolute right-16 md:right-20 top-1/2 -translate-y-1/2 z-20 w-11 h-11 rounded-full bg-black/45 hover:bg-black/75 border border-white/20 text-white flex items-center justify-center backdrop-blur-xs transition-colors"
        >
          <span className="material-symbols-outlined text-headline-md" aria-hidden="true">
            chevron_right
          </span>
        </button>
      )}

      {/* Right-Side Vertical Column of 3 Independent Commercial Actions (Reels style) */}
      <div
        className="absolute right-3 md:right-4 bottom-[max(5.25rem,calc(env(safe-area-inset-bottom)+4.5rem))] md:bottom-8 z-20 flex flex-col items-center gap-3.5"
        onClick={(e) => e.stopPropagation()}
      >
        {/* 1. Corazón (Favorito) */}
        <button
          type="button"
          onClick={handleHeartClick}
          aria-pressed={isFavorite}
          aria-label={
            isFavorite
              ? `Quitar ${property.titulo} de favoritos`
              : `Guardar ${property.titulo} en favoritos`
          }
          className={`w-12 h-12 rounded-full bg-black/55 hover:bg-black/80 border border-white/25 backdrop-blur-xs flex items-center justify-center shadow-lg transition-transform duration-150 ${
            heartAnimating ? 'scale-125' : 'scale-100'
          } ${isFavorite ? 'text-red-500' : 'text-white'}`}
        >
          <span
            className="material-symbols-outlined text-headline-md"
            style={isFavorite ? { fontVariationSettings: "'FILL' 1" } : undefined}
            aria-hidden="true"
          >
            favorite
          </span>
        </button>

        {/* 2. WhatsApp (Solicitar información) */}
        <a
          href={buildWhatsAppHref()}
          target="_blank"
          rel="noopener noreferrer"
          onClick={(e) => {
            e.stopPropagation();
            onTrackWhatsApp(property.folio);
          }}
          aria-label={`Solicitar información por WhatsApp sobre ${property.titulo}`}
          title="Solicitar información por WhatsApp"
          className="w-12 h-12 rounded-full bg-emerald-600 hover:bg-emerald-500 border border-white/25 text-white flex items-center justify-center shadow-lg transition-colors"
        >
          <span className="material-symbols-outlined text-headline-md" aria-hidden="true">
            chat
          </span>
        </a>

        {/* 3. Teléfono (Llamar) */}
        <a
          href={`tel:+${OFFICIAL_CONTACTS.phoneDigits}`}
          onClick={(e) => {
            e.stopPropagation();
            onTrackCall(property.folio);
          }}
          aria-label={`Llamar al ${OFFICIAL_CONTACTS.phoneDisplay} por ${property.titulo}`}
          title={`Llamar: ${OFFICIAL_CONTACTS.phoneDisplay}`}
          className="w-12 h-12 rounded-full bg-black/55 hover:bg-black/80 border border-white/25 backdrop-blur-xs text-white flex items-center justify-center shadow-lg transition-colors"
        >
          <span className="material-symbols-outlined text-headline-md" aria-hidden="true">
            call
          </span>
        </a>
      </div>

      {/* Bottom-Left Gradient Scrim & Property Information Overlay */}
      <div className="pointer-events-none absolute inset-x-0 bottom-0 h-[55%] bg-gradient-to-t from-black/92 via-black/60 to-transparent z-10" />

      <div
        className="absolute inset-x-0 bottom-0 z-20 px-4 pt-6 pb-[max(1.1rem,env(safe-area-inset-bottom))] pr-[4.5rem] md:px-6 md:pb-6 md:pr-24 text-white flex flex-col gap-1.5"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Folio, Type, Modality & Status */}
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-label-sm text-white/85">
          <span className="font-mono text-[11px] text-white/90">{property.folio}</span>
          <span aria-hidden="true">·</span>
          <span>{property.tipo}</span>
          <span aria-hidden="true">·</span>
          <span>{property.operacion}</span>
          {property.estado !== 'Disponible' && (
            <>
              <span aria-hidden="true">·</span>
              <span
                className={`font-semibold ${
                  isClosed ? 'text-amber-300' : 'text-amber-200'
                }`}
              >
                {property.estado}
              </span>
            </>
          )}
          <span className="hidden md:inline text-white/70">
            · Tel. {OFFICIAL_CONTACTS.phoneDisplay}
          </span>
        </div>

        {/* Title */}
        <h2 className="font-headline text-title-lg md:text-headline-md text-white leading-snug line-clamp-2">
          {property.titulo}
        </h2>

        {/* Approximate Zone & Always-Visible Price + Modality */}
        <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
          <p className="inline-flex items-center gap-1 text-label-md text-white/90">
            <span className="material-symbols-outlined text-body-lg text-red-400 shrink-0" aria-hidden="true">
              location_on
            </span>
            <span>{property.zonaPublica}</span>
          </p>
          <p className="font-body text-title-md md:text-title-lg font-bold text-emerald-300 tabular-nums">
            {formatMXN(property.precio, property.operacion)}
          </p>
        </div>

        {/* Applicable Attributes */}
        {attributeChips.length > 0 && (
          <p className="text-label-sm text-white/85 tabular-nums">
            {attributeChips.join(' · ')}
          </p>
        )}

        {/* Concise / Expandable Description without obscuring price or right-side actions */}
        {property.descripcion && (
          <div className="flex flex-col items-start gap-1 mt-0.5">
            <div
              className={`text-body-md text-white/90 leading-relaxed ${
                descExpanded ? 'max-h-32 overflow-y-auto pr-1' : 'line-clamp-2'
              }`}
            >
              {property.descripcion}
            </div>
            {hasLongDescription && (
              <button
                type="button"
                onClick={() => {
                  const next = !descExpanded;
                  setDescExpanded(next);
                  onDescriptionToggle(next);
                }}
                className="text-label-sm font-semibold text-amber-200 hover:text-white underline underline-offset-2 py-0.5"
              >
                {descExpanded ? 'Ver menos' : 'Ver más'}
              </button>
            )}
          </div>
        )}

        {(isClosed || isReserved) && (
          <p className="text-[11px] text-amber-200/95 leading-snug">
            {isClosed
              ? 'Operación concluida. Escríbenos por WhatsApp para conocer opciones similares disponibles.'
              : 'Propiedad en proceso. Consulta con nuestros asesores otras alternativas en la zona.'}
          </p>
        )}
      </div>
    </div>
  );
}

export function CatalogReelsExplorer({
  properties,
  totalCount,
  hasMore,
  onLoadMore,
  initialPropertyId,
  favorites,
  galleryIndices,
  onGalleryIndexChange,
  onToggleFavorite,
  onTrackPropertyView,
  onTrackWhatsApp,
  onTrackCall,
  onOpenContactSection,
  onClose,
}: CatalogReelsExplorerProps) {
  const feedRef = useRef<HTMLDivElement>(null);
  const slideRefs = useRef<Record<string, HTMLDivElement | null>>({});
  const trackRefs = useRef<Record<string, HTMLDivElement | null>>({});
  const viewedFoliosRef = useRef<Set<string>>(new Set());
  const didInitialJumpRef = useRef(false);
  const hintScrollReadyRef = useRef(false);

  const initialIdx = Math.max(
    0,
    properties.findIndex((p) => p.id === initialPropertyId),
  );
  const [activeIndex, setActiveIndex] = useState(initialIdx);
  const [descriptionExpanded, setDescriptionExpanded] = useState(false);
  const [showHint, setShowHint] = useState(() => !hasSeenNavigationHint());

  const dismissHint = useCallback(() => {
    setShowHint((prev) => {
      if (prev) markNavigationHintSeen();
      return false;
    });
  }, []);

  // Auto-dismiss initial navigation hint after ~3.5 seconds
  useEffect(() => {
    if (!showHint) return;
    const timer = setTimeout(() => {
      dismissHint();
    }, 3500);
    return () => clearTimeout(timer);
  }, [showHint, dismissHint]);

  // Jump cleanly to the focused property when opening
  useEffect(() => {
    if (didInitialJumpRef.current) return;
    const targetEl = slideRefs.current[initialPropertyId];
    if (targetEl) {
      didInitialJumpRef.current = true;
      targetEl.scrollIntoView({ behavior: 'auto', block: 'start' });
      const settleTimer = setTimeout(() => {
        hintScrollReadyRef.current = true;
      }, 250);
      return () => clearTimeout(settleTimer);
    }
    hintScrollReadyRef.current = true;
  }, [initialPropertyId, properties.length]);

  // Track which property slide is currently active & deduplicate property_view per session
  useEffect(() => {
    const feed = feedRef.current;
    if (!feed) return;

    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting && entry.intersectionRatio >= 0.55) {
            const propId = entry.target.getAttribute('data-prop-id');
            if (!propId) return;
            const idx = properties.findIndex((p) => p.id === propId);
            if (idx !== -1) {
              setActiveIndex(idx);
              setDescriptionExpanded(false);
              const prop = properties[idx];
              if (prop && !viewedFoliosRef.current.has(prop.folio)) {
                viewedFoliosRef.current.add(prop.folio);
                onTrackPropertyView(prop.folio);
              }
            }
          }
        });
      },
      { root: feed, threshold: 0.55 },
    );

    properties.forEach((p) => {
      const node = slideRefs.current[p.id];
      if (node) observer.observe(node);
    });

    return () => observer.disconnect();
  }, [properties, onTrackPropertyView]);

  const scrollToPropertyIndex = useCallback(
    (nextIndex: number) => {
      const clamped = Math.max(0, Math.min(properties.length - 1, nextIndex));
      const prop = properties[clamped];
      if (!prop) return;
      const el = slideRefs.current[prop.id];
      if (el) {
        dismissHint();
        el.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    },
    [properties, dismissHint],
  );

  // Full keyboard navigation (Escape, ArrowUp/Down for properties, ArrowLeft/Right for active photos)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
        return;
      }
      if (e.key === 'ArrowUp' || e.key === 'PageUp') {
        e.preventDefault();
        scrollToPropertyIndex(activeIndex - 1);
        return;
      }
      if (e.key === 'ArrowDown' || e.key === 'PageDown') {
        e.preventDefault();
        scrollToPropertyIndex(activeIndex + 1);
        return;
      }
      if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
        const activeProp = properties[activeIndex];
        if (!activeProp || activeProp.fotos.length <= 1) return;
        const track = trackRefs.current[activeProp.id];
        if (!track) return;
        const curr = galleryIndices[activeProp.id] ?? 0;
        const delta = e.key === 'ArrowRight' ? 1 : -1;
        const nextPhotoIdx = Math.max(0, Math.min(activeProp.fotos.length - 1, curr + delta));
        if (nextPhotoIdx !== curr) {
          e.preventDefault();
          dismissHint();
          onGalleryIndexChange(activeProp.id, nextPhotoIdx);
          track.scrollTo({ left: nextPhotoIdx * track.clientWidth, behavior: 'smooth' });
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [
    activeIndex,
    properties,
    galleryIndices,
    onGalleryIndexChange,
    scrollToPropertyIndex,
    dismissHint,
    onClose,
  ]);

  // Lock body scroll while Reels Explorer is open
  useEffect(() => {
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, []);

  const registerTrackRef = useCallback((propertyId: string, el: HTMLDivElement | null) => {
    trackRefs.current[propertyId] = el;
  }, []);

  return (
    <div
      className="fixed inset-0 z-50 bg-black/95 md:bg-black/90 md:backdrop-blur-md flex items-center justify-center"
      role="dialog"
      aria-modal="true"
      aria-label="Exploración inmersiva de propiedades"
    >
      {/* Top Bar Controls */}
      <div className="fixed top-[max(0.75rem,env(safe-area-inset-top))] left-3 md:left-6 z-40 flex items-center gap-2.5">
        <button
          type="button"
          onClick={onClose}
          className="inline-flex items-center gap-1.5 rounded-full bg-black/60 hover:bg-black/85 border border-white/25 text-white px-3.5 py-2 text-label-md font-semibold backdrop-blur-xs shadow-lg transition-colors min-h-[44px]"
        >
          <span className="material-symbols-outlined text-title-md" aria-hidden="true">
            arrow_back
          </span>
          <span>Volver</span>
        </button>

        <span className="rounded-full bg-black/55 border border-white/15 text-white/90 px-3 py-1.5 font-mono text-[11px] backdrop-blur-xs tabular-nums">
          {Math.min(activeIndex + 1, properties.length)} / {properties.length}
          {totalCount > properties.length ? ` de ${totalCount}` : ''}
        </span>
      </div>

      {/* Desktop Close Shortcut Top-Right */}
      <button
        type="button"
        onClick={onClose}
        aria-label="Cerrar exploración"
        className="hidden md:flex fixed top-5 right-6 z-40 w-11 h-11 rounded-full bg-white/10 hover:bg-white/20 border border-white/20 text-white items-center justify-center transition-colors"
      >
        <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
          close
        </span>
      </button>

      {/* Initial Non-Modal Navigation Hint (REQ-CAT-HINT-001) */}
      {showHint && (
        <div className="pointer-events-none fixed top-20 left-1/2 -translate-x-1/2 z-40 w-[min(92vw,420px)] px-2">
          <div className="pointer-events-auto flex items-center justify-between gap-3 rounded-xl bg-zinc-900/90 border border-white/20 text-white px-4 py-2.5 shadow-xl backdrop-blur-md">
            <div className="flex items-center gap-2.5 min-w-0">
              <span className="material-symbols-outlined text-title-md text-amber-300 shrink-0" aria-hidden="true">
                swipe
              </span>
              <p className="text-label-sm leading-snug text-white/95">
                <span className="md:hidden">
                  Desliza a los lados para ver fotos. Desliza arriba o abajo para explorar propiedades.
                </span>
                <span className="hidden md:inline">
                  Usa las flechas para ver fotos. Usa la rueda o teclas arriba/abajo para explorar propiedades.
                </span>
              </p>
            </div>
            <button
              type="button"
              onClick={dismissHint}
              aria-label="Cerrar sugerencia"
              className="w-8 h-8 rounded-full hover:bg-white/15 flex items-center justify-center shrink-0 text-white/80 hover:text-white"
            >
              <span className="material-symbols-outlined text-body-lg" aria-hidden="true">
                close
              </span>
            </button>
          </div>
        </div>
      )}

      {/* Desktop Up / Down Slide Steppers */}
      <div className="hidden md:flex flex-col items-center gap-2.5 fixed right-6 top-1/2 -translate-y-1/2 z-40">
        <button
          type="button"
          disabled={activeIndex <= 0}
          onClick={() => scrollToPropertyIndex(activeIndex - 1)}
          aria-label="Propiedad anterior"
          className="w-11 h-11 rounded-full bg-white/10 hover:bg-white/20 disabled:opacity-30 disabled:pointer-events-none border border-white/20 text-white flex items-center justify-center transition-colors"
        >
          <span className="material-symbols-outlined text-headline-md" aria-hidden="true">
            keyboard_arrow_up
          </span>
        </button>
        <button
          type="button"
          disabled={activeIndex >= properties.length - 1}
          onClick={() => scrollToPropertyIndex(activeIndex + 1)}
          aria-label="Siguiente propiedad"
          className="w-11 h-11 rounded-full bg-white/10 hover:bg-white/20 disabled:opacity-30 disabled:pointer-events-none border border-white/20 text-white flex items-center justify-center transition-colors"
        >
          <span className="material-symbols-outlined text-headline-md" aria-hidden="true">
            keyboard_arrow_down
          </span>
        </button>
      </div>

      {/* Main Theater Feed Container */}
      <div
        ref={feedRef}
        onScroll={() => {
          if (!showHint || !hintScrollReadyRef.current) return;
          const feed = feedRef.current;
          const initialTop = slideRefs.current[initialPropertyId]?.offsetTop ?? 0;
          if (feed && Math.abs(feed.scrollTop - initialTop) > 40) {
            dismissHint();
          }
        }}
        className={`w-full h-[100dvh] md:w-[min(900px,88vw)] md:h-[min(86vh,760px)] overflow-y-auto no-scrollbar ${
          descriptionExpanded ? 'snap-none' : 'snap-y snap-proximity md:snap-mandatory'
        }`}
      >
        {properties.map((prop) => (
          <div
            key={prop.id}
            ref={(el) => {
              slideRefs.current[prop.id] = el;
            }}
            data-prop-id={prop.id}
            className="w-full h-[100dvh] md:h-[min(86vh,760px)] snap-start snap-always shrink-0"
          >
            <ReelSlide
              property={prop}
              isFavorite={!!favorites[prop.id]}
              photoIndex={galleryIndices[prop.id] ?? 0}
              isActive={properties[activeIndex]?.id === prop.id}
              onRegisterTrackRef={registerTrackRef}
              onPhotoIndexChange={onGalleryIndexChange}
              onToggleFavorite={onToggleFavorite}
              onTrackWhatsApp={onTrackWhatsApp}
              onTrackCall={onTrackCall}
              onUserNavigate={dismissHint}
              onDescriptionToggle={setDescriptionExpanded}
            />
          </div>
        ))}

        {/* End of Loaded Batch / Results Slide (12 + 12 batching, no infinite scroll, direct contact) */}
        <div className="w-full min-h-[240px] md:h-[260px] snap-start flex flex-col items-center justify-center gap-4 px-6 py-10 text-center bg-zinc-950 text-white md:rounded-2xl md:border md:border-white/15 md:mt-3">
          {hasMore ? (
            <>
              <p className="text-body-md text-white/80">
                Mostrando {properties.length} de {totalCount} propiedades encontradas
              </p>
              <button
                type="button"
                onClick={onLoadMore}
                className="inline-flex items-center gap-2 rounded-md bg-white text-zinc-900 px-6 py-3 text-label-lg font-semibold hover:bg-zinc-200 transition-colors"
              >
                <span>Ver más propiedades</span>
                <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                  expand_more
                </span>
              </button>
            </>
          ) : (
            <>
              <p className="font-headline text-title-lg text-white">
                Fin de resultados ({totalCount}{' '}
                {totalCount === 1 ? 'propiedad' : 'propiedades'})
              </p>
              <p className="text-body-md text-white/75 max-w-md">
                ¿Buscas características específicas en San Luis Potosí? Nuestros asesores pueden ayudarte.
              </p>
              <div className="flex flex-wrap items-center justify-center gap-3">
                <button
                  type="button"
                  onClick={onOpenContactSection}
                  className="rounded-md bg-white text-zinc-900 px-5 py-2.5 text-label-md font-semibold hover:bg-zinc-200 transition-colors"
                >
                  Contactar a la agencia
                </button>
                <button
                  type="button"
                  onClick={onClose}
                  className="rounded-md border border-white/30 px-5 py-2.5 text-label-md text-white hover:bg-white/10 transition-colors"
                >
                  Volver al catálogo
                </button>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
