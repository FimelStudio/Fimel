import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { ArrowUpRight } from 'lucide-react';
import { localizedText, formatProjectDate } from '../content/projects';
import type { SiteContent } from '../content/site-content';
import { useProjectCatalogue } from '../hooks/useProjectCatalogue';

export function RecentUpdatesList({
  updates,
  language,
  preview = false,
}: {
  updates: SiteContent['updates'];
  language: string;
  preview?: boolean;
}) {
  const title = language.startsWith('zh') ? '近期更新' : language.startsWith('ja') ? '最近の更新' : 'Latest updates';
  if (!updates.length) return null;
  const sorted = [...updates].sort((a, b) => b.date.localeCompare(a.date));

  return (
    <section id="recent-updates" className="border-t border-line bg-canvas px-6 py-16 text-content md:px-16 md:py-24 lg:px-24">
      <div className="mx-auto max-w-screen-xl">
        <h2 className="mb-10 text-3xl font-bold tracking-tight md:text-5xl">{title}</h2>
        <div className="relative border-l border-line pl-6 sm:pl-9 space-y-8">
          {sorted.map((update, index) => {
            const isLatest = index === 0;
            const headingContent = update.workSlug && !preview ? (
              <Link
                to={`/works/${update.workSlug}`}
                className="hover-target group inline-flex min-h-11 items-center gap-2.5 hover:text-brand transition-colors focus-visible:outline-2 focus-visible:outline-diamond"
              >
                <span>{localizedText(update.title, language)}</span>
                <ArrowUpRight size={17} className="shrink-0 transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5" />
              </Link>
            ) : update.url && !preview ? (
              <a
                href={update.url}
                target="_blank"
                rel="noopener noreferrer"
                className="hover-target group inline-flex min-h-11 items-center gap-2.5 hover:text-brand transition-colors focus-visible:outline-2 focus-visible:outline-diamond"
              >
                <span>{localizedText(update.title, language)}</span>
                <ArrowUpRight size={17} className="shrink-0 transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5" />
              </a>
            ) : (
              localizedText(update.title, language)
            );

            return (
              <article key={update.id} className="relative grid gap-2 sm:grid-cols-[8.5rem_minmax(0,1fr)] sm:gap-6">
                {/* Crisp square pixel timeline node */}
                <span
                  aria-hidden="true"
                  className={`absolute -left-[29px] sm:-left-[41px] top-2.5 block h-2.5 w-2.5 ${
                    isLatest
                      ? 'bg-brand shadow-[0_0_10px_rgba(0,210,211,0.55)]'
                      : 'border border-line bg-surface'
                  }`}
                />
                <time className="pt-2 font-mono text-xs text-content-muted tabular-nums" dateTime={update.date}>
                  {formatProjectDate(update.date, language, '')}
                </time>
                <div className="min-w-0">
                  <h3 className="text-xl font-semibold leading-snug">{headingContent}</h3>
                  <p className="mt-2 max-w-[65ch] whitespace-pre-line text-sm leading-relaxed text-content-muted">
                    {localizedText(update.summary, language)}
                  </p>
                </div>
              </article>
            );
          })}
        </div>
      </div>
    </section>
  );
}

export function RecentUpdates() {
  const { site } = useProjectCatalogue();
  const { i18n } = useTranslation();
  return <RecentUpdatesList updates={site?.updates ?? []} language={i18n.resolvedLanguage ?? 'zh'} />;
}
