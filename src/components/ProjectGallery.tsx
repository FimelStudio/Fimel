import { useCallback, useEffect, useId, useRef, useState, type KeyboardEvent } from 'react';
import { ChevronLeft, ChevronRight, Image as ImageIcon, ImageOff, X } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useModalScrollLock } from '../hooks/useModalScrollLock';

export interface ProjectGalleryImage {
  src: string;
  alt: string;
}

/** Consecutive Markdown image lines share a gallery; click any loaded frame to inspect fullscreen. */
export function ProjectGallery({ images }: { images: ProjectGalleryImage[] }) {
  const { t } = useTranslation();
  const trackId = useId();
  const trackRef = useRef<HTMLDivElement>(null);
  const activeRef = useRef(0);
  const [active, setActive] = useState(0);
  const [nearView, setNearView] = useState(false);
  const [failed, setFailed] = useState<Set<number>>(() => new Set());
  const [lightboxOpen, setLightboxOpen] = useState(false);
  const lightboxRef = useRef<HTMLDivElement>(null);
  const multiple = images.length > 1;
  useModalScrollLock(lightboxOpen, lightboxRef);

  useEffect(() => {
    const track = trackRef.current;
    if (!track) return;
    if (typeof IntersectionObserver === 'undefined') {
      const timer = window.setTimeout(() => setNearView(true), 0);
      return () => window.clearTimeout(timer);
    }
    const observer = new IntersectionObserver((entries) => {
      if (entries.some((entry) => entry.isIntersecting)) {
        setNearView(true);
        observer.disconnect();
      }
    }, { rootMargin: '300px 0px' });
    observer.observe(track);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const track = trackRef.current;
    if (!track || !multiple) return;
    let timer: number | undefined;
    let previousWidth = track.clientWidth;
    const syncActive = () => {
      if (!track.clientWidth) return;
      const next = Math.max(0, Math.min(images.length - 1, Math.round(track.scrollLeft / track.clientWidth)));
      activeRef.current = next;
      setActive((previous) => previous === next ? previous : next);
    };
    // Read the settled slide, not every scroll frame. Touch remains native.
    const handleScroll = () => {
      window.clearTimeout(timer);
      timer = window.setTimeout(syncActive, 120);
    };
    const handleScrollEnd = () => {
      window.clearTimeout(timer);
      syncActive();
    };
    const handleResize = () => {
      const width = track.clientWidth;
      if (width && width !== previousWidth) {
        previousWidth = width;
        track.scrollTo({ left: activeRef.current * width, behavior: 'instant' });
      }
    };
    track.addEventListener('scroll', handleScroll, { passive: true });
    track.addEventListener('scrollend', handleScrollEnd, { passive: true });
    const resizeObserver = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(handleResize) : undefined;
    resizeObserver?.observe(track);
    if (!resizeObserver) window.addEventListener('resize', handleResize, { passive: true });
    return () => {
      window.clearTimeout(timer);
      track.removeEventListener('scroll', handleScroll);
      track.removeEventListener('scrollend', handleScrollEnd);
      resizeObserver?.disconnect();
      if (!resizeObserver) window.removeEventListener('resize', handleResize);
    };
  }, [images.length, multiple]);

  const navigate = useCallback((index: number) => {
    const track = trackRef.current;
    const next = Math.max(0, Math.min(images.length - 1, index));
    activeRef.current = next;
    setActive(next);
    if (!track) return;
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    track.scrollTo({ left: next * track.clientWidth, behavior: reducedMotion ? 'instant' : 'smooth' });
  }, [images.length]);

  useEffect(() => {
    if (!lightboxOpen) return;
    const html = document.documentElement;
    const prevHtmlOverflow = html.style.overflow;
    const prevBodyOverflow = document.body.style.overflow;
    html.style.overflow = 'hidden';
    document.body.style.overflow = 'hidden';
    const onKey = (event: globalThis.KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        setLightboxOpen(false);
      } else if (multiple && event.key === 'ArrowLeft') {
        event.preventDefault();
        navigate(activeRef.current - 1);
      } else if (multiple && event.key === 'ArrowRight') {
        event.preventDefault();
        navigate(activeRef.current + 1);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => {
      html.style.overflow = prevHtmlOverflow;
      document.body.style.overflow = prevBodyOverflow;
      window.removeEventListener('keydown', onKey);
    };
  }, [lightboxOpen, multiple, navigate]);

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    let next: number | undefined;
    if (event.key === 'ArrowLeft') next = activeRef.current - 1;
    if (event.key === 'ArrowRight') next = activeRef.current + 1;
    if (event.key === 'Home') next = 0;
    if (event.key === 'End') next = images.length - 1;
    if (next !== undefined) {
      event.preventDefault();
      navigate(next);
    }
  };

  return (
    <>
      <figure
        className="project-gallery"
        role="region"
        aria-label={t('project.gallery_title')}
        aria-roledescription={multiple ? t('project.gallery_carousel') : undefined}
      >
        <div
          id={trackId}
          ref={trackRef}
          className="project-gallery-track"
          role="group"
          aria-label={multiple ? t('project.gallery_keyboard') : t('project.gallery_title')}
          tabIndex={multiple ? 0 : undefined}
          onKeyDown={multiple ? onKeyDown : undefined}
        >
          {images.map((image, index) => (
            <div
              key={`${index}-${image.src}`}
              className="project-gallery-slide"
              role="group"
              aria-roledescription={t('project.gallery_slide')}
              aria-label={t('project.gallery_count', { current: index + 1, count: images.length })}
              aria-hidden={index !== active}
              data-active={index === active}
            >
              {failed.has(index) ? (
                <div className="project-gallery-error" role="img" aria-label={`${image.alt}: ${t('project.gallery_error')}`}>
                  <ImageOff size={28} aria-hidden /><span>{t('project.gallery_error')}</span>
                </div>
              ) : nearView && Math.abs(index - active) <= 1 ? (
                <img
                  src={image.src}
                  alt={image.alt}
                  title={t('experience.gallery_zoom')}
                  width={1600}
                  height={900}
                  loading="lazy"
                  decoding="async"
                  onClick={() => setLightboxOpen(true)}
                  className="cursor-zoom-in"
                  onError={() => setFailed((previous) => new Set(previous).add(index))}
                />
              ) : (
                <span className="project-gallery-placeholder" aria-hidden><ImageIcon size={28} /></span>
              )}
            </div>
          ))}
        </div>
        <figcaption className="project-gallery-footer">
          <span className="project-gallery-caption">{images[active]?.alt}</span>
          {multiple && (
            <div className="project-gallery-controls">
              <button
                type="button"
                className="hover-target project-gallery-button"
                aria-label={t('project.gallery_previous')}
                aria-controls={trackId}
                disabled={active === 0}
                onClick={() => navigate(activeRef.current - 1)}
              >
                <ChevronLeft size={18} aria-hidden />
              </button>
              <span role="status" aria-live="polite" aria-atomic="true" className="project-gallery-count">
                {t('project.gallery_count', { current: active + 1, count: images.length })}
              </span>
              <button
                type="button"
                className="hover-target project-gallery-button"
                aria-label={t('project.gallery_next')}
                aria-controls={trackId}
                disabled={active === images.length - 1}
                onClick={() => navigate(activeRef.current + 1)}
              >
                <ChevronRight size={18} aria-hidden />
              </button>
            </div>
          )}
        </figcaption>
      </figure>

      {/* Fullscreen inspection lightbox (rendered outside .project-gallery so single-image gallery controls stay zero) */}
      {lightboxOpen && images[active] && !failed.has(active) && (
        <div
          ref={lightboxRef}
          role="dialog"
          aria-modal="true"
          aria-label={images[active].alt || t('project.gallery_title')}
          className="fixed inset-0 z-[140] flex flex-col items-center justify-center bg-black/90 backdrop-blur-sm p-4 sm:p-8 overscroll-contain"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setLightboxOpen(false);
          }}
        >
          <button
            type="button"
            onClick={() => setLightboxOpen(false)}
            aria-label={t('experience.gallery_close_lightbox')}
            className="hover-target absolute right-4 top-4 flex h-11 w-11 items-center justify-center border border-white/20 bg-black/60 text-white hover:border-diamond hover:text-diamond focus-visible:outline-2 focus-visible:outline-diamond"
          >
            <X size={20} />
          </button>

          <div className="relative flex max-h-[82dvh] max-w-[92vw] items-center justify-center">
            {multiple && (
              <button
                type="button"
                disabled={active === 0}
                onClick={() => navigate(activeRef.current - 1)}
                aria-label={t('project.gallery_previous')}
                className="hover-target mr-3 hidden sm:inline-flex h-11 w-11 shrink-0 items-center justify-center border border-white/20 bg-black/60 text-white hover:border-diamond disabled:opacity-30"
              >
                <ChevronLeft size={20} />
              </button>
            )}
            <img
              src={images[active].src}
              alt={images[active].alt}
              className="max-h-[80dvh] max-w-full object-contain border border-white/10 shadow-2xl"
            />
            {multiple && (
              <button
                type="button"
                disabled={active === images.length - 1}
                onClick={() => navigate(activeRef.current + 1)}
                aria-label={t('project.gallery_next')}
                className="hover-target ml-3 hidden sm:inline-flex h-11 w-11 shrink-0 items-center justify-center border border-white/20 bg-black/60 text-white hover:border-diamond disabled:opacity-30"
              >
                <ChevronRight size={20} />
              </button>
            )}
          </div>

          <div className="mt-4 flex flex-wrap items-center justify-center gap-4 text-xs text-white/80">
            <span>{images[active].alt}</span>
            {multiple && (
              <span className="font-mono text-diamond tabular-nums">
                {t('project.gallery_count', { current: active + 1, count: images.length })}
              </span>
            )}
          </div>
        </div>
      )}
    </>
  );
}
