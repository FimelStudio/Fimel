import { useDeferredValue, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { motion, useReducedMotion } from 'motion/react';
import {
  ArrowUpRight,
  CalendarDays,
  ChevronDown,
  Download,
  LayoutGrid,
  LayoutList,
  Play,
  Search,
  Shuffle,
  X,
} from 'lucide-react';
import { useProjectCatalogue } from '../../hooks/useProjectCatalogue';
import { PROJECT_TYPES, assetUrl, formatProjectDate, projectCopy, projectStatus, projectTagSearchText } from '../../content/projects';
import type { ProjectType } from '../../content/projects';
import { WorkDownloadMetric } from '../../components/WorkDownloadMetric';
import { MinecraftTooltip } from '../../components/MinecraftTooltip';
import { buildProjectLore, EMPTY_TOOLTIP_LORE, type TooltipLore } from '../../lib/tooltip-lore';
import { playUiTone } from '../../lib/fimel-experience';

// Only static originals included in this build have matching size variants.
declare const __FIMEL_COVERS__: string[];
const covers = new Set(typeof __FIMEL_COVERS__ === 'undefined' ? [] : __FIMEL_COVERS__);
function thumbnails(path: string) {
  if (!import.meta.env.PROD || !covers.has(path)) return;
  return [160,240,320].map(width => assetUrl(path)+'.'+width+'.webp '+width+'w').join(', ');
}

export function Catalogue() {
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const reducedMotion = Boolean(useReducedMotion());
  const { projects, status, retry, fallback } = useProjectCatalogue();
  const [params, setParams] = useSearchParams();
  const [tooltipLore, setTooltipLore] = useState<TooltipLore>(EMPTY_TOOLTIP_LORE);
  const [viewMode, setViewMode] = useState<'list' | 'grid'>('list');
  const language = i18n.resolvedLanguage ?? i18n.language;
  const typeParam = params.get('type');
  const activeType = PROJECT_TYPES.includes(typeParam as ProjectType) ? typeParam : 'all';
  const search = params.get('q') ?? '';
  // The IME owns preedit text. URL navigation is asynchronous and must never
  // drive the input value while the user is composing Chinese/Japanese/etc.
  const composing = useRef(false);
  const [searchDraft, setSearchDraft] = useState({ source: search, value: search, isComposing: false });
  const query = useDeferredValue(search.trim().toLocaleLowerCase());
  if (searchDraft.source !== search) {
    // Restore shared URLs/history without overwriting an active composition.
    setSearchDraft({ ...searchDraft, source: search, value: searchDraft.isComposing ? searchDraft.value : search });
  }
  const sort = params.get('sort') ?? 'featured';
  const numberFormatter = new Intl.NumberFormat(language);
  const updateParams = (key: string, value: string, replace = false) => {
    const next = new URLSearchParams(params);
    if (key !== 'q' && !composing.current && searchDraft.value !== search) {
      if (searchDraft.value) next.set('q',searchDraft.value);
      else next.delete('q');
    }
    if (!value || (key === 'type' && value === 'all') || (key === 'sort' && value === 'featured')) next.delete(key);
    else next.set(key, value);
    setParams(next, { replace });
  };

  const localizedProjects = useMemo(
    () => projects.map((project) => ({ project, ...projectCopy(project, t, language) })),
    [language, projects, t],
  );

  // Popular gameplay tags within the current category for 1-click quick filtering.
  const popularTags = useMemo(() => {
    const counts = new Map<string, number>();
    for (const item of localizedProjects) {
      if (activeType !== 'all' && item.project.type !== activeType) continue;
      for (const tag of item.tags) {
        counts.set(tag, (counts.get(tag) ?? 0) + 1);
      }
    }
    return Array.from(counts.entries())
      .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], language))
      .slice(0, 8)
      .map(([tag]) => tag);
  }, [activeType, language, localizedProjects]);

  const entries = localizedProjects
    .filter(({ project, title, summary, tags }) => {
      if (activeType !== 'all' && project.type !== activeType) return false;
      return !query || `${title} ${summary} ${tags.join(' ')} ${projectTagSearchText(project)} ${project.platform.join(' ')} ${project.slug} ${project.creators.map((creator) => creator.name).join(' ')}`.toLocaleLowerCase().includes(query);
    });
  if (sort === 'updated') entries.sort((a, b) => (b.project.updated ?? '').localeCompare(a.project.updated ?? ''));
  if (sort === 'name') entries.sort((a, b) => a.title.localeCompare(b.title, language));
  const catalogueSearch = params.toString() ? `?${params.toString()}` : '';

  const applyQuickTag = (tag: string) => {
    playUiTone('click');
    const isSame = search.trim().toLocaleLowerCase() === tag.toLocaleLowerCase();
    const nextVal = isSame ? '' : tag;
    composing.current = false;
    setSearchDraft({ source: search, value: nextVal, isComposing: false });
    updateParams('q', nextVal, true);
  };

  const teleportRandom = () => {
    const pool = entries.length > 0 ? entries : localizedProjects;
    if (pool.length === 0) return;
    playUiTone('command');
    const pick = pool[Math.floor(Math.random() * pool.length)];
    navigate(`/works/${pick.project.slug}`, { state: { catalogueSearch } });
  };

  return (
    <div className="min-h-[75dvh] px-5 sm:px-8 lg:px-12 pt-36 md:pt-28 pb-24 text-obsidian dark:text-content">
      <div className="mx-auto max-w-[1320px]">
        <header className="mb-8 md:mb-10">
          <h1 className="text-4xl sm:text-5xl md:text-6xl font-black tracking-tighter">{t('catalogue.title')}</h1>
          <p className="mt-3 max-w-2xl text-base text-gray-600 dark:text-content-muted">{t('catalogue.intro')}</p>
        </header>

        <div className="mb-7">
          <label htmlFor="work-search" className="block mb-2 font-mono text-xs text-gray-600 dark:text-content-muted">{t('catalogue.search')}</label>
          <div className="flex flex-col sm:flex-row gap-2.5">
            <div className="relative flex-1 min-w-0">
              <Search aria-hidden className="absolute left-4 top-1/2 -translate-y-1/2 h-5 w-5 text-content-muted" />
              <input
                id="work-search"
                type="search"
                value={searchDraft.value}
                onCompositionStart={() => {
                  composing.current = true;
                  setSearchDraft(current => ({ ...current, isComposing: true }));
                }}
                onCompositionEnd={(event) => {
                  const value = event.currentTarget.value;
                  composing.current = false;
                  setSearchDraft({ source: search, value, isComposing: false });
                  updateParams('q', value, true);
                }}
                onChange={(event) => {
                  const value = event.currentTarget.value;
                  setSearchDraft(current => ({ ...current, value }));
                  if (!composing.current && !(event.nativeEvent as InputEvent).isComposing) updateParams('q', value, true);
                }}
                placeholder={t('catalogue.search_placeholder')}
                className="work-search w-full min-h-14 bg-white dark:bg-surface border border-obsidian/15 dark:border-line pl-12 pr-14 rounded-sm text-base placeholder:text-content-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-link"
              />
              {searchDraft.value && (
                <button
                  type="button"
                  onClick={() => {
                    composing.current = false;
                    setSearchDraft({ source: search, value: '', isComposing: false });
                    updateParams('q', '', true);
                  }}
                  aria-label={t('catalogue.clear')}
                  className="absolute right-1 top-1 h-12 w-12 flex items-center justify-center hover:text-diamond focus-visible:outline-2 focus-visible:outline-link"
                >
                  <X aria-hidden size={18} />
                </button>
              )}
            </div>
            <button
              type="button"
              onClick={teleportRandom}
              disabled={projects.length === 0}
              className="hover-target shrink-0 inline-flex min-h-14 items-center justify-center gap-2.5 whitespace-nowrap rounded-sm border border-obsidian/15 dark:border-line bg-white dark:bg-surface px-5 font-mono text-xs text-obsidian dark:text-content hover:border-brand hover:text-brand active:scale-[0.98] transition-all disabled:opacity-40 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-link"
            >
              <Shuffle size={15} aria-hidden="true" />
              <span>{t('experience.random_work')}</span>
            </button>
          </div>
        </div>

        <nav aria-label={t('catalogue.title')} className="flex flex-wrap gap-1 pb-1 border-b border-obsidian/15 dark:border-line mb-4">
          {(['all', ...PROJECT_TYPES] as const).map((type) => {
            const next = new URLSearchParams(params);
            if (type === 'all') next.delete('type'); else next.set('type', type);
            const active = activeType === type;
            return (
              <Link
                key={type}
                to={{ pathname: '/works', search: next.toString() }}
                aria-current={active ? 'page' : undefined}
                onClick={() => playUiTone('click')}
                className={`hover-target relative shrink-0 whitespace-nowrap min-h-12 px-3 sm:px-5 inline-flex items-center gap-2 font-mono text-xs sm:text-sm transition-colors ${active ? 'text-obsidian dark:text-diamond bg-obsidian/5 dark:bg-surface-raised' : 'text-gray-600 dark:text-content-muted hover:text-obsidian dark:hover:text-content'} focus-visible:outline-2 focus-visible:outline-link focus-visible:-outline-offset-2`}
              >
                {type === 'all' ? t('catalogue.all') : t(`catalogue.types.${type}`)}
                {status === 'ready' && <span aria-hidden className="text-[10px] tabular-nums">{type === 'all' ? projects.length : projects.filter((project) => project.type === type).length}</span>}
                {active && (
                  reducedMotion ? (
                    <span aria-hidden className="absolute inset-x-0 bottom-0 h-0.5 bg-obsidian dark:bg-diamond" />
                  ) : (
                    <motion.span
                      layoutId="catalogue-type-indicator"
                      aria-hidden
                      className="absolute inset-x-0 bottom-0 h-0.5 bg-obsidian dark:bg-diamond"
                      transition={{ type: 'spring', stiffness: 420, damping: 34 }}
                    />
                  )
                )}
              </Link>
            );
          })}
        </nav>

        {/* Quick 1-click gameplay tag filters */}
        {popularTags.length > 0 && (
          <div className="mb-5 flex flex-wrap items-center gap-1.5" role="group" aria-label={t('experience.quick_tags')}>
            {popularTags.map((tag) => {
              const isSelected = search.trim().toLocaleLowerCase() === tag.toLocaleLowerCase();
              return (
                <button
                  key={tag}
                  type="button"
                  onClick={() => applyQuickTag(tag)}
                  aria-pressed={isSelected}
                  className={`hover-target min-h-8 px-2.5 py-1 rounded-sm font-mono text-[11px] border transition-colors focus-visible:outline-2 focus-visible:outline-link ${
                    isSelected
                      ? 'border-brand bg-brand/12 text-brand font-semibold'
                      : 'border-obsidian/12 dark:border-line bg-white/60 dark:bg-surface/70 text-gray-600 dark:text-content-muted hover:border-brand/60 hover:text-obsidian dark:hover:text-content'
                  }`}
                >
                  {tag}
                </button>
              );
            })}
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
          <p role="status" className="font-mono text-xs text-gray-600 dark:text-content-muted tabular-nums">{status === 'ready' && t('catalogue.results', { count: entries.length })}</p>
          <div className="flex flex-wrap items-center gap-3">
            <div className="flex items-center gap-2">
              <label htmlFor="work-sort" className="text-xs text-gray-600 dark:text-content-muted">{t('catalogue.sort')}</label>
              <div className="relative inline-flex items-center">
                <select
                  id="work-sort"
                  value={sort}
                  onChange={(event) => updateParams('sort', event.target.value)}
                  className="appearance-none min-h-11 py-2.5 pl-3.5 pr-9 bg-white dark:bg-surface border border-obsidian/15 dark:border-line rounded-sm text-xs leading-normal text-obsidian dark:text-content cursor-pointer focus-visible:outline-2 focus-visible:outline-link"
                >
                  <option value="featured">{t('catalogue.featured')}</option>
                  <option value="updated">{t('catalogue.newest')}</option>
                  <option value="name">{t('catalogue.alphabetical')}</option>
                </select>
                <ChevronDown aria-hidden size={14} className="pointer-events-none absolute right-2.5 text-content-muted" />
              </div>
            </div>

            {/* List / Gallery view switcher */}
            <div className="inline-flex border border-obsidian/15 dark:border-line rounded-sm bg-white dark:bg-surface p-0.5">
              <button
                type="button"
                onClick={() => {
                  setViewMode('list');
                  playUiTone('click');
                }}
                aria-label={t('experience.view_list')}
                aria-pressed={viewMode === 'list'}
                title={t('experience.view_list')}
                className={`hover-target flex h-9 w-9 items-center justify-center rounded-sm transition-colors focus-visible:outline-2 focus-visible:outline-link ${
                  viewMode === 'list'
                    ? 'bg-obsidian text-white dark:bg-diamond dark:text-obsidian'
                    : 'text-content-muted hover:text-obsidian dark:hover:text-content'
                }`}
              >
                <LayoutList size={15} aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={() => {
                  setViewMode('grid');
                  playUiTone('click');
                }}
                aria-label={t('experience.view_grid')}
                aria-pressed={viewMode === 'grid'}
                title={t('experience.view_grid')}
                className={`hover-target flex h-9 w-9 items-center justify-center rounded-sm transition-colors focus-visible:outline-2 focus-visible:outline-link ${
                  viewMode === 'grid'
                    ? 'bg-obsidian text-white dark:bg-diamond dark:text-obsidian'
                    : 'text-content-muted hover:text-obsidian dark:hover:text-content'
                }`}
              >
                <LayoutGrid size={15} aria-hidden="true" />
              </button>
            </div>
          </div>
        </div>

        {fallback && <p role="status" className="mb-5 text-sm text-content-muted">{t('catalogue.fallback')} <time>{__FIMEL_BUILD_DATE__}</time> <button type="button" className="underline" onClick={() => void retry()}>{t('catalogue.retry')}</button></p>}
        {(status === 'idle' || status === 'loading') && (
          <div role="status" aria-label={t('catalogue.loading')} className="space-y-3">
            {[0, 1, 2].map((index) => <div key={index} className="h-40 border border-obsidian/10 dark:border-line rounded-sm bg-obsidian/5 dark:bg-surface-raised animate-pulse motion-reduce:animate-none" />)}
          </div>
        )}
        {status === 'error' && (
          <div role="alert" className="py-16 border border-obsidian/15 dark:border-line text-center">
            <p>{t('catalogue.error')}</p>
            <button type="button" onClick={() => void retry()} className="mt-5 min-h-11 px-5 border border-current hover:text-diamond">{t('catalogue.retry')}</button>
          </div>
        )}
        {status === 'ready' && !entries.length && (
          <div className="py-16 text-center border border-obsidian/15 dark:border-line">
            <h2 className="text-xl font-bold">{t('catalogue.empty')}</h2>
            <p className="mt-3 text-gray-600 dark:text-content-muted">{t('catalogue.empty_desc')}</p>
            <button type="button" onClick={() => setParams({})} className="mt-5 min-h-11 px-5 border border-current hover:text-diamond">{t('catalogue.clear')}</button>
          </div>
        )}

        <div className={viewMode === 'grid' ? 'grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5' : 'space-y-3'}>
          {status === 'ready' && entries.map(({ project, title, summary, tags }) => (
            viewMode === 'grid' ? (
              <Link
                key={project.slug}
                to={`/works/${project.slug}`}
                state={{ catalogueSearch }}
                onMouseEnter={() => setTooltipLore(buildProjectLore(project, t, language))}
                onMouseLeave={() => setTooltipLore(EMPTY_TOOLTIP_LORE)}
                className="work-row hover-target group flex flex-col overflow-hidden bg-white/75 dark:bg-surface border border-obsidian/10 dark:border-line rounded-sm hover:border-obsidian/35 dark:hover:border-diamond/55 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-link transition-colors"
              >
                <div className="relative aspect-[16/10] w-full overflow-hidden bg-obsidian/5 dark:bg-surface-raised border-b border-obsidian/10 dark:border-line">
                  <img
                    src={assetUrl(project.featuredImage || project.image)}
                    alt=""
                    width={480}
                    height={300}
                    loading="lazy"
                    decoding="async"
                    className={`w-full h-full transition-transform duration-500 motion-reduce:transition-none group-hover:scale-[1.04] ${!project.featuredImage && project.imageFit === 'contain' ? 'object-contain p-5' : 'object-cover'}`}
                  />
                  {/* Minecraft singleplayer world-select hover play badge */}
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-0 flex items-center justify-center bg-black/35 opacity-0 group-hover:opacity-100 transition-opacity duration-200"
                  >
                    <span className="flex h-11 w-11 items-center justify-center border border-white/60 bg-black/75 text-white shadow-lg">
                      <Play size={18} className="translate-x-0.5 fill-current" />
                    </span>
                  </div>
                </div>
                <div className="flex flex-1 flex-col p-5">
                  <div className="flex items-start justify-between gap-3">
                    <h2 className="text-lg font-bold tracking-tight leading-snug group-hover:text-brand transition-colors break-words">{title}</h2>
                    <ArrowUpRight aria-hidden size={16} className="shrink-0 mt-1 text-content-muted group-hover:text-brand transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5" />
                  </div>
                  <p className="mt-1 text-xs text-gray-600 dark:text-content-muted">{project.creators.map((creator) => creator.name).join(' / ')}</p>
                  <p className="mt-3 text-sm leading-relaxed text-gray-600 dark:text-content-muted line-clamp-2 flex-1">{summary}</p>
                  <ul aria-label={t('catalogue.types.' + project.type)} className="mt-4 flex flex-wrap gap-1.5 text-[11px] font-mono text-gray-600 dark:text-content-muted">
                    <li className="px-2 py-0.5 bg-obsidian/5 dark:bg-surface-raised rounded-sm">{t(`catalogue.types.${project.type}`)}</li>
                    {tags.map((tag) => <li key={tag} className="px-2 py-0.5 border border-obsidian/10 dark:border-line rounded-sm">{tag}</li>)}
                  </ul>
                  <div className="mt-4 pt-3 border-t border-obsidian/10 dark:border-line flex items-center justify-between gap-2 text-[11px] font-mono text-gray-600 dark:text-content-muted tabular-nums">
                    <time dateTime={project.updated}>{formatProjectDate(project.updated, language, t('catalogue.no_date'))}</time>
                    <span className={project.status === 'released' ? 'text-brand' : ''}>{t(`catalogue.${projectStatus(project)}`)}</span>
                  </div>
                </div>
              </Link>
            ) : (
              <Link
                key={project.slug}
                to={`/works/${project.slug}`}
                state={{ catalogueSearch }}
                onMouseEnter={() => setTooltipLore(buildProjectLore(project, t, language))}
                onMouseLeave={() => setTooltipLore(EMPTY_TOOLTIP_LORE)}
                className="work-row hover-target group grid grid-cols-[5rem_minmax(0,1fr)] sm:grid-cols-[7.5rem_minmax(0,1fr)] lg:grid-cols-[8.5rem_minmax(0,1fr)_12rem] gap-x-4 sm:gap-x-6 gap-y-3 p-4 sm:p-5 bg-white/65 dark:bg-surface border border-obsidian/10 dark:border-line rounded-sm hover:border-obsidian/35 dark:hover:border-diamond/55 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-link transition-colors"
              >
                <div className="relative aspect-square self-start overflow-hidden rounded-sm bg-obsidian/5 dark:bg-surface-raised">
                  <img
                    src={assetUrl(project.image)}
                    srcSet={thumbnails(project.image)}
                    sizes="(min-width: 1024px) 136px, (min-width: 640px) 120px, 80px"
                    alt=""
                    width={144}
                    height={144}
                    loading="lazy"
                    decoding="async"
                    className={`w-full h-full transition-transform duration-300 motion-reduce:transition-none group-hover:scale-[1.04] ${project.imageFit === 'contain' ? 'object-contain p-2' : 'object-cover'}`}
                  />
                  {/* Minecraft Singleplayer world-save play overlay */}
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-0 flex items-center justify-center bg-black/45 opacity-0 group-hover:opacity-100 transition-opacity duration-200"
                  >
                    <Play size={22} className="translate-x-0.5 text-white fill-current drop-shadow-[0_2px_0_rgba(0,0,0,0.8)]" />
                  </div>
                </div>
                <div className="min-w-0 contents sm:flex sm:flex-col">
                  <div className="col-start-2 min-w-0">
                    <div className="flex gap-3 justify-between items-start">
                      <h2 className="text-lg sm:text-xl font-bold tracking-tight leading-tight group-hover:text-brand transition-colors break-words">{title}</h2>
                      <ArrowUpRight aria-hidden size={18} className="shrink-0 text-gray-500 lg:hidden" />
                    </div>
                    <p className="mt-1 text-xs text-gray-600 dark:text-content-muted">{project.creators.map((creator) => creator.name).join(' / ')}</p>
                  </div>
                  <p className="col-span-2 sm:col-span-1 sm:mt-3 text-sm leading-relaxed text-gray-600 dark:text-content-muted line-clamp-2 sm:line-clamp-3">{summary}</p>
                  <ul aria-label={t('catalogue.types.' + project.type)} className="col-span-2 sm:col-span-1 sm:mt-3 flex flex-wrap gap-1.5 text-[11px] font-mono text-gray-600 dark:text-content-muted">
                    <li className="px-2 py-1 bg-obsidian/5 dark:bg-surface-raised rounded-sm">{t(`catalogue.types.${project.type}`)}</li>
                    {tags.map((tag) => <li key={tag} className="px-2 py-1 border border-obsidian/10 dark:border-line rounded-sm">{tag}</li>)}
                  </ul>
                </div>
                <div className="col-span-2 sm:col-span-1 sm:col-start-2 lg:col-start-auto flex flex-wrap lg:flex-col gap-x-5 gap-y-2 lg:border-l border-obsidian/10 dark:border-line lg:pl-5 text-xs font-mono text-gray-600 dark:text-content-muted tabular-nums">
                  {project.type !== 'bedrock' && <WorkDownloadMetric slug={project.slug} />}
                  <div className="flex items-center gap-2"><CalendarDays size={13} aria-hidden /><span><span className="lg:block text-[10px]">{t('catalogue.updated')} </span><time dateTime={project.updated}>{formatProjectDate(project.updated, language, t('catalogue.no_date'))}</time></span></div>
                  {project.downloads !== undefined && <div className="flex items-center gap-2" title={t('project.historical_metrics')}><Download size={13} aria-hidden /><span>{numberFormatter.format(project.downloads)} {t('project.downloads')}</span></div>}
                  {project.version && <span>{t('catalogue.version')} {project.version}</span>}
                  <span className={project.status === 'released' ? 'text-brand' : ''}>{t(`catalogue.${projectStatus(project)}`)}</span>
                </div>
              </Link>
            )
          ))}
        </div>
      </div>
      <MinecraftTooltip lore={tooltipLore} id="catalogue-tooltip-follower" />
    </div>
  );
}
