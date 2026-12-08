import React, { useState } from 'react';
import { useOutletContext, Link } from 'react-router-dom';
import { useTranslation, Trans } from 'react-i18next';
import { Diamond, ArrowUpRight, Terminal } from 'lucide-react';
import { HeroTitleReveal } from '../components/HeroTitleReveal';
import { InteractiveStudioImage } from '../components/InteractiveStudioImage';
import { HomeSpotlights } from '../components/HomeSpotlights';
import { HomeFeaturedWorks } from '../components/HomeFeaturedWorks';
import { DeferredParticleScene } from '../components/DeferredScene';
import { RecentUpdates } from '../components/RecentUpdates';
import { MinecraftTooltip } from '../components/MinecraftTooltip';
import { MagneticLink } from '../components/MagneticLink';
import { EMPTY_TOOLTIP_LORE, type TooltipLore } from '../lib/tooltip-lore';
import { useProjectCatalogue } from '../hooks/useProjectCatalogue';
import { localizedText } from '../content/projects';
import { setCommandPaletteOpen } from '../lib/fimel-experience';

export const Home: React.FC = () => {
  const { isDark } = useOutletContext<{ isDark: boolean; basePath: string }>();
  const { t, i18n } = useTranslation();
  const { site } = useProjectCatalogue();
  const studioTitle = localizedText(site?.studio.title, i18n.resolvedLanguage ?? 'zh');
  const [tooltipLore, setTooltipLore] = useState<TooltipLore>(EMPTY_TOOLTIP_LORE);

  return (
    <>
      <section id="hero" className="relative w-full min-h-[100dvh] overflow-hidden flex flex-col justify-center px-6 md:px-12 lg:px-20 bg-paper dark:bg-canvas transition-colors duration-700 pt-24 pb-16">
        <div className="absolute inset-0 z-0 pointer-events-none">
          <DeferredParticleScene isDark={isDark} />
        </div>
        {/* Subtle edge vignette without veiling the 3D floating blocks */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 z-[1]"
          style={{
            background: isDark
              ? 'radial-gradient(ellipse 80% 70% at 50% 50%, rgba(13,17,23,0.18) 0%, rgba(13,17,23,0.06) 60%, rgba(13,17,23,0.42) 100%)'
              : 'radial-gradient(ellipse 80% 70% at 50% 50%, rgba(244,244,245,0.12) 0%, rgba(244,244,245,0.0) 65%, rgba(244,244,245,0.28) 100%)',
          }}
        />

        <div className="relative z-10 w-full max-w-[1600px] mx-auto flex flex-col pointer-events-none">
          {/* Top-Left: "构筑" */}
          <div className="flex flex-col items-start w-full">
            <div className="pointer-events-auto flex items-center gap-4 mb-4 font-mono text-[10px] md:text-xs uppercase tracking-[0.2em] text-content-muted">
              <span className="w-8 md:w-12 h-px bg-brand" />
              {t('home.studio_label')}
            </div>
            <HeroTitleReveal
              delay={0.25}
              className="hero-title text-[20vw] sm:text-[18vw] lg:text-[15.5vw] leading-[0.94] font-black tracking-tighter uppercase text-obsidian dark:text-content transition-colors duration-500 pr-[0.04em]"
            >
              {t('hero.crafting')}
            </HeroTitleReveal>
          </div>

          {/* Middle: Subtext nested right below "构筑" with clean contrast backing */}
          <div className="w-full flex justify-start lg:pl-[1.5vw] mt-4 md:mt-8 mb-8 md:mb-12 pointer-events-auto">
            <div className="max-w-md lg:max-w-xl rounded-sm bg-paper/75 dark:bg-canvas/70 backdrop-blur-[3px] px-3.5 py-2 border border-obsidian/8 dark:border-line/60">
              <p className="text-base md:text-lg font-normal tracking-wide text-content dark:text-content leading-relaxed font-sans transition-colors duration-500">
                <Trans i18nKey="hero.sub" />
              </p>
            </div>
          </div>

          {/* Bottom-Right: "THE 无限" */}
          <div className="flex flex-col items-end w-full lg:-mt-10">
            <HeroTitleReveal
              delay={0.45}
              className="hero-title text-[20vw] sm:text-[18vw] lg:text-[15.5vw] leading-[0.94] font-black tracking-tighter uppercase text-obsidian dark:text-content transition-colors duration-500 flex items-baseline justify-end gap-3 md:gap-6 pr-[0.04em]"
            >
              <span className="italic text-content-muted font-sans font-light text-[6.5vw] lg:text-[4.8vw] tracking-normal mb-2 md:mb-4">THE</span>
              {t('hero.worlds')}
            </HeroTitleReveal>
          </div>

          {/* Bottom Row: Subtle interactive sandbox cue (left) + CTAs (right) */}
          <div className="w-full flex flex-col-reverse md:flex-row md:items-end justify-between gap-6 mt-8 pointer-events-auto">
            <button
              type="button"
              onClick={() => setCommandPaletteOpen(true)}
              className="hover-target hidden md:inline-flex items-center gap-2.5 self-start rounded-sm border border-line/80 bg-surface/80 dark:bg-surface/75 backdrop-blur-sm px-3.5 py-2 font-mono text-[11px] text-content-muted hover:border-brand hover:text-content transition-colors focus-visible:outline-2 focus-visible:outline-diamond"
            >
              <Terminal size={13} className="text-brand shrink-0" aria-hidden="true" />
              <span>{t('experience.hero_sandbox_hint')}</span>
            </button>

            <div className="flex flex-col sm:flex-row gap-4 w-full sm:w-auto sm:ml-auto">
              <MagneticLink
                to="/"
                state={{ scrollTo: '#quick-entry' }}
                className="hover-target group relative inline-flex h-12 md:h-14 w-full sm:w-auto items-center justify-between gap-6 whitespace-nowrap bg-obsidian dark:bg-diamond text-white dark:text-obsidian px-8 font-mono text-[10px] md:text-xs font-bold uppercase tracking-[0.15em] transition-all hover:bg-brand dark:hover:bg-[#35dddd] active:scale-[0.98]"
              >
                <span className="relative z-10">{t('home.featured_cta')}</span>
                <ArrowUpRight className="w-4 h-4 relative z-10 transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5" />
              </MagneticLink>
              <Link
                to="/works?type=java"
                className="hover-target group inline-flex h-12 md:h-14 items-center justify-between gap-6 whitespace-nowrap border border-obsidian/30 dark:border-line bg-surface/80 dark:bg-surface-raised/90 backdrop-blur-sm px-8 font-mono text-[10px] md:text-xs font-bold uppercase tracking-[0.15em] text-obsidian dark:text-content transition-all hover:border-obsidian dark:hover:border-diamond hover:bg-surface dark:hover:bg-surface active:scale-[0.98]"
              >
                <span>{t('home.current_cta')}</span>
                <ArrowUpRight className="w-4 h-4 transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5" />
              </Link>
            </div>
          </div>
        </div>
      </section>

      <div className="w-full overflow-hidden bg-obsidian dark:bg-diamond text-white dark:text-obsidian py-5 flex whitespace-nowrap z-10 relative transition-colors duration-700">
        <div className="animate-marquee flex gap-12 items-center text-2xl font-bold uppercase tracking-widest shrink-0 px-6">
          <span>{t('marq.pvp')}</span> <Diamond size={20} />
          <span>{t('marq.rpg')}</span> <Diamond size={20} />
          <span>{t('marq.puz')}</span> <Diamond size={20} />
          <span>{t('marq.vdl')}</span> <Diamond size={20} />
          <span>{t('marq.jve')}</span> <Diamond size={20} />
          <span>{t('marq.pvp')}</span> <Diamond size={20} />
          <span>{t('marq.rpg')}</span> <Diamond size={20} />
          <span>{t('marq.puz')}</span> <Diamond size={20} />
          <span>{t('marq.vdl')}</span> <Diamond size={20} />
          <span>{t('marq.jve')}</span> <Diamond size={20} />
        </div>
        <div className="animate-marquee flex gap-12 items-center text-2xl font-bold uppercase tracking-widest shrink-0 px-6" aria-hidden="true">
          <span>{t('marq.pvp')}</span> <Diamond size={20} />
          <span>{t('marq.rpg')}</span> <Diamond size={20} />
          <span>{t('marq.puz')}</span> <Diamond size={20} />
          <span>{t('marq.vdl')}</span> <Diamond size={20} />
          <span>{t('marq.jve')}</span> <Diamond size={20} />
          <span>{t('marq.pvp')}</span> <Diamond size={20} />
          <span>{t('marq.rpg')}</span> <Diamond size={20} />
          <span>{t('marq.puz')}</span> <Diamond size={20} />
          <span>{t('marq.vdl')}</span> <Diamond size={20} />
          <span>{t('marq.jve')}</span> <Diamond size={20} />
        </div>
      </div>

      <HomeSpotlights />

      <section id="about" className="relative px-6 md:px-16 lg:px-24 py-20 md:py-28 bg-paper dark:bg-canvas transition-colors duration-700">
        <div className="max-w-screen-xl mx-auto grid lg:grid-cols-[1fr_1.1fr] items-center gap-10 lg:gap-16">
          <div className="min-w-0 space-y-7">
            <h2 className="text-4xl md:text-5xl lg:text-6xl font-bold leading-tight tracking-tighter text-obsidian dark:text-content">
              {studioTitle || <Trans i18nKey="about.title" />}
            </h2>
            <p className="text-lg md:text-xl leading-relaxed text-gray-700 dark:text-content-muted">
              {localizedText(site?.studio.description, i18n.resolvedLanguage ?? 'zh') || t('about.desc')}
            </p>
            <dl className="grid grid-cols-2 gap-8 pt-8 border-t border-obsidian/10 dark:border-line">
              <div><dd className="text-5xl md:text-6xl font-black text-brand tracking-tighter tabular-nums">{t('about.y1')}</dd><dt className="mt-3 text-sm text-gray-600 dark:text-content-muted">{t('about.y1_sub')}</dt></div>
              <div><dd className="text-5xl md:text-6xl font-black text-brand tracking-tighter tabular-nums">{t('about.y2')}</dd><dt className="mt-3 text-sm text-gray-600 dark:text-content-muted">{t('about.y2_sub')}</dt></div>
            </dl>
          </div>
          <InteractiveStudioImage />
        </div>
      </section>

      <section id="works" className="py-28 md:py-40 px-6 md:px-16 lg:px-24 bg-paper dark:bg-canvas transition-colors duration-700">
        <div className="max-w-screen-xl mx-auto">
          <div className="flex flex-col md:flex-row justify-between items-start md:items-end mb-20 gap-8">
            <h2 className="text-5xl md:text-7xl lg:text-8xl font-black uppercase tracking-tighter leading-tight pb-2 text-obsidian dark:text-content transition-colors duration-700">
              <Trans i18nKey="works.title" />
            </h2>
            <Link to="/works" className="hover-target flex items-center gap-3 pb-2 border-b border-obsidian dark:border-white hover:text-brand hover:border-diamond dark:hover:border-diamond transition-colors group font-mono uppercase tracking-widest text-xs text-obsidian dark:text-content">
              {t('homeFeatured.view_all')} <ArrowUpRight className="w-4 h-4 group-hover:-translate-y-1 group-hover:translate-x-1 transition-transform" />
            </Link>
          </div>

          <HomeFeaturedWorks
            onPreview={setTooltipLore}
            onPreviewEnd={() => setTooltipLore(EMPTY_TOOLTIP_LORE)}
          />
        </div>
      </section>

      <RecentUpdates />
      <MinecraftTooltip lore={tooltipLore} id="home-tooltip-follower" />
    </>
  );
};
