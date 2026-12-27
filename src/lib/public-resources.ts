export const PUBLIC_RESOURCE_PREFIX = '/api/public/';
export const DOWNLOAD_ORIGIN = 'https://download.studiofimel.com';
export const LOCAL_CATALOGUE = PUBLIC_RESOURCE_PREFIX + 'data/works.json';

// Worker-rendered pages can read published resources through the main domain.
// Static deployments and Admin previews keep their configured origins.
export const hasSiteDelivery = typeof document !== 'undefined' &&
  document.querySelector<HTMLMetaElement>('meta[name="fimel-public-data"]')?.content === LOCAL_CATALOGUE;

export function siteResource(href: string) {
  if (!href.startsWith(DOWNLOAD_ORIGIN + '/')) return href;
  const path = href.slice(DOWNLOAD_ORIGIN.length + 1);
  if (!/^(?:(?:works|images|docs|content)\/|data\/(?:works|docs)\.json$)/.test(path)) return href;
  // Do not turn relative navigation under the file host into a main-site URL.
  const url = new URL(href);
  if (url.origin !== DOWNLOAD_ORIGIN || url.pathname !== '/' + path.split(/[?#]/,1)[0]) return href;
  return PUBLIC_RESOURCE_PREFIX + path;
}

export const deliveryUrl = (href: string) => hasSiteDelivery ? siteResource(href) : href;
