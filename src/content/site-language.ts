export const siteLanguages = ['zh', 'ja', 'en'] as const;
export type SiteLanguage = typeof siteLanguages[number];

export function isSiteLanguage(value: unknown): value is SiteLanguage {
  return siteLanguages.some(language => language === value);
}

// Only the first preference matters. An unsupported primary language uses English
// even if a secondary language happens to have a translation.
export function siteLanguage(tag: string): SiteLanguage {
  const base = tag.trim().toLowerCase().split(/[-_]/, 1)[0];
  if (base === 'zh' || base === 'yue' || base === 'cmn') return 'zh';
  return base === 'ja' ? 'ja' : 'en';
}

export function requestLanguage(header: string | null): SiteLanguage {
  // Keep the existing Chinese reader for clients sending no language preferences.
  if (!header || header.trim() === '*') return 'zh';
  let first = '', highest = 0;
  for (const item of header.split(',')) {
    const [tag, weight] = item.trim().split(/\s*;\s*/);
    const q = weight === undefined ? 1 : Number(weight.replace(/^q=/i, ''));
    if (tag && q > highest && q <= 1) {
      highest = q;
      first = tag;
    }
  }
  return siteLanguage(first);
}
