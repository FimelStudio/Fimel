import React, { useEffect, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useReducedMotion } from 'motion/react';
import { useProjectCatalogue } from '../hooks/useProjectCatalogue';
import {
  ACHIEVEMENTS,
  playUiTone,
  setF3Open,
  toggleF3Open,
  useExperience,
} from '../lib/fimel-experience';

interface LiveMetrics {
  fps: number;
  frameMs: number;
  scrollX: number;
  scrollY: number;
  width: number;
  height: number;
  dpr: number;
}

const INITIAL_METRICS: LiveMetrics = {
  fps: 60,
  frameMs: 16.7,
  scrollX: 0,
  scrollY: 0,
  width: 0,
  height: 0,
  dpr: 1,
};

/**
 * Authentic Minecraft Java Edition F3 Debug HUD.
 * Dormant with zero overhead until toggled via F3 or `/f3`; displays only real browser telemetry.
 */
export const F3DebugOverlay: React.FC<{ isDark: boolean }> = ({ isDark }) => {
  const { t, i18n } = useTranslation();
  const location = useLocation();
  const reducedMotion = Boolean(useReducedMotion());
  const { projects } = useProjectCatalogue();
  const { f3Open, level, xp, unlocked, tntDetonated, blocksMined } = useExperience();
  const [metrics, setMetrics] = useState<LiveMetrics>(INITIAL_METRICS);

  // Global F3 shortcut (outside form inputs) + Escape to dismiss when active.
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      const inEditable = Boolean(
        target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT' || target.isContentEditable),
      );
      if (event.key === 'F3' && !inEditable && !event.ctrlKey && !event.metaKey && !event.altKey) {
        event.preventDefault();
        playUiTone('click');
        toggleF3Open();
      } else if (f3Open && event.key === 'Escape') {
        setF3Open(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [f3Open]);

  // Measure real FPS + live viewport/scroll coordinates only while the F3 HUD is open.
  useEffect(() => {
    if (!f3Open) return;
    let rafId = 0;
    let frames = 0;
    let windowStart = performance.now();

    const sample = (now: number) => {
      frames++;
      const elapsed = now - windowStart;
      if (elapsed >= 250) {
        const fps = Math.round((frames * 1000) / elapsed);
        const frameMs = Number((elapsed / Math.max(1, frames)).toFixed(1));
        setMetrics({
          fps,
          frameMs,
          scrollX: Math.round(window.scrollX),
          scrollY: Math.round(window.scrollY),
          width: window.innerWidth,
          height: window.innerHeight,
          dpr: Number((window.devicePixelRatio || 1).toFixed(2)),
        });
        frames = 0;
        windowStart = now;
      }
      rafId = requestAnimationFrame(sample);
    };

    // Immediate first snapshot so coordinates never flash 0x0 on open.
    const initFrame = requestAnimationFrame(() => {
      setMetrics({
        fps: 60,
        frameMs: 16.7,
        scrollX: Math.round(window.scrollX),
        scrollY: Math.round(window.scrollY),
        width: window.innerWidth,
        height: window.innerHeight,
        dpr: Number((window.devicePixelRatio || 1).toFixed(2)),
      });
      rafId = requestAnimationFrame(sample);
    });

    return () => {
      cancelAnimationFrame(initFrame);
      cancelAnimationFrame(rafId);
    };
  }, [f3Open]);

  if (!f3Open) return null;

  const lang = (i18n.resolvedLanguage ?? i18n.language ?? 'zh').split('-')[0].toUpperCase();
  const biome = isDark ? 'fimel:overworld_night' : 'fimel:overworld_day';
  const lineClass = 'inline-block bg-[#141414]/78 px-1.5 py-[1px] font-mono text-[11px] leading-[1.45] text-[#f4f4f5] tabular-nums';

  const leftLines = [
    'Fimel Studio (Minecraft Web / React 19)',
    `${metrics.fps} fps (${metrics.frameMs} ms/frame)`,
    `Route: ${location.pathname} · Chunks: ${projects.length} works`,
    `XYZ: ${metrics.scrollX} / ${metrics.scrollY} / ${metrics.width}x${metrics.height}`,
    `Biome: ${biome} [${lang}]`,
    `Advancements: ${unlocked.length}/${ACHIEVEMENTS.length} · Lv.${level} (${xp} XP)`,
    `Sandbox: TNT x${tntDetonated} · Mined x${blocksMined}`,
  ];

  const rightLines = [
    `Display: ${metrics.width}x${metrics.height} @${metrics.dpr}x`,
    `Motion: ${reducedMotion ? 'reduced' : 'full'}`,
    'Keys: [/] Cmd · [1-9] HUD · [F3] Debug',
  ];

  return (
    <aside
      aria-label="F3 Debug HUD"
      className="fixed inset-x-3 top-20 sm:top-[82px] z-[115] pointer-events-none flex items-start justify-between gap-4 select-none"
    >
      <div className="flex flex-col items-start gap-[2px]">
        {leftLines.map((line) => (
          <span key={line} className={lineClass} style={{ textShadow: '1px 1px 0 #000' }}>
            {line}
          </span>
        ))}
      </div>

      <div className="hidden md:flex flex-col items-end gap-[2px]">
        <button
          type="button"
          onClick={() => setF3Open(false)}
          aria-label={t('experience.f3_close')}
          className="pointer-events-auto inline-block bg-[#141414]/85 hover:bg-black px-2 py-[2px] font-mono text-[11px] text-[#55FFFF] border border-white/15 transition-colors focus-visible:outline-2 focus-visible:outline-diamond"
          style={{ textShadow: '1px 1px 0 #000' }}
        >
          [F3 ×]
        </button>
        {rightLines.map((line) => (
          <span key={line} className={lineClass} style={{ textShadow: '1px 1px 0 #000' }}>
            {line}
          </span>
        ))}
      </div>
    </aside>
  );
};
