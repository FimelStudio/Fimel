import React, { useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { Check, Lock, Trophy, X } from 'lucide-react';
import { PixelBlockIcon } from './PixelBlockIcon';
import { useModalScrollLock } from '../hooks/useModalScrollLock';
import {
  ACHIEVEMENTS,
  ACHIEVEMENT_MAP,
  dismissCurrentToast,
  setAchievementsOpen,
  useExperience,
} from '../lib/fimel-experience';

export const AchievementToast: React.FC = () => {
  const { t, i18n } = useTranslation();
  const basePath = import.meta.env.BASE_URL;
  const language = (i18n.resolvedLanguage ?? i18n.language ?? 'zh').split('-')[0] as 'zh' | 'en' | 'ja';
  const locale: 'zh' | 'en' | 'ja' = language === 'en' || language === 'ja' ? language : 'zh';
  const { toastQueue, achievementsOpen, unlocked, xp, level, tntDetonated, blocksMined } = useExperience();
  const overlayRef = useRef<HTMLDivElement>(null);
  const gridRef = useRef<HTMLDivElement>(null);
  useModalScrollLock(achievementsOpen, overlayRef, gridRef);

  const currentId = toastQueue[0];
  const currentDef = currentId ? ACHIEVEMENT_MAP[currentId] : null;

  useEffect(() => {
    if (!achievementsOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setAchievementsOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [achievementsOpen]);

  return (
    <>
      {/* Original-style Minecraft Advancement Toast (now localized + real voxel icon) */}
      <div
        role={currentDef ? 'status' : undefined}
        aria-live="polite"
        onClick={dismissCurrentToast}
        className="fixed right-2 top-24 z-[120] flex h-[66px] w-[min(336px,calc(100vw-16px))] items-center bg-contain bg-center bg-no-repeat px-3.5 transition-transform duration-500 ease-[cubic-bezier(0.16,1,0.3,1)] motion-reduce:transition-none md:right-8 md:top-24 image-rendering-pixelated cursor-pointer"
        style={{
          backgroundImage: `url('${basePath}assets/images/ui/minecraft/Toast_advancement.png')`,
          transform: currentDef ? 'translateX(0)' : 'translateX(155%)',
          pointerEvents: currentDef ? 'auto' : 'none',
        }}
        aria-hidden={!currentDef}
      >
        <div className="flex w-[46px] shrink-0 items-center justify-center pl-1">
          {currentDef && (
            <PixelBlockIcon
              top={currentDef.textureTop}
              side={currentDef.textureSide}
              size={30}
              tintTop={currentDef.id === 'first_steps' ? '#7cb342' : undefined}
            />
          )}
        </div>
        <div
          className="ml-3 flex min-w-0 flex-col justify-center font-pixel text-[12px] leading-[1.3] tracking-wide"
          style={{ textShadow: '2px 2px 0 #2b2b2b' }}
        >
          <span className="truncate text-[#FFFF55]">{t('experience.advancement_made')}</span>
          <span className="truncate text-white">
            {currentDef ? currentDef.copy[locale].title : ''}
          </span>
        </div>
      </div>

      {/* World Advancements Progress Drawer/Modal */}
      {achievementsOpen && (
        <div
          ref={overlayRef}
          className="fixed inset-0 z-[130] flex items-center justify-center bg-black/60 backdrop-blur-[4px] p-4 overscroll-contain"
          role="dialog"
          aria-modal="true"
          aria-label={t('experience.achievements_title')}
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setAchievementsOpen(false);
          }}
        >
          <div className="w-full max-w-2xl overflow-hidden border border-line bg-surface text-content shadow-2xl">
            <div className="flex items-start justify-between gap-4 border-b border-line bg-surface-raised/60 px-5 py-4">
              <div className="flex items-center gap-3">
                <span className="flex h-10 w-10 items-center justify-center border border-brand/40 bg-brand/10 text-brand">
                  <Trophy size={18} aria-hidden="true" />
                </span>
                <div>
                  <h2 className="text-lg font-bold tracking-tight">{t('experience.achievements_title')}</h2>
                  <p className="text-xs text-content-muted">{t('experience.achievements_subtitle')}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setAchievementsOpen(false)}
                aria-label={t('experience.achievements_close')}
                className="hover-target flex h-10 w-10 items-center justify-center text-content-muted hover:bg-surface-raised hover:text-content focus-visible:outline-2 focus-visible:outline-diamond"
              >
                <X size={18} />
              </button>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-5 py-3 text-xs font-mono text-content-muted">
              <div className="flex items-center gap-4 tabular-nums">
                <span className="font-pixel text-[#55FF55] drop-shadow-[0_1px_1px_rgba(0,0,0,0.45)]">Lv.{level}</span>
                <span>{xp} XP</span>
                <span>{unlocked.length} / {ACHIEVEMENTS.length} {t('experience.achievements_unlocked')}</span>
              </div>
              {(tntDetonated > 0 || blocksMined > 0) && (
                <div className="flex items-center gap-3 tabular-nums">
                  {tntDetonated > 0 && <span>TNT ×{tntDetonated}</span>}
                  {blocksMined > 0 && <span>MINE ×{blocksMined}</span>}
                </div>
              )}
            </div>

            <div ref={gridRef} data-lenis-prevent className="grid max-h-[60dvh] grid-cols-1 gap-3 overflow-y-auto overscroll-contain p-5 sm:grid-cols-2">
              {ACHIEVEMENTS.map((item) => {
                const isDone = unlocked.includes(item.id);
                const copy = item.copy[locale];
                return (
                  <div
                    key={item.id}
                    className={`flex items-start gap-3.5 border p-3.5 transition-colors ${isDone ? 'border-brand/50 bg-brand/5' : 'border-line bg-canvas/50 opacity-80'}`}
                  >
                    <div className={`flex h-11 w-11 shrink-0 items-center justify-center border ${isDone ? 'border-brand/40 bg-surface' : 'border-line bg-surface-raised grayscale opacity-60'}`}>
                      <PixelBlockIcon
                        top={item.textureTop}
                        side={item.textureSide}
                        size={28}
                        tintTop={item.id === 'first_steps' ? '#7cb342' : undefined}
                      />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <h3 className="truncate text-sm font-bold">{copy.title}</h3>
                        <span className={`inline-flex shrink-0 items-center gap-1 font-mono text-[10px] ${isDone ? 'text-brand' : 'text-content-muted'}`}>
                          {isDone ? <Check size={12} /> : <Lock size={11} />}
                          +{item.xp} XP
                        </span>
                      </div>
                      <p className="mt-1 text-xs leading-relaxed text-content-muted">
                        {isDone ? copy.desc : copy.hint}
                      </p>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </>
  );
};
