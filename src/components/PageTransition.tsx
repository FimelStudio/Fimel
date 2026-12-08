import { useEffect, useState, type ReactNode } from 'react';
import { useReducedMotion } from 'motion/react';
import { useTranslation } from 'react-i18next';

interface PageTransitionProps {
  pageKey: string;
  children: ReactNode;
}

// Authentic 7x7 Minecraft Java mini ChunkStatus snapshot (pure white core + green/blue/grey fringe)
const MINI_CHUNK_ROWS: readonly (readonly string[])[] = [
  ['transparent', '#525c86', '#31517d', '#22ab22', '#31517d', '#525c86', 'transparent'],
  ['#999999', '#31517d', '#22ab22', '#cccccc', '#22ab22', '#31517d', '#999999'],
  ['#31517d', '#22ab22', '#ffffff', '#ffffff', '#ffffff', '#22ab22', '#31517d'],
  ['#22ab22', '#cccccc', '#ffffff', '#ffffff', '#ffffff', '#cccccc', '#22ab22'],
  ['#31517d', '#22ab22', '#ffffff', '#ffffff', '#ffffff', '#22ab22', '#31517d'],
  ['#999999', '#31517d', '#22ab22', '#cccccc', '#22ab22', '#31517d', '#999999'],
  ['transparent', '#525c86', '#31517d', '#22ab22', '#31517d', '#525c86', 'transparent'],
];

function resolveDestination(pageKey: string) {
  if (pageKey === '/' || pageKey === '') {
    return { labelKey: 'experience.tp_home', coord: '0, 64, 0' };
  }
  if (pageKey === '/works') {
    return { labelKey: 'experience.tp_works', coord: 'ARCHIVE' };
  }
  if (pageKey.startsWith('/works/')) {
    return { labelKey: 'experience.tp_work_detail', coord: 'WORLD' };
  }
  if (pageKey === '/studio') {
    return { labelKey: 'experience.tp_studio', coord: 'CORE' };
  }
  if (pageKey.startsWith('/docs')) {
    return { labelKey: 'experience.tp_docs', coord: 'LIBRARY' };
  }
  return { labelKey: 'experience.tp_home', coord: 'FIMEL' };
}

function PageContent({ pageKey, children, reducedMotion }: { pageKey: string; children: ReactNode; reducedMotion: boolean }) {
  const { t } = useTranslation();
  const basePath = import.meta.env.BASE_URL;
  const [curtainVisible, setCurtainVisible] = useState(!reducedMotion);
  const destination = resolveDestination(pageKey);

  useEffect(() => {
    if (reducedMotion) return;
    // Animation callbacks can be lost/throttled after background inactivity.
    // A decorative transition curtain has a hard deadline, never ownership of router progress.
    const timeout = window.setTimeout(() => setCurtainVisible(false), 540);
    return () => window.clearTimeout(timeout);
  }, [reducedMotion]);

  return (
    <div className="relative w-full">
      <div id="page-content-wrapper" className="relative w-full route-content-enter">
        {children}
      </div>
      {!reducedMotion && curtainVisible && (
        <div
          aria-hidden="true"
          data-page-curtain
          className="route-dimension-veil fixed inset-0 z-[110] pointer-events-none flex items-center justify-center overflow-hidden"
        >
          {/* Brief darkened Minecraft dirt dimension veil fading cleanly into the target module */}
          <div
            className="absolute inset-0 image-rendering-pixelated"
            style={{
              backgroundImage: `url('${basePath}assets/textures/minecraft/dirt.png')`,
              backgroundRepeat: 'repeat',
              backgroundSize: '64px 64px',
            }}
          />
          <div className="absolute inset-0 bg-[#0d1117]/80" />

          {/* Authentic compact Minecraft Java mini chunk-loading indicator */}
          <div className="route-tp-badge relative z-10 flex flex-col items-center gap-3">
            <div className="grid grid-cols-7">
              {MINI_CHUNK_ROWS.flatMap((row, r) =>
                row.map((color, c) => {
                  const dist = Math.max(Math.abs(r - 3), Math.abs(c - 3));
                  return (
                    <span
                      key={`${r}-${c}`}
                      className="route-mini-chunk block h-2 w-2"
                      style={{
                        backgroundColor: color,
                        animationDelay: `${dist * 32}ms`,
                      }}
                    />
                  );
                }),
              )}
            </div>
            <div className="flex flex-col items-center text-center">
              <span
                className="font-mono text-[10px] uppercase tracking-[0.22em] text-[#55FFFF]"
                style={{ textShadow: '1px 1px 0 #122626' }}
              >
                {t('experience.tp_prefix')} · {destination.coord}
              </span>
              <span
                className="mt-1 font-pixel text-sm text-white"
                style={{ textShadow: '2px 2px 0 #1a1a1a' }}
              >
                {t(destination.labelKey)}
              </span>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export function PageTransition({ pageKey, children }: PageTransitionProps) {
  const reducedMotion = Boolean(useReducedMotion());
  // The live Outlet must not be retained in an exiting presence tree: it still
  // follows router context, so new/suspended pages can join an old exit queue.
  // Mount the latest route immediately and clean up the previous page/Canvas.
  return <PageContent key={pageKey} pageKey={pageKey} reducedMotion={reducedMotion}>{children}</PageContent>;
}
