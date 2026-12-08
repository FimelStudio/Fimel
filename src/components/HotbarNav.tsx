import React, { useState, useEffect, useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { ChevronUp, ChevronDown, Trophy, Volume2, VolumeX } from 'lucide-react';
import { useLocation, useNavigate } from 'react-router-dom';
import { motion, useReducedMotion } from 'motion/react';
import { PixelBlockIcon } from './PixelBlockIcon';
import {
  ACHIEVEMENTS,
  playUiTone,
  setAchievementsOpen,
  setHudOpen,
  toggleSoundEnabled,
  useExperience,
} from '../lib/fimel-experience';

interface HotbarNavProps {
  scrollProgress: number;
  handleNavClick: (e: React.MouseEvent<HTMLAnchorElement>, id: string) => void;
  activePage: string;
  compactCorner?: boolean;
}

export default function HotbarNav({ scrollProgress, handleNavClick, activePage, compactCorner = false }: HotbarNavProps) {
  const { t } = useTranslation();
  const location = useLocation();
  const navigate = useNavigate();
  const reducedMotion = useReducedMotion();
  const basePath = import.meta.env.BASE_URL;
  const { hudOpen, level, unlocked, soundEnabled, commandOpen, achievementsOpen } = useExperience();
  const [activeSlot, setActiveSlot] = useState(0);
  const [hoveredSlot, setHoveredSlot] = useState<number | null>(null);

  const slots = useMemo(() => [
    { id: '#hero', tooltip: t('experience.hud_home'), color: '#FFFF55', page: 'home', top: 'block_top.png', side: 'block_side.png', tintTop: '#7cb342' },
    { id: '#quick-entry', tooltip: t('home.featured_cta'), color: '#55FFFF', page: 'home', top: 'diamond_block.png', side: 'diamond_block.png' },
    { id: '#/studio', tooltip: t('nav.about'), color: '#55FF55', page: 'studio', top: 'emerald_block.png', side: 'emerald_block.png' },
    { id: '#/docs', tooltip: t('nav.docs'), color: '#FFFFFF', page: 'docs', top: 'oak_log_top.png', side: 'oak_log.png' },
    { id: '#/works?type=datapacks', tooltip: t('nav.nav_datapacks'), color: '#FF7777', page: 'works', top: 'redstone_block.png', side: 'redstone_block.png' },
    { id: '#/works?type=bedrock', tooltip: t('nav.nav_maps_be'), color: '#FACC15', page: 'works', top: 'gold_block.png', side: 'gold_block.png' },
    { id: '#/works?type=java', tooltip: t('nav.nav_maps_je'), color: '#93C5FD', page: 'works', top: 'ice.png', side: 'ice.png' },
    { id: '#/works?type=tools', tooltip: t('nav.nav_tools'), color: '#FFFFFF', page: 'works', top: 'crafting_table_top.png', side: 'crafting_table_side.png' },
    { id: '#/works?type=mods', tooltip: t('nav.nav_mods'), color: '#C084FC', page: 'works', top: 'obsidian.png', side: 'obsidian.png' },
  ], [t]);

  const currentType = new URLSearchParams(location.search).get('type') || 'bedrock';
  const activePageSlot = activePage === 'works'
    ? slots.findIndex(slot => slot.id === `#/works?type=${currentType}`)
    : activePage !== 'home' ? slots.findIndex(slot => slot.page === activePage) : -1;
  const visibleActiveSlot = activePageSlot !== -1 ? activePageSlot : activeSlot;

  const displaySlotIndex = hoveredSlot !== null ? hoveredSlot : visibleActiveSlot;
  const displaySlot = slots[displaySlotIndex];

  // Native Minecraft 1–9 keyboard slot switching when not typing in an input.
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (commandOpen || achievementsOpen || event.ctrlKey || event.metaKey || event.altKey) return;
      const target = event.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT' || target.isContentEditable)) return;
      const num = Number(event.key);
      if (Number.isInteger(num) && num >= 1 && num <= slots.length) {
        const slot = slots[num - 1];
        if (!slot) return;
        event.preventDefault();
        setActiveSlot(num - 1);
        playUiTone('click');
        if (slot.id.startsWith('#/')) {
          navigate(slot.id.slice(1));
        } else if (slot.id.startsWith('#')) {
          if (location.pathname !== '/') {
            navigate('/', { state: { scrollTo: slot.id } });
          } else {
            const el = document.getElementById(slot.id.slice(1));
            if (slot.id === '#hero') window.scrollTo({ top: 0, behavior: reducedMotion ? 'instant' : 'smooth' });
            else el?.scrollIntoView({ behavior: reducedMotion ? 'instant' : 'smooth' });
          }
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [achievementsOpen, commandOpen, location.pathname, navigate, reducedMotion, slots]);

  useEffect(() => {
    if (activePage !== 'home') return;

    const homeSections = [
      { id: 'hero', slotIndex: 0 },
      { id: 'quick-entry', slotIndex: 1 },
      { id: 'about', slotIndex: 2 },
      { id: 'works', slotIndex: 5 },
    ];

    const observer = new IntersectionObserver(entries => {
      const section = entries.filter(entry => entry.isIntersecting).at(-1);
      if (!section) return;
      const slot = homeSections.find(item => item.id === section.target.id);
      if (slot) setActiveSlot(slot.slotIndex);
    }, { rootMargin: '-35% 0px -60% 0px' });

    const observed = new Set<HTMLElement>();
    const observeSections = () => homeSections.forEach(section => {
      const element = document.getElementById(section.id);
      if (element && !observed.has(element)) {
        observed.add(element);
        observer.observe(element);
      }
    });
    observeSections();
    const mountObserver = new MutationObserver(observeSections);
    mountObserver.observe(document.getElementById('main-content') || document.body, { childList: true, subtree: true });
    return () => {
      observer.disconnect();
      mountObserver.disconnect();
    };
  }, [activePage]);

  const clampedProgress = Math.max(0, Math.min(1, scrollProgress));

  const positionClass = hudOpen
    ? 'left-1/2 -translate-x-1/2 bottom-4 md:bottom-8'
    : compactCorner
      ? 'right-4 bottom-4 md:right-6 md:bottom-6'
      : 'right-4 bottom-4 md:right-auto md:left-1/2 md:-translate-x-1/2 md:bottom-8';

  return (
    <div className={`fixed z-[60] flex flex-col items-center drop-shadow-2xl pointer-events-none ${positionClass}`}>
      {/* Classic crisp Minecraft-framed HUD toggle button */}
      <button
        type="button"
        onClick={() => {
          setHudOpen(!hudOpen);
          playUiTone('click');
        }}
        aria-expanded={hudOpen}
        aria-controls="fimel-hud-panel"
        aria-label={hudOpen ? t('experience.hud_hide') : t('experience.hud_show')}
        className="bg-[#1a1a1a]/90 hover:bg-black border-2 border-[#555] px-3.5 h-[32px] md:h-[40px] text-white font-mono text-[10px] md:text-sm image-rendering-pixelated flex items-center justify-center gap-2 pointer-events-auto min-w-[108px] md:min-w-[144px] rounded-lg transition-colors focus-visible:outline-2 focus-visible:outline-diamond"
        style={{ boxShadow: 'inset 0 0 0 2px rgba(0,0,0,0.8)' }}
      >
        {hudOpen ? <ChevronDown size={14} className="text-[#FFFF55]" /> : <ChevronUp size={14} className="text-[#55FF55]" />}
        <span>{hudOpen ? t('experience.hud_hide') : t('experience.hud_show')}</span>
      </button>

      {/* Pure floating Minecraft HUD with zero outer panel backdrop */}
      {hudOpen && (
        <motion.div
          id="fimel-hud-panel"
          className="mt-2 flex flex-col items-center"
          initial={reducedMotion ? false : { opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: reducedMotion ? 0 : 0.2, ease: [0.16, 1, 0.3, 1] }}
        >
          {/* Floating slot name with authentic pixel drop-shadow */}
          <div
            className="text-white text-xs md:text-sm font-mono font-semibold tracking-wider h-5 md:h-6 transition-colors duration-150 mb-1 pointer-events-none flex items-center"
            style={{
              textShadow: '2px 2px 0px #2b2b2b, -1px -1px 0px rgba(0,0,0,0.65), 1px -1px 0px rgba(0,0,0,0.65), -1px 1px 0px rgba(0,0,0,0.65)',
              color: displaySlot?.color || '#FFFFFF',
            }}
          >
            {displaySlot?.tooltip}
          </div>

          {/* Floating XP bar with authentic Minecraft centered green level number */}
          <div className="flex flex-col items-center mb-1 md:mb-1.5 pointer-events-none">
            <span
              className="font-pixel text-[11px] md:text-xs text-[#80FF20] tabular-nums leading-none mb-0.5"
              style={{ textShadow: '1px 1px 0 #122900, -1px 1px 0 #122900, 1px -1px 0 #122900, -1px -1px 0 #122900' }}
            >
              {level}
            </span>
            <div
              className="w-[273px] h-[7.5px] md:w-[364px] md:h-[10px] bg-no-repeat bg-cover image-rendering-pixelated drop-shadow-md"
              style={{ backgroundImage: `url(${basePath}assets/images/ui/minecraft/experience_bar_background.png)` }}
            >
              <div
                className="h-full w-full bg-no-repeat bg-cover image-rendering-pixelated transition-[clip-path] duration-150 ease-out"
                style={{
                  backgroundImage: `url(${basePath}assets/images/ui/minecraft/experience_bar_progress.png)`,
                  clipPath: `inset(0 ${(1 - clampedProgress) * 100}% 0 0)`,
                }}
              />
            </div>
          </div>

          {/* 9-slot Pixel Hotbar centered strictly with XP bar; offhand utility slots sit cleanly on the right */}
          <div className="relative pointer-events-auto">
            <div
              className="w-[273px] h-[33px] md:w-[364px] md:h-[44px] bg-no-repeat bg-cover image-rendering-pixelated relative flex"
              style={{ backgroundImage: `url(${basePath}assets/images/ui/minecraft/Hotbar.png)` }}
            >
              {slots.map((slot, idx) => {
                const isSelected = idx === visibleActiveSlot;
                return (
                  <a
                    key={slot.id}
                    href={slot.id}
                    onClick={(e) => {
                      playUiTone('click');
                      handleNavClick(e, slot.id);
                    }}
                    onMouseEnter={() => setHoveredSlot(idx)}
                    onMouseLeave={() => setHoveredSlot(null)}
                    onFocus={() => setHoveredSlot(idx)}
                    onBlur={() => setHoveredSlot(null)}
                    aria-label={`${idx + 1}. ${slot.tooltip}`}
                    aria-current={isSelected ? 'location' : undefined}
                    className="flex-1 h-full cursor-pointer hover:bg-white/15 transition-colors flex items-center justify-center relative z-10 group focus-visible:outline-2 focus-visible:outline-diamond"
                  >
                    <PixelBlockIcon
                      top={slot.top}
                      side={slot.side}
                      tintTop={slot.tintTop}
                      size={22}
                      className={`transition-transform duration-200 group-hover:scale-115 ${isSelected ? 'scale-110' : 'opacity-85 group-hover:opacity-100'}`}
                    />
                  </a>
                );
              })}

              {/* Hotbar Selection Ring */}
              <div
                className="absolute top-[-1.5px] md:top-[-2px] w-[36px] h-[36px] md:w-[48px] md:h-[48px] pointer-events-none bg-no-repeat bg-cover transition-transform duration-200 ease-out image-rendering-pixelated hidden md:block z-20"
                style={{
                  backgroundImage: `url(${basePath}assets/images/ui/minecraft/Hotbar_selection.png)`,
                  left: '-2px',
                  transform: `translateX(${visibleActiveSlot * 40}px)`,
                }}
              />
              <div
                className="absolute top-[-1.5px] w-[36px] h-[36px] pointer-events-none bg-no-repeat bg-cover transition-transform duration-200 ease-out image-rendering-pixelated md:hidden z-20"
                style={{
                  backgroundImage: `url(${basePath}assets/images/ui/minecraft/Hotbar_selection.png)`,
                  left: '-1.5px',
                  transform: `translateX(${visibleActiveSlot * 30.33}px)`,
                }}
              />
            </div>

            {/* Compact offhand-style Advancement & Sound toggles floating off the right edge of the centered hotbar */}
            <div className="hidden sm:flex items-center gap-1 absolute left-full ml-2 top-0">
              <button
                type="button"
                onClick={() => setAchievementsOpen(true)}
                aria-label={t('experience.hud_achievements')}
                title={`${t('experience.hud_achievements')} (${unlocked.length}/${ACHIEVEMENTS.length})`}
                className="relative flex h-[33px] w-[33px] md:h-[44px] md:w-[44px] items-center justify-center bg-[#1a1a1a]/90 hover:bg-black border-2 border-[#555] text-yellow-300 transition-colors focus-visible:outline-2 focus-visible:outline-diamond"
                style={{ boxShadow: 'inset 0 0 0 2px rgba(0,0,0,0.8)' }}
              >
                <Trophy size={15} aria-hidden="true" />
                <span className="absolute right-0.5 bottom-0 font-mono text-[8px] md:text-[9px] font-bold text-white leading-none" style={{ textShadow: '1px 1px 0 #000' }}>
                  {unlocked.length}
                </span>
              </button>
              <button
                type="button"
                onClick={toggleSoundEnabled}
                aria-label={soundEnabled ? t('experience.hud_sound_on') : t('experience.hud_sound_off')}
                title={soundEnabled ? t('experience.hud_sound_on') : t('experience.hud_sound_off')}
                className="flex h-[33px] w-[33px] md:h-[44px] md:w-[44px] items-center justify-center bg-[#1a1a1a]/90 hover:bg-black border-2 border-[#555] text-white/85 hover:text-white transition-colors focus-visible:outline-2 focus-visible:outline-diamond"
                style={{ boxShadow: 'inset 0 0 0 2px rgba(0,0,0,0.8)' }}
              >
                {soundEnabled ? <Volume2 size={15} aria-hidden="true" /> : <VolumeX size={15} aria-hidden="true" />}
              </button>
            </div>
          </div>
        </motion.div>
      )}
    </div>
  );
}
