import { siteLanguage } from '../content/site-language';

export const defaultDescriptions = {
  zh: { studio: "Fimel 成立于 2019 年，从 Minecraft 地图制作开始。现在，我们也在制作模组和创作者工具。", docs: "游戏规则、安装指南与创作参考。" },
  en: { studio: "Fimel was founded in 2019, starting with Minecraft maps. We now make mods and tools for creators as well.", docs: "Game rules, installation guides and references for creators." },
  ja: { studio: "Fimel は 2019 年に設立され、Minecraft のマップ制作から活動を始めました。現在は MOD やクリエイター向けツールも制作しています。", docs: "ゲームルール、導入ガイドと制作のための資料。" },
};

export const formatPageTitle = (title:string) => title && title !== 'Fimel Studio' ? title+' | Fimel Studio' : 'Fimel Studio';

type Metadata = {pathname:string;search:string;language:string;title:string;summary:string;image?:string};
export function updatePageMetadata({pathname,search,language,title,summary,image}:Metadata) {
  const locale=siteLanguage(language);
  const origin='https://studiofimel.com';
  const url=new URL(origin);
  url.pathname=pathname;
  const tab = new URLSearchParams(search).get('tab');
  if (pathname.startsWith('/works/') && (tab==='versions'||tab==='changelog')) url.searchParams.set('tab',tab);
  if (locale!=='zh') url.searchParams.set('lang',locale);
  document.title = formatPageTitle(title);
  const canonical=document.querySelector<HTMLLinkElement>('link[rel="canonical"]') ?? document.createElement('link');
  canonical.rel='canonical';
  canonical.href=url.href;
  if(!canonical.isConnected) document.head.append(canonical);
  let cover=origin+'/assets/brand/fimel-logo.png';
  try {
    const candidate=new URL(image || cover,origin);
    if(candidate.protocol==='https:') cover=candidate.href;
  } catch { /* Keep the default sharing image. */ }
  for (const [key,value] of Object.entries({
    'og:url':url.href,'og:title':document.title,'twitter:title':document.title,
    description:summary,'og:description':summary,'twitter:description':summary,
    'og:image':cover,'twitter:image':cover,
  })) {
    const attr=key.startsWith('og:')?'property':'name';
    const meta=document.head.querySelector<HTMLMetaElement>('meta['+attr+'="'+key+'"]') ?? document.createElement('meta');
    meta.setAttribute(attr,key);
    meta.content=value;
    if(!meta.isConnected)document.head.append(meta);
  }
}
