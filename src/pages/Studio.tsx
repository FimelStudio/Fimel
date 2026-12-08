import React, { useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { useOutletContext, Link } from 'react-router-dom';
import { useTranslation, Trans } from 'react-i18next';
import { ArrowLeft, ArrowUpRight, Sword, Map, Code, Copy, Check, MessageCircle, RefreshCw } from 'lucide-react';
import { InfiniteMarquee } from '../components/InfiniteMarquee';
import { ScrollTextReveal } from '../components/ScrollTextReveal';
import { TeamHoverRoster, type TeamWorkChip } from '../components/TeamHoverRoster';
import { DraggableCube } from '../components/DraggableCube';
import { DeferredParticleScene, DeferredWorldCore } from '../components/DeferredScene';
import { useWorksData } from '../hooks/useWorksData';
import { useProjectCatalogue } from '../hooks/useProjectCatalogue';
import { DEFAULT_SITE_CONTENT } from '../content/site-content';
import { localizedText, projectCopy } from '../content/projects';
import { BLOCK_SPECIMENS } from '../lib/block-specimens';
import { playUiTone } from '../lib/fimel-experience';

const MEMBER_CREATOR_ALIASES: Record<string, string[]> = {
  Ylong: ['ylong', 'yyy', '建造老e'],
  TreeHey: ['treehey', 'fimel'],
  crystal215: ['crystal215', '水晶215'],
  chengzi: ['chengzi', '橙子'],
};

const desktopQuery = '(min-width: 1024px)';
const subscribeDesktop = (cb: () => void) => {
  const mql = window.matchMedia(desktopQuery);
  mql.addEventListener('change', cb);
  return () => mql.removeEventListener('change', cb);
};
const isDesktopViewport = () => window.matchMedia(desktopQuery).matches;

export const Studio: React.FC = () => {
  const { isDark, basePath } = useOutletContext<{ isDark: boolean; basePath: string }>();
  const { t, i18n } = useTranslation();
  const isDesktop = useSyncExternalStore(subscribeDesktop, isDesktopViewport, () => false);
  const language = i18n.resolvedLanguage ?? 'zh';
  const { site, projects } = useProjectCatalogue();
  const contact = site?.contact ?? DEFAULT_SITE_CONTENT.contact;
  const studioText = (key: 'title' | 'description' | 'contactTitle' | 'contactIntro', fallback: string) =>
    localizedText(site?.studio[key], language) || t(fallback);
  const { siteMeta } = useWorksData();
  const [specimenIndex, setSpecimenIndex] = useState(0);
  const activeSpecimen = BLOCK_SPECIMENS[specimenIndex];
  const cycleSpecimen = () => {
    playUiTone('click');
    setSpecimenIndex((idx) => (idx + 1) % BLOCK_SPECIMENS.length);
  };
  const [copyState, setCopyState] = useState<'idle' | 'copied' | 'error'>('idle');
  const copyTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => () => {
    if (copyTimer.current) clearTimeout(copyTimer.current);
  }, []);

  const copyQQ = async () => {
    if (copyTimer.current) clearTimeout(copyTimer.current);
    try {
      await navigator.clipboard.writeText(contact.qqGroup);
      setCopyState('copied');
    } catch {
      setCopyState('error');
    }
    copyTimer.current = setTimeout(() => setCopyState('idle'), 3000);
  };

  const contactIntents = ['cooperation', 'creators', 'support'] as const;

  const capabilities = [
    { icon: Sword, title: t('core.pvp'), desc: t('core.pvp_d') },
    { icon: Map, title: t('core.rpg'), desc: t('core.rpg_d') },
    { icon: Code, title: t('core.puz'), desc: t('core.puz_d') },
  ];

  const team = useMemo(() => {
    const findWorks = (memberName: string): TeamWorkChip[] => {
      const aliases = MEMBER_CREATOR_ALIASES[memberName] ?? [memberName.toLowerCase()];
      return projects
        .filter((project) =>
          project.creators.some((creator) =>
            aliases.some((alias) => creator.name.toLowerCase().includes(alias)),
          ),
        )
        .slice(0, 2)
        .map((project) => ({
          slug: project.slug,
          title: projectCopy(project, t, language).title,
        }));
    };

    return [
      { name: 'Ylong', role: t('team.role1'), letter: 'Y', color: 'text-brand', avatar: `${basePath}assets/images/team/YYYlong.png`, profileUrl: 'https://space.bilibili.com/313686648', works: findWorks('Ylong') },
      { name: 'TreeHey', role: t('team.role2'), letter: 'T', color: 'text-amethyst', avatar: `${basePath}assets/images/team/TreeHey.png`, profileUrl: 'https://space.bilibili.com/106320936', works: findWorks('TreeHey') },
      { name: 'crystal215', role: t('team.role4'), letter: 'C', color: 'text-brand', avatar: `${basePath}assets/images/team/crystal215.png`, profileUrl: 'https://space.bilibili.com/437420546', works: findWorks('crystal215') },
      { name: 'chengzi', role: t('team.role3'), letter: 'C', color: 'text-[#ffa500]', avatar: `${basePath}assets/images/team/chengzi_bucheng.png`, profileUrl: 'https://space.bilibili.com/516536087', works: findWorks('chengzi') },
    ];
  }, [basePath, language, projects, t]);

  return (
    <>
      <section className="relative min-h-[64dvh] md:min-h-[82dvh] overflow-hidden flex items-center px-6 md:px-16 lg:px-24 pt-28 md:pt-36 pb-12 md:pb-20 border-b border-line bg-canvas transition-colors duration-700">
        <div className="absolute inset-0 opacity-35 pointer-events-none">
          <DeferredParticleScene isDark={isDark} showBadge={false} />
        </div>
        <div className="relative z-10 mx-auto max-w-screen-2xl w-full grid lg:grid-cols-[minmax(0,1.2fr)_minmax(0,0.8fr)] items-center gap-10 lg:gap-12 text-content">
          <div>
            <Link to="/" className="hover-target inline-flex items-center gap-3 text-xs uppercase tracking-[0.2em] font-mono text-content-muted hover:text-content transition-colors mb-8 md:mb-12">
              <ArrowLeft className="w-4 h-4" /> {t('workPages.back_home')}
            </Link>
            <p className="font-mono text-xs uppercase tracking-[0.3em] mb-4 md:mb-6 text-brand">{t('about.tag')}</p>
            <h1 className="text-[11vw] md:text-[7.5vw] lg:text-[5.5vw] leading-[0.98] font-black tracking-tighter max-w-4xl">
              {localizedText(site?.studio.title, language) || <Trans i18nKey="about.title" />}
            </h1>
            <p className="mt-6 md:mt-8 max-w-2xl text-base md:text-xl leading-relaxed text-content-muted font-light">
              {studioText('description', 'about.desc')}
            </p>
            <div className="mt-6 md:mt-8 flex flex-wrap items-center gap-4 text-sm">
              <Link to="/works" className="hover-target inline-flex min-h-11 items-center gap-3 border border-line bg-surface px-5 py-3 font-bold transition-colors hover:border-diamond hover:bg-diamond/10 focus-visible:outline-2 focus-visible:outline-diamond">
                {t('studioContact.view_works')} <ArrowUpRight size={17} />
              </Link>
              <Link to="/studio" state={{ scrollTo: '#contact' }} className="hover-target inline-flex min-h-11 items-center gap-3 px-2 py-3 text-content-muted hover:text-content focus-visible:outline-2 focus-visible:outline-diamond">
                {t('nav.contact')} <ArrowUpRight size={17} />
              </Link>
            </div>
            <div className="mt-8 md:mt-12 grid grid-cols-2 gap-4 max-w-xl">
              <div className="border-y border-line py-4 md:py-5"><div className="text-3xl font-black text-brand tabular-nums">{t('about.y1')}</div><div className="text-xs font-mono uppercase tracking-[0.2em] text-content-muted mt-2">{t('about.y1_sub')}</div></div>
              <div className="border-y border-line py-4 md:py-5"><div className="text-3xl font-black text-brand tabular-nums">{t('about.y2')}</div><div className="text-xs font-mono uppercase tracking-[0.2em] text-content-muted mt-2">{t('about.y2_sub')}</div></div>
            </div>
          </div>

          {/* Interactive multi-block Minecraft specimen showcase */}
          {isDesktop && (
            <div className="hidden lg:flex flex-col items-center justify-center">
              <div className="relative flex h-[21rem] w-[21rem] items-center justify-center border border-line/80 bg-surface/65 backdrop-blur-sm">
                <div className="hero-voxel-grid pointer-events-none absolute inset-0 opacity-70" aria-hidden="true" />
                <div className="pointer-events-none absolute left-3 top-3 z-20 font-mono text-[10px] tracking-widest text-content-muted tabular-nums">
                  SPECIMEN // {activeSpecimen.code}
                </div>
                <DraggableCube basePath={basePath} specimen={activeSpecimen} onCycle={cycleSpecimen} />
                <div className="absolute bottom-2.5 inset-x-3 z-20 flex items-center justify-between gap-2 font-mono text-[10px] text-content-muted">
                  <span>{t('about.render')}</span>
                  <button
                    type="button"
                    onClick={cycleSpecimen}
                    aria-label={t('experience.specimen_next')}
                    title={t('experience.specimen_next')}
                    className="hover-target inline-flex items-center gap-1.5 border border-line bg-surface/90 px-2 py-1 text-brand hover:border-brand transition-colors focus-visible:outline-2 focus-visible:outline-diamond"
                  >
                    <span>{activeSpecimen.id}</span>
                    <RefreshCw size={10} aria-hidden="true" />
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      </section>

      <div className="py-7 md:py-12 overflow-hidden bg-canvas border-b border-line transition-colors duration-700">
        <InfiniteMarquee baseVelocity={-2}>
          <span className="text-[12vw] font-black tracking-tighter text-transparent [-webkit-text-stroke:2px_var(--color-content)]">FIMEL STUDIO </span>
          <span className="text-[12vw] font-black tracking-tighter text-brand">MINECRAFT </span>
        </InfiniteMarquee>
      </div>

      <section className="relative z-20 py-12 md:py-24 px-6 md:px-16 lg:px-24 bg-canvas transition-colors duration-700">
        <div className="max-w-screen-xl mx-auto grid lg:grid-cols-[1.1fr_0.9fr] gap-8 lg:gap-20 items-stretch text-content">
          <div className="flex flex-col justify-center py-2 md:py-4">
            <h2 className="text-3xl md:text-6xl font-black tracking-tighter leading-[0.95]">{siteMeta.studio.originTitle}</h2>
            <ScrollTextReveal className="mt-6 md:mt-8 max-w-2xl text-base md:text-xl font-light leading-relaxed">
              {siteMeta.studio.originBody}
            </ScrollTextReveal>
          </div>
          <div className="relative min-h-[20rem] md:min-h-[26rem] overflow-hidden border border-line bg-surface-raised perspective-1000 group">
            <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_center,rgba(0,210,211,0.14),transparent_70%)]" />
            <div className="absolute inset-0"><DeferredWorldCore isDark={isDark} /></div>
          </div>
        </div>
      </section>

      <section className="relative z-20 py-14 md:py-24 px-6 md:px-16 lg:px-24 bg-surface-raised transition-colors duration-700 text-content">
        <div className="max-w-screen-xl mx-auto">
          <h2 className="mb-8 md:mb-12 text-3xl font-black tracking-tight md:text-4xl">{t('core.tag')}</h2>
          {/* Asymmetric editorial capability composition (breaks generic 3-equal-card template) */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-10 items-stretch">
            {(() => {
              const primary = capabilities[0];
              const PrimaryIcon = primary.icon;
              return (
                <article className="group lg:col-span-5 flex flex-col justify-between border-t-2 border-brand bg-surface p-7 md:p-10 border-x border-b border-x-line border-b-line">
                  <div>
                    <div className="flex items-center justify-between gap-4 mb-10">
                      <span className="font-pixel text-3xl md:text-4xl text-brand tabular-nums">01</span>
                      <PrimaryIcon className="w-8 h-8 text-content-muted group-hover:text-brand transition-colors duration-300" strokeWidth={1.6} />
                    </div>
                    <h3 className="text-2xl md:text-3xl font-bold tracking-tight mb-4">{primary.title}</h3>
                    <p className="text-sm md:text-base text-content-muted leading-relaxed max-w-[44ch]">{primary.desc}</p>
                  </div>
                </article>
              );
            })()}
            <div className="lg:col-span-7 flex flex-col divide-y divide-line border-y border-line">
              {capabilities.slice(1).map((item, idx) => {
                const Icon = item.icon;
                const num = `0${idx + 2}`;
                return (
                  <article key={item.title} className="group flex-1 grid grid-cols-[3.5rem_minmax(0,1fr)] sm:grid-cols-[5rem_minmax(0,1fr)_auto] items-start gap-4 sm:gap-6 py-7 md:py-9 transition-colors">
                    <span className="font-pixel text-2xl sm:text-3xl text-content-muted/70 group-hover:text-brand transition-colors tabular-nums">
                      {num}
                    </span>
                    <div className="min-w-0">
                      <h3 className="text-xl md:text-2xl font-bold tracking-tight mb-2.5 group-hover:text-brand transition-colors">{item.title}</h3>
                      <p className="text-sm md:text-base text-content-muted leading-relaxed max-w-[54ch]">{item.desc}</p>
                    </div>
                    <Icon className="hidden sm:block w-7 h-7 text-content-muted/70 group-hover:text-brand transition-colors shrink-0 mt-1" strokeWidth={1.6} />
                  </article>
                );
              })}
            </div>
          </div>
          <div className="mt-12 md:mt-20 border-t border-line pt-10 md:pt-12">
            <h2 className="mb-8 md:mb-10 text-3xl font-black tracking-tight md:text-4xl">{t('team.tag')}</h2>
            <TeamHoverRoster team={team} />
          </div>
        </div>
      </section>

      <section id="contact" className="relative scroll-mt-28 border-t border-line bg-canvas px-6 py-20 text-content md:px-16 md:py-28 lg:px-24">
        <div className="mx-auto max-w-screen-xl">
          <h2 className="text-4xl font-black leading-tight tracking-tighter sm:text-5xl md:text-7xl">{studioText('contactTitle', 'studioContact.title')}</h2>
          <p className="mt-6 max-w-2xl text-base leading-relaxed text-content-muted md:text-lg">{studioText('contactIntro', 'studioContact.intro')}</p>

          <div className="mt-12 grid gap-12 lg:grid-cols-[1fr_1fr] lg:gap-20">
            <div>
              {contactIntents.map((intent) => (
                <a key={intent} href={`mailto:${contact.email}?subject=${encodeURIComponent(`Fimel / ${t(`studioContact.${intent}`)}`)}`} className="hover-target group flex min-h-20 items-center justify-between gap-5 border-b border-line py-6 transition-colors hover:text-brand focus-visible:outline-2 focus-visible:outline-diamond">
                  <span className="text-xl font-bold tracking-tight sm:text-2xl">{t(`studioContact.${intent}`)}</span>
                  <ArrowUpRight size={23} strokeWidth={1.5} className="shrink-0 transition-transform group-hover:-translate-y-1 group-hover:translate-x-1 motion-reduce:transition-none" />
                </a>
              ))}
              <div className="mt-9 flex flex-wrap gap-6 text-sm">
                <a href={contact.x} target="_blank" rel="noopener noreferrer" className="hover-target inline-flex min-h-11 items-center gap-2 hover:text-brand focus-visible:outline-2 focus-visible:outline-diamond">{contact.x === DEFAULT_SITE_CONTENT.contact.x ? 'X / @FimelStudio' : 'X'} <ArrowUpRight size={15} /></a>
              </div>
            </div>

            <div className="border border-line bg-surface p-5 sm:p-8">
              <h3 className="text-lg font-bold">{t('studioContact.connect')}</h3>
              <div className="mt-6">
                <p className="text-xs text-content-muted">{t('studioContact.email')}</p>
                <a href={`mailto:${contact.email}`} className="hover-target mt-2 inline-flex min-h-11 max-w-full items-center gap-2 break-all text-base font-semibold hover:text-brand focus-visible:outline-2 focus-visible:outline-diamond sm:text-xl">{contact.email}</a>
              </div>
              <div className="mt-7 border-t border-line pt-6">
                <p className="text-xs text-content-muted">{t('studioContact.qq_group')}</p>
                <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
                  <span className="select-text font-mono text-xl font-bold">{contact.qqGroup}</span>
                  <button onClick={() => void copyQQ()} className="hover-target inline-flex min-h-11 items-center gap-2 px-2 text-sm hover:text-brand focus-visible:outline-2 focus-visible:outline-diamond">
                    {copyState === 'copied' ? <Check size={16} /> : <Copy size={16} />}
                    {t(copyState === 'copied' ? 'studioContact.copied' : 'studioContact.copy_qq')}
                  </button>
                </div>
                <p role="status" aria-live="polite" className="mt-1 min-h-5 text-xs text-content-muted">{copyState === 'error' ? t('studioContact.copy_failed') : copyState === 'copied' ? t('studioContact.copied') : ''}</p>
              </div>
              <a href={contact.discord} target="_blank" rel="noopener noreferrer" className="hover-target group mt-6 flex items-start gap-4 border-t border-line pt-6 transition-colors hover:text-brand focus-visible:outline-2 focus-visible:outline-diamond">
                <MessageCircle size={24} strokeWidth={1.6} className="mt-1 shrink-0" />
                <span className="min-w-0 flex-1"><span className="block text-xl font-bold">{t('studioContact.discord')}</span><span className="mt-2 block text-sm leading-relaxed text-content-muted">{t('studioContact.discord_desc')}</span></span>
                <ArrowUpRight size={18} className="mt-1 shrink-0" />
              </a>
            </div>
          </div>
        </div>
      </section>
    </>
  );
};
