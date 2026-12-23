export const mirrorProviders = {
  quark: { zh: '夸克网盘', en: 'Quark Drive', hosts: ['pan.quark.cn'] },
  baidu: { zh: '百度网盘', en: 'Baidu Netdisk', hosts: ['pan.baidu.com', 'yun.baidu.com'] },
  aliyun: { zh: '阿里云盘', en: 'Aliyun Drive', hosts: ['www.alipan.com', 'alipan.com', 'www.aliyundrive.com', 'aliyundrive.com'] },
  uc: { zh: 'UC 网盘', en: 'UC Drive', hosts: ['drive.uc.cn', 'fast.uc.cn'] },
  tianyi: { zh: '天翼云盘', en: 'Tianyi Cloud', hosts: ['cloud.189.cn'] },
  '123pan': { zh: '123 云盘', en: '123 Cloud', hosts: ['www.123pan.com', 'www.123pan.cn', 'www.123865.com', 'www.123912.com'] },
} as const;

export type MirrorProvider = keyof typeof mirrorProviders;
export type DownloadMirror = { provider: MirrorProvider; url: string };
export const mirrorUrlLimit = 2048;

// A provider's name is shown on the button, so only link to its own domains.
export function validMirror(value: unknown): value is DownloadMirror {
  if (!value || typeof value !== 'object' || !('provider' in value) || !('url' in value)) return false;
  const { provider, url } = value;
  if (typeof provider !== 'string' || !Object.hasOwn(mirrorProviders, provider) ||
    typeof url !== 'string' || url.length > mirrorUrlLimit || !/^https:\/\/[^/\\\s@]+\/[^\s\\]+$/i.test(url)) return false;
  try {
    const link = new URL(url);
    return !link.username && !link.password && !link.port &&
      mirrorProviders[provider as MirrorProvider].hosts.some(host => host === link.hostname) &&
      (link.pathname !== '/' || link.hash.length > 1);
  } catch {
    return false;
  }
}
