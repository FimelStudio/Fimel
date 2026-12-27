import React, { forwardRef, memo, useCallback, useEffect, useImperativeHandle, useRef, useState, useSyncExternalStore } from 'react';
import { flushSync } from 'react-dom';
import { Link, NavLink, Outlet, useLocation, useNavigate, useNavigationType } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { ArrowUp, ChevronUp, Globe, Moon, Sun, Terminal } from 'lucide-react';
import { useReducedMotion } from 'motion/react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import Lenis from 'lenis';

import CustomCursor from './components/CustomCursor';
import HotbarNav from './components/HotbarNav';
import { CurtainLoading } from './components/CurtainLoading';
import { PageTransition } from './components/PageTransition';
import { SocialLinks } from './components/SocialLinks';
import { CommandPalette } from './components/CommandPalette';
import { AchievementToast } from './components/AchievementToast';
import { F3DebugOverlay } from './components/F3DebugOverlay';
import { useProjectCatalogue } from './hooks/useProjectCatalogue';
import { localizedText, projectCopy } from './content/projects';
import { updatePageMetadata } from './lib/page-metadata';
import { DEFAULT_SITE_CONTENT } from './content/site-content';
import { isSiteLanguage } from './content/site-language';
import { dismissCurrentToast, playUiTone, setCommandPaletteOpen, subscribeSceneCommands, unlockAchievement, useExperience } from './lib/fimel-experience';

gsap.registerPlugin(ScrollTrigger);

type HudHandle = { updateProgress: (progress: number) => void };
type HudProps = {
  activePage: string;
  compactCorner: boolean;
  handleNavClick: (event: React.MouseEvent<HTMLAnchorElement>, target: string) => void;
};

// Scroll updates stay in the optional Minecraft HUD instead of rerendering every page.
const ScrollProgressHud = memo(forwardRef<HudHandle, HudProps>(({ activePage, compactCorner, handleNavClick }, ref) => {
  const [progress, setProgress] = useState(0);
  const lastProgress = useRef(0);

  useImperativeHandle(ref, () => ({
    updateProgress(nextProgress) {
      const next = Math.max(0, Math.min(1, nextProgress));
      if (Math.abs(next - lastProgress.current) < 0.005 && next !== 0 && next !== 1) return;
      if (next === lastProgress.current) return;
      lastProgress.current = next;
      setProgress(next);
    },
  }), []);

  return <HotbarNav scrollProgress={progress} handleNavClick={handleNavClick} activePage={activePage} compactCorner={compactCorner} />;
}));
ScrollProgressHud.displayName = 'ScrollProgressHud';

function subscribeToScroll(listener: () => void) {
  window.addEventListener('scroll', listener, { passive: true });
  window.addEventListener('resize', listener);
  return () => {
    window.removeEventListener('scroll', listener);
    window.removeEventListener('resize', listener);
  };
}

function MobileBackToTop({ onClick }: { onClick: () => void }) {
  const { t } = useTranslation();
  const visible = useSyncExternalStore(subscribeToScroll, () => window.scrollY >= window.innerHeight);
  if (!visible) return null;
  return (
    <button type="button" onClick={onClick} aria-label={t('experience.back_to_top')}
      className="fixed right-0 bottom-[calc(1rem+env(safe-area-inset-bottom))] z-40 grid size-11 items-center justify-items-end focus-visible:outline-2 focus-visible:outline-diamond md:hidden">
      <span className="grid h-10 w-5 place-items-center rounded-l-md border-2 border-r-0 border-[#555] bg-[#1a1a1a]/90 shadow-[inset_0_0_0_2px_rgba(0,0,0,0.8)]">
        <ChevronUp size={14} className="text-[#55FF55]" aria-hidden="true" />
      </span>
    </button>
  );
}

type RouteState = { scrollTo?: string } | null;
type ViewTransitionDocument = Document & {
  startViewTransition?: (callback: () => void) => { ready: Promise<void> };
};

export const Layout: React.FC = () => {
  const { t, i18n } = useTranslation();
  const { site, projects } = useProjectCatalogue();
  const contact = site?.contact ?? DEFAULT_SITE_CONTENT.contact;
  const location = useLocation();
  const isDocs = location.pathname === '/docs' || location.pathname.startsWith('/docs/');
  const isWorks = location.pathname.startsWith('/works');
  const language = i18n.resolvedLanguage ?? i18n.language;
  useEffect(() => {
    if (isDocs) return;
    const project=projects.find(p=>location.pathname==='/works/'+p.slug);
    const copy=project && projectCopy(project,t,language);
    const title=copy?.title ?? (isWorks ? t('nav.works') : location.pathname==='/studio' ? t('nav.about') : 'Fimel Studio');
    const summary=copy?.summary || (isWorks ? t('catalogue.intro') : localizedText(site?.studio.description,language) || t('about.desc'));
    updatePageMetadata({...location,language,title,summary,image:project?.image});
  },[isDocs,isWorks,language,location,projects,site,t]);
  const navigate = useNavigate();
  const navigationType = useNavigationType();
  const reducedMotion = useReducedMotion();
  const basePath = import.meta.env.BASE_URL;
  const mainRef = useRef<HTMLElement>(null);
  const languageRef = useRef<HTMLDivElement>(null);
  const themeBtnRef = useRef<HTMLButtonElement>(null);
  const lenisRef = useRef<Lenis | null>(null);
  const hudRef = useRef<HudHandle>(null);
  const [desktop, setDesktop] = useState(() => window.matchMedia('(min-width: 48rem)').matches);
  useEffect(() => {
    const query = window.matchMedia('(min-width: 48rem)');
    const resize = () => setDesktop(query.matches);
    query.addEventListener('change', resize);
    resize();
    return () => query.removeEventListener('change', resize);
  }, []);
  const backToTop = () => {
    playUiTone('click');
    if (lenisRef.current) lenisRef.current.scrollTo(0);
    else window.scrollTo({ top: 0, behavior: reducedMotion ? 'instant' : 'smooth' });
  };
  const scrollPositions = useRef(new Map<string, number>());
  const currentScrollPosition = useRef(0);
  const previousPath = useRef<string | null>(null);

  const [loading, setLoading] = useState(() => {
    try {
      return location.pathname === '/' && !window.matchMedia('(prefers-reduced-motion: reduce)').matches
        && window.sessionStorage.getItem('fimel_intro_seen') !== '1';
    } catch {
      return false;
    }
  });
  const [loadingRunKey, setLoadingRunKey] = useState(0);
  const [isDark, setIsDark] = useState(() => {
    try {
      const saved = window.localStorage.getItem('fimel_theme');
      return saved ? saved === 'dark' : window.matchMedia('(prefers-color-scheme: dark)').matches;
    } catch {
      return false;
    }
  });
  const [logoSource, setLogoSource] = useState<'svg' | 'png' | 'none'>('svg');
  const [langMenuOpen, setLangMenuOpen] = useState(false);
  const { commandOpen, achievementsOpen } = useExperience();
  const modalOpen = commandOpen || achievementsOpen;

  // Lock background page scroll (both Lenis and native html/body) while a modal overlay is open.
  useEffect(() => {
    if (!modalOpen) return;
    const html = document.documentElement;
    const prevHtmlOverflow = html.style.overflow;
    const prevBodyOverflow = document.body.style.overflow;
    const prevHtmlOverscroll = html.style.overscrollBehavior;
    html.style.overflow = 'hidden';
    document.body.style.overflow = 'hidden';
    html.style.overscrollBehavior = 'none';
    lenisRef.current?.stop();
    return () => {
      html.style.overflow = prevHtmlOverflow;
      document.body.style.overflow = prevBodyOverflow;
      html.style.overscrollBehavior = prevHtmlOverscroll;
      lenisRef.current?.start();
    };
  }, [modalOpen]);

  useEffect(() => {
    if (!loading) return;
    const timer = setTimeout(() => {
      setLoading(false);
      try { window.sessionStorage.setItem('fimel_intro_seen', '1'); } catch { /* Storage may be disabled. */ }
    }, 1360);
    return () => clearTimeout(timer);
  }, [loading, loadingRunKey]);

  // Support `/respawn` command to replay the Minecraft Spawn Chunk loading curtain on demand.
  useEffect(() => subscribeSceneCommands((cmd) => {
    if (cmd !== 'replay-intro') return;
    setLoadingRunKey((k) => k + 1);
    setLoading(true);
    if (location.pathname !== '/') {
      navigate('/', { state: { scrollTo: '#hero' } });
    } else if (lenisRef.current) {
      lenisRef.current.scrollTo(0, { immediate: true });
    } else {
      window.scrollTo({ top: 0, behavior: 'instant' });
    }
  }), [location.pathname, navigate]);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', isDark);
    document.documentElement.style.colorScheme = isDark ? 'dark' : 'light';
    try { window.localStorage.setItem('fimel_theme', isDark ? 'dark' : 'light'); } catch { /* Storage may be disabled. */ }
  }, [isDark]);

  useEffect(() => {
    // Legacy hash links can open a different language without a page reload.
    const requested = new URLSearchParams(location.search).get('lang');
    if (isSiteLanguage(requested) && requested !== i18n.language) void i18n.changeLanguage(requested);
  }, [location.search, i18n]);

  useEffect(() => {
    document.documentElement.lang = i18n.resolvedLanguage || i18n.language || 'zh';
  }, [i18n.language, i18n.resolvedLanguage]);

  // Dismiss stale advancement banners when navigating to another page.
  useEffect(() => {
    dismissCurrentToast();
  }, [location.pathname]);

  // Day/Night radial illumination wave powered by View Transitions API with instant reduced-motion fallback.
  const switchTheme = useCallback((nextDark: boolean, origin?: { x: number; y: number }) => {
    const apply = () => {
      document.documentElement.classList.toggle('dark', nextDark);
      document.documentElement.style.colorScheme = nextDark ? 'dark' : 'light';
      try { window.localStorage.setItem('fimel_theme', nextDark ? 'dark' : 'light'); } catch { /* Storage may be disabled. */ }
      setIsDark(nextDark);
    };

    const doc = document as ViewTransitionDocument;
    const canAnimate = !reducedMotion
      && typeof doc.startViewTransition === 'function'
      && !window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    if (!canAnimate) {
      apply();
      unlockAchievement('day_night_cycle', { silent: true });
      return;
    }

    const rect = themeBtnRef.current?.getBoundingClientRect();
    const x = origin?.x ?? (rect ? rect.left + rect.width / 2 : window.innerWidth - 36);
    const y = origin?.y ?? (rect ? rect.top + rect.height / 2 : 36);
    const maxRadius = Math.hypot(
      Math.max(x, window.innerWidth - x),
      Math.max(y, window.innerHeight - y),
    );

    const transition = doc.startViewTransition!(() => {
      flushSync(apply);
    });

    void transition.ready.then(() => {
      document.documentElement.animate(
        {
          clipPath: [
            `circle(0px at ${x}px ${y}px)`,
            `circle(${maxRadius}px at ${x}px ${y}px)`,
          ],
        },
        {
          duration: 460,
          easing: 'cubic-bezier(0.22, 1, 0.36, 1)',
          pseudoElement: '::view-transition-new(root)',
        },
      );
    }).catch(() => {});

    unlockAchievement('day_night_cycle');
  }, [reducedMotion]);

  useEffect(() => {
    if (!langMenuOpen) return;
    const closeOutside = (event: PointerEvent) => {
      if (!languageRef.current?.contains(event.target as Node)) setLangMenuOpen(false);
    };
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setLangMenuOpen(false);
    };
    document.addEventListener('pointerdown', closeOutside);
    document.addEventListener('keydown', closeOnEscape);
    return () => {
      document.removeEventListener('pointerdown', closeOutside);
      document.removeEventListener('keydown', closeOnEscape);
    };
  }, [langMenuOpen]);

  const firstStepsTimer = useRef<number | null>(null);
  useEffect(() => () => {
    if (firstStepsTimer.current !== null) window.clearTimeout(firstStepsTimer.current);
  }, []);

  const updateScrollProgress = useCallback((progress: number) => {
    currentScrollPosition.current = window.scrollY;
    hudRef.current?.updateProgress(progress);
    if (progress > 0.1 && firstStepsTimer.current === null) {
      // Defer decorative toast slightly so newly scrolled-in content images decode first.
      firstStepsTimer.current = window.setTimeout(() => {
        unlockAchievement('first_steps', { silent: true });
      }, 240);
    }
  }, []);

  useEffect(() => {
    if (loading) return;
    if (isDocs) {
      const onScroll = () => { currentScrollPosition.current = window.scrollY; };
      window.addEventListener('scroll', onScroll, { passive: true });
      return () => window.removeEventListener('scroll', onScroll);
    }
    const useNativeScroll = reducedMotion || !window.matchMedia('(hover: hover) and (pointer: fine)').matches;
    if (useNativeScroll) {
      const progressTrigger = ScrollTrigger.create({
        start: 0,
        end: 'max',
        onUpdate: (self) => updateScrollProgress(self.progress),
      });
      return () => progressTrigger.kill();
    }

    const lenis = new Lenis({
      duration: 0.9,
      easing: (value) => Math.min(1, 1.001 - Math.pow(2, -10 * value)),
      smoothWheel: true,
      syncTouch: false,
      wheelMultiplier: 1,
    });
    lenisRef.current = lenis;
    const onScroll = () => {
      ScrollTrigger.update();
      updateScrollProgress(lenis.progress);
    };
    const tick = (time: number) => lenis.raf(time * 1000);
    lenis.on('scroll', onScroll);
    gsap.ticker.add(tick);

    return () => {
      gsap.ticker.remove(tick);
      lenis.off('scroll', onScroll);
      lenis.destroy();
      lenisRef.current = null;
    };
  }, [isDocs, loading, reducedMotion, updateScrollProgress]);

  useEffect(() => {
    const previousRestoration = window.history.scrollRestoration;
    window.history.scrollRestoration = 'manual';
    return () => { window.history.scrollRestoration = previousRestoration; };
  }, []);

  // Save by history entry so returning from a project restores the works list.
  useEffect(() => {
    const entryKey = location.key;
    const positions = scrollPositions.current;
    return () => {
      positions.set(entryKey, currentScrollPosition.current);
      if (positions.size > 50) {
        const oldest = positions.keys().next().value;
        if (oldest) positions.delete(oldest);
      }
    };
  }, [location.key]);

  useEffect(() => {
    const routeState = location.state as RouteState;
    const anchor = routeState?.scrollTo || location.hash;
    const samePage = previousPath.current === location.pathname;
    previousPath.current = location.pathname;
    if (samePage && !anchor && navigationType !== 'POP') return;

    const savedPosition = navigationType === 'POP' ? scrollPositions.current.get(location.key) ?? 0 : 0;
    let observer: MutationObserver | null = null;
    let resizeObserver: ResizeObserver | null = null;
    let complete = false;
    const scrollToTarget = () => {
      const target = anchor && anchor !== '#hero' ? document.getElementById(anchor.replace(/^#/, '')) : null;
      if (anchor && anchor !== '#hero' && !target) return;
      const position = target ? target.getBoundingClientRect().top + window.scrollY - 112 : savedPosition;
      if (lenisRef.current) {
        lenisRef.current.scrollTo(Math.max(0, position), { immediate: true });
      } else {
        window.scrollTo({ top: Math.max(0, position), behavior: 'instant' });
      }
      if (target || document.documentElement.scrollHeight - window.innerHeight >= savedPosition) {
        complete = true;
        observer?.disconnect();
        resizeObserver?.disconnect();
      }
    };
    const frame = requestAnimationFrame(scrollToTarget);
    if (mainRef.current) {
      observer = new MutationObserver(() => { if (!complete) scrollToTarget(); });
      observer.observe(mainRef.current, { childList: true, subtree: true });
      resizeObserver = new ResizeObserver(() => { if (!complete) scrollToTarget(); });
      resizeObserver.observe(mainRef.current);
    }
    const timeout = setTimeout(() => {
      observer?.disconnect();
      resizeObserver?.disconnect();
      ScrollTrigger.refresh();
    }, 1200);
    return () => {
      cancelAnimationFrame(frame);
      clearTimeout(timeout);
      observer?.disconnect();
      resizeObserver?.disconnect();
    };
  }, [location.hash, location.key, location.pathname, location.state, navigationType]);

  const handleNavClick = useCallback((event: React.MouseEvent<HTMLAnchorElement>, target: string) => {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0) return;
    event.preventDefault();
    if (target === '#contact') {
      navigate('/studio', { state: { scrollTo: '#contact' } });
    } else if (target === '#about') {
      navigate('/studio');
    } else if (target.startsWith('#/')) {
      navigate(target.slice(1));
    } else if (target.startsWith('#')) {
      if (location.pathname !== '/') {
        navigate('/', { state: { scrollTo: target } });
      } else {
        const element = document.getElementById(target.slice(1));
        if (lenisRef.current) lenisRef.current.scrollTo(target === '#hero' ? 0 : element || 0, { offset: -104 });
        else if (element) element.scrollIntoView({ behavior: reducedMotion ? 'instant' : 'smooth' });
      }
    } else {
      navigate(target);
    }
  }, [location.pathname, navigate, reducedMotion]);

  const changeLanguage = (language: string) => {
    void i18n.changeLanguage(language);
    try { window.localStorage.setItem('fimel_user_lang', language); } catch { /* Storage may be disabled. */ }
    const params = new URLSearchParams(location.search);
    if (params.has('lang')) {
      params.set('lang', language);
      navigate({ pathname: location.pathname, search: params.toString(), hash: location.hash }, { replace: true, state: location.state });
    }
    setLangMenuOpen(false);
  };

  const navigation = [
    { to: '/', label: t('nav.home'), end: true },
    { to: '/works', label: t('nav.works'), end: false },
    { to: '/docs', label: t('nav.docs'), end: false },
    { to: '/studio', label: t('nav.about'), end: false },
  ];
  const activePage = isWorks ? 'works' : location.pathname === '/studio' ? 'studio' : isDocs ? 'docs' : 'home';

  return (
    <div className="w-full font-sans transition-colors duration-500 selection:bg-diamond selection:text-obsidian">
      <a
        href="#main-content"
        onClick={(event) => {
          event.preventDefault();
          mainRef.current?.focus();
        }}
        className="fixed top-2 left-4 z-[100] -translate-y-20 bg-surface border border-diamond px-4 py-3 text-content focus:translate-y-0"
      >
        {t('nav.skip_content')}
      </a>
      <div className="noise-overlay" />
      {!isDocs && <CustomCursor isDark={isDark} subtle={isWorks} />}
      <CurtainLoading isLoading={loading} runKey={loadingRunKey} />

      <header className="fixed inset-x-0 top-0 z-50 border-b border-line bg-canvas/95 backdrop-blur-sm text-content transition-colors duration-300">
        <div className="mx-auto grid max-w-[1600px] grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1 px-4 py-2 md:px-8 lg:min-h-[72px] lg:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] lg:px-12 lg:py-0">
          <Link to="/" aria-label={`Fimel Studio / ${t('nav.home')}`} className="brand-link hover-target col-start-1 row-start-1 inline-flex items-center outline-offset-4 focus-visible:outline-2 focus-visible:outline-diamond">
            {logoSource === 'none' ? <span aria-hidden="true" className="brand-mark brand-mark-fallback">F</span> : (
              <img
                src={`${basePath}assets/brand/fimel-logo.${logoSource}`}
                alt=""
                width="56"
                height="56"
                className="brand-mark dark:invert"
                decoding="async"
                onError={() => setLogoSource(current => current === 'svg' ? 'png' : 'none')}
              />
            )}
            <span className="brand-wordmark" data-wordmark="Fimel Studio">Fimel Studio</span>
          </Link>

          <nav aria-label={t('nav.primary')} className="col-start-1 row-start-2 flex items-center justify-start gap-1 lg:col-start-2 lg:row-start-1 lg:justify-center lg:gap-2">
            {navigation.map(({ to, label, end }) => (
              <NavLink
                key={to}
                to={to}
                end={end}
                className={({ isActive }) => `hover-target relative inline-flex min-h-11 items-center justify-center whitespace-nowrap px-1 text-[11px] font-bold outline-offset-2 transition-colors focus-visible:outline-2 focus-visible:outline-diamond min-[400px]:px-3 min-[400px]:text-[13px] sm:px-5 sm:text-sm md:px-3 lg:px-6 ${isActive ? 'text-content after:absolute after:bottom-1 after:left-1 after:right-1 after:h-0.5 after:bg-diamond min-[400px]:after:left-3 min-[400px]:after:right-3' : 'text-content-muted hover:text-content'}`}
              >
                {label}
              </NavLink>
            ))}
          </nav>

          <div className="contents lg:col-start-3 lg:row-start-1 lg:flex lg:items-center lg:justify-self-end">
            <SocialLinks />
            <div className="header-controls col-start-2 row-start-2 flex items-center gap-1 justify-self-end">
              {/* Wide-desktop command bar shortcut (hidden <=1280px so compact nav tests never crowd) */}
              <button
                type="button"
                onClick={() => setCommandPaletteOpen(true)}
                aria-label={`${t('experience.hud_command')} (/)`}
                title={`${t('experience.hud_command')} (/)`}
                className="hover-target hidden xl:inline-flex min-h-11 items-center gap-1.5 px-2.5 font-mono text-[11px] text-content-muted outline-offset-2 transition-colors hover:bg-surface-raised hover:text-content focus-visible:outline-2 focus-visible:outline-diamond"
              >
                <Terminal size={15} strokeWidth={1.8} aria-hidden="true" />
                <kbd className="border border-line px-1.5 py-0.5 text-[10px] leading-none">/</kbd>
              </button>
              <div ref={languageRef} className="relative">
                <button
                  onClick={() => setLangMenuOpen((open) => !open)}
                  aria-label={`${t('nav.language')} (${(i18n.resolvedLanguage || i18n.language || 'zh').split('-')[0].toUpperCase()})`}
                  aria-expanded={langMenuOpen}
                  aria-controls="language-options"
                  className="hover-target flex min-h-11 min-w-11 items-center justify-center gap-1.5 px-2 outline-offset-2 transition-colors hover:bg-surface-raised focus-visible:outline-2 focus-visible:outline-diamond"
                >
                  <Globe size={17} strokeWidth={1.8} />
                  <span className="font-mono text-[11px] uppercase">{(i18n.resolvedLanguage || i18n.language || 'zh').split('-')[0]}</span>
                </button>
                {langMenuOpen && (
                  <div id="language-options" className="absolute right-0 top-full mt-2 w-32 border border-line bg-surface p-1 text-sm shadow-lg">
                    {[{ code: 'zh', label: '中文' }, { code: 'en', label: 'English' }, { code: 'ja', label: '日本語' }].map(({ code, label }) => (
                      <button
                        key={code}
                        onClick={() => changeLanguage(code)}
                        lang={code}
                        aria-pressed={i18n.resolvedLanguage?.startsWith(code)}
                        className="hover-target block min-h-11 w-full px-3 text-left outline-offset-0 transition-colors aria-pressed:bg-surface-raised hover:bg-surface-raised focus-visible:outline-2 focus-visible:outline-diamond"
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                )}
              </div>
              <button
                ref={themeBtnRef}
                onClick={(event) => switchTheme(!isDark, event.clientX || event.clientY ? { x: event.clientX, y: event.clientY } : undefined)}
                aria-label={t(isDark ? 'nav.theme_light' : 'nav.theme_dark')}
                title={t(isDark ? 'nav.theme_light' : 'nav.theme_dark')}
                aria-pressed={isDark}
                className="hover-target flex min-h-11 min-w-11 items-center justify-center outline-offset-2 transition-colors hover:bg-surface-raised focus-visible:outline-2 focus-visible:outline-diamond"
              >
                {isDark ? <Sun size={18} strokeWidth={1.8} /> : <Moon size={18} strokeWidth={1.8} />}
              </button>
            </div>
          </div>
        </div>
      </header>

      {!desktop && <MobileBackToTop onClick={backToTop} />}
      {desktop && !isDocs && <ScrollProgressHud ref={hudRef} activePage={activePage} compactCorner={isWorks} handleNavClick={handleNavClick} />}

      <main ref={mainRef} id="main-content" tabIndex={-1} className="relative z-10 min-h-[70dvh] bg-canvas text-content outline-none md:max-lg:pt-10">
        <PageTransition pageKey={isDocs ? '/docs' : location.pathname}>
          <Outlet context={{ isDark, basePath }} />
        </PageTransition>
      </main>

      <footer className="relative border-t border-line bg-canvas px-6 py-9 text-content md:px-12">
        <div className="mx-auto flex max-w-[1400px] flex-col gap-5 md:flex-row md:items-center md:justify-between">
          <p className="text-xs leading-relaxed text-content-muted">{t('footer.copy')}</p>
          <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-xs">
            {navigation.map(({ to, label }) => (
              <Link key={to} to={to} className="hover-target inline-flex min-h-10 items-center hover:text-diamond focus-visible:outline-2 focus-visible:outline-diamond">
                {label}
              </Link>
            ))}
            <Link to="/studio" state={{ scrollTo: '#contact' }} className="hover-target inline-flex min-h-10 items-center hover:text-diamond focus-visible:outline-2 focus-visible:outline-diamond">
              {t('nav.contact')}
            </Link>
            <a href={contact.discord} target="_blank" rel="noopener noreferrer" className="hover-target inline-flex min-h-10 items-center hover:text-diamond focus-visible:outline-2 focus-visible:outline-diamond">
              Discord
            </a>
            <button
              type="button"
              onClick={backToTop}
              aria-label={t('experience.back_to_spawn')}
              title={t('experience.back_to_spawn')}
              className="hover-target inline-flex min-h-10 items-center gap-1.5 border border-line bg-surface/70 px-2.5 font-mono text-[11px] text-content-muted hover:border-brand hover:text-brand transition-colors focus-visible:outline-2 focus-visible:outline-diamond"
            >
              <ArrowUp size={13} aria-hidden="true" />
              <span className="tabular-nums">0, 64, 0</span>
            </button>
          </div>
        </div>
      </footer>

      <CommandPalette allowHud={desktop && !isDocs} isDark={isDark} onSetTheme={(dark) => switchTheme(dark)} />
      <AchievementToast />
      <F3DebugOverlay isDark={isDark} />
    </div>
  );
};
