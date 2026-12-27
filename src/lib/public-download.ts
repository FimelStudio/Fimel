import type { R2Object, R2ObjectBody } from '@cloudflare/workers-types';
import { PUBLIC_RESOURCE_PREFIX } from './public-resources';

// The web build and Admin use different Worker type declarations. Share just the
// read-only R2 operations this endpoint needs, without the write or list APIs.
type PublicBucket = {
  head(key: string): Promise<Pick<R2Object, 'size' | 'etag' | 'httpEtag' | 'httpMetadata'> | null>;
  get(key: string): Promise<Pick<R2ObjectBody, 'httpEtag' | 'json'> | null>;
  get(key: string, options: {
    onlyIf: { etagMatches: string };
    range?: { offset: number; length: number };
  }): Promise<{ httpEtag: string; body?: unknown } | null>;
};

export const recallKey = (slug: string) => 'security/recalls/' + slug + '.json';

export async function readRecall(bucket: PublicBucket, slug: string) {
  const record = await bucket.get(recallKey(slug));
  if (!record) return null;
  const { blocked } = await record.json<{ blocked: boolean }>();
  if (typeof blocked !== 'boolean') throw Error('Invalid recall state');
  return { blocked, etag: record.httpEtag };
}

// Only passive media or data can be displayed inline under the site's own origin.
const imageTypes: Record<string,string> = {
  png:'image/png', jpg:'image/jpeg', jpeg:'image/jpeg', webp:'image/webp', gif:'image/gif',
  svg:'image/svg+xml', avif:'image/avif',
};
function siteType(key: string) {
  if (key.startsWith('works/')) return 'application/octet-stream';
  if (key.startsWith('data/')) return 'application/json; charset=utf-8';
  if (key.startsWith('content/') && key.endsWith('.md')) return 'text/plain; charset=utf-8';
  const suffix = /\.([a-zA-Z0-9]+)$/.exec(key)?.[1].toLowerCase();
  return suffix && Object.hasOwn(imageTypes,suffix) ? imageTypes[suffix] : undefined;
}

const headers = {
  'Cache-Control':'no-store', 'Access-Control-Allow-Origin':'*',
  'Access-Control-Allow-Methods':'GET, HEAD, OPTIONS',
  'Access-Control-Allow-Headers':'Range, If-None-Match',
  'Access-Control-Expose-Headers':'ETag, Content-Length, Content-Range, Accept-Ranges, Content-Disposition',
  'X-Content-Type-Options':'nosniff', 'Strict-Transport-Security':'max-age=86400',
  'Content-Security-Policy':"default-src 'none'; style-src 'unsafe-inline'; sandbox",
};
const empty = (status:number) => new Response(null,{status,headers});

// Always read the exact key we authorized. No origin fallback or public R2 hostname.
export async function download(request:Request, bucket:PublicBucket, sameOrigin = false) {
  const path = new URL(request.url).pathname;
  const prefix = sameOrigin ? PUBLIC_RESOURCE_PREFIX : '/';
  if (!path.startsWith(prefix)) return empty(404);
  let key:string;
  try { key = decodeURIComponent(path.slice(prefix.length)); } catch { return empty(400); }
  const parts = key.split('/');
  if (parts.some(p=>!p || p==='.' || p==='..' || /[\\%]/.test(p))) return empty(404);
  const file = parts[0] === 'works';
  if (file ? parts.length < 4 || !/^[a-zA-Z0-9-]{1,80}$/.test(parts[2]) :
      !['images','docs','content'].includes(parts[0]) && !['data/works.json','data/docs.json'].includes(key))
    return empty(404);
  const mime = sameOrigin ? siteType(key) : undefined;
  if (sameOrigin && !mime) return empty(404);
  if (request.method === 'OPTIONS') return empty(204);
  if (!['GET','HEAD'].includes(request.method)) return empty(405);
  try {
    if (file && (await readRecall(bucket,parts[2]))?.blocked) return empty(410);
    const meta = await bucket.head(key);
    if (!meta) return empty(404);
    const h = new Headers(headers);
    const http = meta.httpMetadata;
    if (http?.contentType) h.set('Content-Type',http.contentType);
    if (http?.contentDisposition) h.set('Content-Disposition',http.contentDisposition);
    if (http?.contentEncoding) h.set('Content-Encoding',http.contentEncoding);
    if (http?.contentLanguage) h.set('Content-Language',http.contentLanguage);
    if (http?.cacheControl) h.set('Cache-Control',http.cacheControl);
    if (http?.cacheExpiry) h.set('Expires',http.cacheExpiry.toUTCString());
    if (mime) {
      h.set('Content-Type',mime);
      if (file && !/^attachment(?:;|$)/i.test(h.get('Content-Disposition') ?? '')) {
        h.set('Content-Disposition','attachment');
      }
    }
    if (file || parts[0] === 'data') h.set('Cache-Control','private, no-store');
    h.set('ETag',meta.httpEtag);
    h.set('Accept-Ranges','bytes');
    if (request.headers.get('If-None-Match')?.replace(/^W\//,'')===meta.httpEtag) return new Response(null,{status:304,headers:h});
    const range = request.headers.get('Range'), ifRange = request.headers.get('If-Range');
    let slice: {offset:number;length:number} | undefined;
    if (range && (!ifRange || ifRange === meta.httpEtag)) {
      const match = /^bytes=(\d*)-(\d*)$/.exec(range);
      const offset = match?.[1] ? Number(match[1]) : Math.max(0,meta.size-Number(match?.[2]));
      const end = match?.[1] && match[2] ? Math.min(meta.size-1,Number(match[2])) : meta.size-1;
      if (!Number.isSafeInteger(offset) || offset>end) {
        h.set('Content-Range','bytes */'+meta.size);
        return new Response(null,{status:416,headers:h});
      }
      slice = {offset,length:end-offset+1};
      h.set('Content-Range','bytes '+offset+'-'+end+'/'+meta.size);
    }
    h.set('Content-Length',String(slice?.length ?? meta.size));
    const init = {headers:h,status:slice?206:200};
    if (request.method==='HEAD') return new Response(null,init);
    const obj = await bucket.get(key,{onlyIf:{etagMatches:meta.etag},...(slice?{range:slice}:{})});
    if (!obj || !('body' in obj)) return empty(503);
    return new Response(obj.body as ReadableStream<Uint8Array>,init);
  } catch { return empty(503); }
}
