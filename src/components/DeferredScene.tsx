import { Component, Suspense, useCallback, useEffect, useRef, useState } from 'react';
import type { ComponentType, ReactNode } from 'react';
import { useInView } from 'motion/react';
import { useTranslation } from 'react-i18next';
import { useAnimationActivity, usePageVisible } from '../hooks/useAnimationActivity';
import type { SceneLifecycleProps } from './sceneLifecycle';

type LoadedScene = ComponentType<SceneLifecycleProps & { isDark: boolean }>;
type SceneLoader = () => Promise<LoadedScene>;
type IdleWindow = Window & {
  requestIdleCallback?: (callback: () => void, options?: { timeout: number }) => number;
  cancelIdleCallback?: (id: number) => void;
};

// Keep in-memory module cache so revisiting Home or Studio mounts cached 3D scenes rapidly
// while still deferring first-ever download until after initial foreground paint.
const loadedCache = new Map<'particles' | 'core', LoadedScene>();

// Do not move these imports into module scope or React.lazy: their network,
// evaluation, and WebGL work must start after the foreground has painted.
const loadParticles: SceneLoader = () =>
  import('./ParticleBackground').then((module) => {
    loadedCache.set('particles', module.ParticleCubes);
    return module.ParticleCubes;
  });

const loadWorldCore: SceneLoader = () =>
  import('./WorldCore3D').then((module) => {
    loadedCache.set('core', module.WorldCore3D);
    return module.WorldCore3D;
  });

// Authentic Minecraft Java ChunkStatus rings (pure white center + green/blue/grey outer ring)
const ISLAND_LOADER_GRID = 9;
const ISLAND_CENTER = 4;
const ISLAND_CELLS = Array.from({ length: ISLAND_LOADER_GRID * ISLAND_LOADER_GRID }, (_, idx) => {
  const row = Math.floor(idx / ISLAND_LOADER_GRID);
  const col = idx % ISLAND_LOADER_GRID;
  const ring = Math.max(Math.abs(row - ISLAND_CENTER), Math.abs(col - ISLAND_CENTER));
  const color =
    ring <= 1
      ? '#ffffff'
      : ring === 2
        ? (row + col) % 3 === 0 ? '#cccccc' : '#22ab22'
        : ring === 3
          ? (row + col) % 2 === 0 ? '#31517d' : '#22ab22'
          : (row + col) % 2 === 0 ? '#525c86' : '#999999';
  return { id: idx, ring, color };
});

const MINI_BADGE_CELLS: readonly { color: string; delay: number }[] = [
  { color: '#999999', delay: 240 }, { color: '#31517d', delay: 180 }, { color: '#22ab22', delay: 120 }, { color: '#31517d', delay: 180 }, { color: '#999999', delay: 240 },
  { color: '#31517d', delay: 180 }, { color: '#22ab22', delay: 100 }, { color: '#ffffff', delay: 50 }, { color: '#22ab22', delay: 100 }, { color: '#31517d', delay: 180 },
  { color: '#22ab22', delay: 120 }, { color: '#ffffff', delay: 50 }, { color: '#ffffff', delay: 0 }, { color: '#ffffff', delay: 50 }, { color: '#22ab22', delay: 120 },
  { color: '#31517d', delay: 180 }, { color: '#22ab22', delay: 100 }, { color: '#ffffff', delay: 50 }, { color: '#22ab22', delay: 100 }, { color: '#31517d', delay: 180 },
  { color: '#999999', delay: 240 }, { color: '#31517d', delay: 180 }, { color: '#22ab22', delay: 120 }, { color: '#31517d', delay: 180 }, { color: '#999999', delay: 240 },
];

class SceneErrorBoundary extends Component<{ children: ReactNode; onFailure: () => void }, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError() { return { failed: true }; }

  componentDidCatch() {
    // A decorative canvas must never escape into the page/router boundary.
    this.props.onFailure();
  }

  render() { return this.state.failed ? null : this.props.children; }
}

function supportsWebGL2() {
  const canvas = document.createElement('canvas');
  try {
    const gl = canvas.getContext('webgl2', { powerPreference: 'low-power' });
    if (!gl) return false;
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return true;
  } catch {
    return false;
  }
}

function DeferredScene({
  isDark,
  loader,
  kind,
  showBadge = true,
}: {
  isDark: boolean;
  loader: SceneLoader;
  kind: 'particles' | 'core';
  showBadge?: boolean;
}) {
  const { t } = useTranslation();
  const container = useRef<HTMLDivElement>(null);
  const { active, reducedMotion, constrained } = useAnimationActivity(container);
  const pageVisible = usePageVisible();
  // Pre-warm the Studio Cherry Island 3D diorama earlier (420px before viewport) so it is ready on scroll.
  const nearForCore = useInView(container, { margin: '420px', amount: 'some' });
  const shouldActivate = kind === 'core' ? (pageVisible && (active || nearForCore)) : active;

  const [Scene, setScene] = useState<LoadedScene | null>(null);
  const [loading, setLoading] = useState(false);
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);
  const saveData = Boolean((navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData);
  const staticOnly = reducedMotion || saveData;
  const markReady = useCallback(() => setReady(true), []);
  const markFailed = useCallback(() => setFailed(true), []);

  useEffect(() => {
    if (!shouldActivate || staticOnly || Scene || failed) return;
    let cancelled = false;
    let firstFrame = 0;
    let secondFrame = 0;
    let delayTimer = 0;
    let idleId: number | undefined;
    const idleWindow = window as IdleWindow;
    const cached = loadedCache.get(kind);

    const start = () => {
      if (cancelled || document.hidden) return;
      if (!supportsWebGL2()) { setFailed(true); return; }
      setLoading(true);
      if (cached) {
        setScene(() => cached);
        return;
      }
      void loader().then((Loaded) => {
        if (!cancelled) setScene(() => Loaded);
      }).catch(() => {
        if (!cancelled) setFailed(true);
      });
    };

    // Keep first-visit foreground paint unblocked while cutting total wait dramatically:
    // - cached modules resume in ~60-120ms
    // - core cherry island starts in ~80ms (pre-warmed 420px ahead)
    // - particles waits 520ms on desktop so fast route navigation cancels cleanly
    const waitMs = cached
      ? (kind === 'core' ? 40 : 120)
      : constrained
        ? (kind === 'core' ? 450 : 1400)
        : (kind === 'core' ? 80 : 520);

    firstFrame = requestAnimationFrame(() => {
      secondFrame = requestAnimationFrame(() => {
        delayTimer = window.setTimeout(() => {
          if (kind === 'core' || cached || !idleWindow.requestIdleCallback) {
            start();
          } else {
            idleId = idleWindow.requestIdleCallback(start, { timeout: 180 });
          }
        }, waitMs);
      });
    });

    return () => {
      cancelled = true;
      cancelAnimationFrame(firstFrame);
      cancelAnimationFrame(secondFrame);
      clearTimeout(delayTimer);
      if (idleId !== undefined) idleWindow.cancelIdleCallback?.(idleId);
    };
  }, [Scene, constrained, failed, kind, loader, shouldActivate, staticOnly]);

  useEffect(() => {
    if (!shouldActivate || staticOnly || !loading || ready || failed) return;
    // Includes slow module downloads, WebGL setup, and suspended textures. The
    // watchdog is local: it never controls document loading or navigation.
    const timeout = window.setTimeout(markFailed, 8000);
    return () => clearTimeout(timeout);
  }, [failed, loading, markFailed, ready, shouldActivate, staticOnly]);

  const status = failed ? 'fallback' : staticOnly ? 'static' : ready ? 'ready' : loading ? 'loading' : 'waiting';
  const showPendingUi = status === 'waiting' || status === 'loading';

  return (
    <div
      ref={container}
      className="relative h-full w-full pointer-events-none"
      aria-hidden={kind === 'particles' ? 'true' : undefined}
      data-deferred-scene={kind}
      data-scene-state={status}
    >
      <div
        aria-hidden="true"
        className="absolute inset-0 pointer-events-none transition-opacity duration-500 hero-voxel-grid"
        style={{
          backgroundColor: kind === 'particles' ? (isDark ? '#0d1117' : '#f4f4f5') : 'transparent',
          opacity: ready ? 0.3 : 0.85,
        }}
      />

      {/* Subtle architectural radar sweep across the voxel grid while 3D chunks compile */}
      {showPendingUi && (
        <div
          aria-hidden="true"
          className="scene-grid-sweep pointer-events-none absolute inset-0"
        />
      )}

      {/* Centered authentic Minecraft Java chunk-generation loader inside the Cherry Island frame */}
      {kind === 'core' && showPendingUi && (
        <div
          role="status"
          aria-live="polite"
          className="pointer-events-none absolute inset-0 z-10 flex flex-col items-center justify-center gap-4 px-4"
        >
          <div className="grid grid-cols-9 bg-black/75 p-1.5 border border-line/80 shadow-lg">
            {ISLAND_CELLS.map((cell) => (
              <span
                key={cell.id}
                className="scene-chunk-cell block h-2.5 w-2.5 sm:h-3 sm:w-3"
                style={{
                  backgroundColor: cell.color,
                  animationDelay: `${cell.ring * 130}ms`,
                }}
              />
            ))}
          </div>
          <div className="flex flex-col items-center gap-1 text-center">
            <span className="font-mono text-xs tracking-wide text-content">
              {t('experience.scene_loading_island')}
            </span>
            <span className="font-pixel text-[10px] tracking-[0.2em] text-brand uppercase">
              CHERRY ISLAND // 3D
            </span>
          </div>
        </div>
      )}

      {/* Unobtrusive corner chunk-loading indicator for the Hero 3D particle background */}
      {kind === 'particles' && showBadge && showPendingUi && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute right-5 top-24 z-10 hidden sm:flex items-center gap-2.5 border border-line/80 bg-surface/85 dark:bg-surface/80 backdrop-blur-sm px-3 py-1.5 shadow-sm"
        >
          <div className="grid grid-cols-5 bg-black/80 p-0.5">
            {MINI_BADGE_CELLS.map((cell, idx) => (
              <span
                key={idx}
                className="scene-chunk-cell block h-1 w-1"
                style={{
                  backgroundColor: cell.color,
                  animationDelay: `${cell.delay}ms`,
                }}
              />
            ))}
          </div>
          <span className="font-mono text-[10px] tracking-wider text-content-muted">
            {t('experience.scene_loading_particles')}
          </span>
        </div>
      )}

      {!failed && !staticOnly && Scene && (ready || shouldActivate) && (
        <div className={`absolute inset-0 transition-opacity duration-500 ease-out motion-reduce:transition-none ${ready ? 'opacity-100' : 'opacity-0'}`}>
          <SceneErrorBoundary onFailure={markFailed}>
            <Suspense fallback={null}>
              <Scene isDark={isDark} onReady={markReady} onUnavailable={markFailed} />
            </Suspense>
          </SceneErrorBoundary>
        </div>
      )}
    </div>
  );
}

export function DeferredParticleScene({ isDark, showBadge = true }: { isDark: boolean; showBadge?: boolean }) {
  return <DeferredScene isDark={isDark} loader={loadParticles} kind="particles" showBadge={showBadge} />;
}

export function DeferredWorldCore({ isDark }: { isDark: boolean }) {
  return <DeferredScene isDark={isDark} loader={loadWorldCore} kind="core" />;
}
