import { siteLanguages, type SiteLanguage } from './site-language';

export type WorkCounts = {
  views: number;
  downloadClicks: number;
  downloadLanguages?: Partial<Record<SiteLanguage, number>>;
};
export type WorkEventDay = { date:string; works:Record<string,WorkCounts> };
export const workEventKey=(date:string)=>`metrics/works/${date}.json`;

/** The Admin's selectable reports include today and use UTC calendar days. */
export function workEventWindow(days: 1 | 7 | 30, now = new Date()) {
  const end = new Date(now);
  end.setUTCHours(0, 0, 0, 0);
  end.setUTCDate(end.getUTCDate() + 1);
  const start = new Date(end);
  start.setUTCDate(start.getUTCDate() - days);
  return { from: start.toISOString(), to: end.toISOString(), timeZone: 'UTC' as const };
}

export function sumWorkEvents(events: readonly (WorkCounts & {slug: string})[]) {
  const totals = new Map<string, WorkCounts>();
  for (const event of events) {
    const total = totals.get(event.slug) ?? {views:0,downloadClicks:0};
    total.views += event.views;
    total.downloadClicks += event.downloadClicks;
    if (event.downloadLanguages) {
      const counts = siteLanguages.map(lang => event.downloadLanguages?.[lang] ?? 0);
      if (counts.every(n => Number.isSafeInteger(n) && n >= 0) && counts.reduce((a,b) => a+b, 0) <= event.downloadClicks) {
        total.downloadLanguages ??= {};
        for (const lang of siteLanguages) {
          total.downloadLanguages[lang] = (total.downloadLanguages[lang] ?? 0) + (event.downloadLanguages[lang] ?? 0);
        }
      }
    }
    totals.set(event.slug, total);
  }
  return totals;
}

export type PublicWorkDownloads = {
  generatedAt: string;
  scope: 'all-time';
  revision: string;
  segment: { objects:number; records:number; complete:boolean; nextCursor?:string };
  // Each response is one bounded history segment, never a silently truncated total.
  // Null means no events for this work in this segment; zero is a recorded zero.
  works: Record<string, {downloadClicks:number|null; corrected?:boolean}>;
};
export type PublicWorkDownloadTotals = Pick<PublicWorkDownloads,'generatedAt'|'scope'|'revision'|'works'>;
