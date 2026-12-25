import type { MetricsFeed } from '../shared/analytics';
import { ApiError } from './http';
import { workEventWindow } from '../../src/content/work-events';
export type AnalyticsSecrets = { CF_ANALYTICS_TOKEN?:string; CF_ANALYTICS_ZONE?:string };
type Group = { count:number; sum:{edgeResponseBytes:number;visits?:number}; dimensions:{date:string;clientRequestHTTPHost?:string;clientRequestPath?:string} };
type Zone = { traffic:Group[]; downloads:Group[]; files:Group[]; visitors:{dimensions:{date:string};sum:{requests:number};uniq:{uniques:number}}[] };
const cache=new Map<string,{at:number;data:MetricsFeed}>();
const trafficFields = (fileLimit: number, pageSize = 1000) => `
 traffic:httpRequestsAdaptiveGroups(limit:${pageSize},filter:{datetime_geq:$from,datetime_lt:$to,requestSource:"eyeball"},orderBy:[date_ASC]){count sum{edgeResponseBytes visits} dimensions{date clientRequestHTTPHost}}
 downloads:httpRequestsAdaptiveGroups(limit:${Math.min(31, pageSize)},filter:{datetime_geq:$from,datetime_lt:$to,requestSource:"eyeball",clientRequestHTTPHost:"download.studiofimel.com",clientRequestHTTPMethodName:"GET",edgeResponseStatus_in:[200,206],clientRequestPath_like:"/works/%"},orderBy:[date_ASC]){count sum{edgeResponseBytes} dimensions{date}}
 files:httpRequestsAdaptiveGroups(limit:${fileLimit},filter:{datetime_geq:$from,datetime_lt:$to,requestSource:"eyeball",clientRequestHTTPHost:"download.studiofimel.com",clientRequestHTTPMethodName:"GET",edgeResponseStatus_in:[200,206],clientRequestPath_like:"/works/%"},orderBy:[count_DESC]){count sum{edgeResponseBytes} dimensions{date clientRequestPath}}`;
const visitorField = (limit: number) => `visitors:httpRequests1dGroups(limit:${limit},filter:{date_geq:$first,date_leq:$last}){dimensions{date}sum{requests}uniq{uniques}}`;
export const METRICS_QUERY = `query FimelMetrics($zone:String!,$from:String!,$to:String!,$first:String!,$last:String!){
  viewer{zones(filter:{zoneTag:$zone}){${trafficFields(200)} ${visitorField(31)}}}}`;
type Limits = { enabled:boolean; notOlderThan:number; maxDuration:number; maxPageSize:number };
type Settings = { httpRequestsAdaptiveGroups:Limits; httpRequests1dGroups:Limits };
const SETTINGS_QUERY = `query FimelSettings($zone:String!){viewer{zones(filter:{zoneTag:$zone}){settings{
  httpRequestsAdaptiveGroups{enabled notOlderThan maxDuration maxPageSize}
  httpRequests1dGroups{enabled notOlderThan maxDuration maxPageSize}
}}}}`;
function number(value:unknown):number {if(typeof value!=='number'||!Number.isFinite(value)||value<0)throw new ApiError(503,'Cloudflare 统计数据格式异常，请稍后重试。');return value;}
export function parseMetrics(zone:Zone,from:string,to:string,fileLimit=200):MetricsFeed {
  if(!zone||![zone.traffic,zone.downloads,zone.files,zone.visitors].every(Array.isArray))throw new ApiError(503,'Cloudflare 没有返回可用统计，请检查只读分析权限。');
  const domains:MetricsFeed['domains']=[];
  for(const row of zone.traffic){let host:string;try{host=new URL('https://'+row.dimensions.clientRequestHTTPHost).hostname;}catch{continue;}if(!['studiofimel.com','www.studiofimel.com','download.studiofimel.com','admin.studiofimel.com'].includes(host))continue;
    domains.push({date:row.dimensions.date,host,requests:number(row.count),visits:number(row.sum.visits??0),bytes:number(row.sum.edgeResponseBytes)});}
  return{generatedAt:new Date().toISOString(),from,to,timeZone:'UTC',domains,
    zoneVisitors:zone.visitors.map(r=>({date:r.dimensions.date,requests:number(r.sum.requests),uniqueIPs:number(r.uniq.uniques)})),
    downloadDays:zone.downloads.map(r=>({date:r.dimensions.date,requests:number(r.count),bytes:number(r.sum.edgeResponseBytes)})),
    files:zone.files.flatMap(r=>{const path=r.dimensions.clientRequestPath??'';const match=/^\/works\/(?:bedrock|java|datapacks|tools|mods)\/([a-z0-9-]+)\//.exec(path);if(!match)return[];return[{date:r.dimensions.date,path,slug:match[1],requests:number(r.count),bytes:number(r.sum.edgeResponseBytes)}];}),filesTruncated:zone.files.length>=fileLimit};
}
const DAY = 86_400_000;
const date = (timestamp: number) => new Date(timestamp).toISOString().slice(0, 10);

async function queryZone<T>(env: AnalyticsSecrets, query: string, variables: Record<string, string> = {}): Promise<T> {
  let response: Response;
  try {
    response = await fetch('https://api.cloudflare.com/client/v4/graphql', {
      method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${env.CF_ANALYTICS_TOKEN}` },
      body: JSON.stringify({ query, variables: { zone: env.CF_ANALYTICS_ZONE, ...variables } }),
      signal: AbortSignal.timeout(20000),
    });
  } catch { throw new ApiError(503, 'Cloudflare 统计服务暂时不可用，请稍后重试。'); }
  if (!response.ok) throw new ApiError(503, 'Cloudflare 统计访问被拒绝，请核对只读分析权限。');
  const body = await response.json() as { data?: {viewer?: {zones?: T[]}}; errors?: unknown[] };
  if (body.errors?.length) throw new ApiError(503, 'Cloudflare 查询未完成，可能超过当前统计窗口或权限范围。');
  const zone = body.data?.viewer?.zones?.[0];
  if (!zone) throw new ApiError(503, '当前权限未返回 studiofimel.com 的统计。');
  return zone;
}

async function recentMetrics(env: AnalyticsSecrets, days: 1|7|30, now: Date) {
  const { from, to } = workEventWindow(days, now);
  const zone = await queryZone<Zone>(env, METRICS_QUERY, { from, to, first: from.slice(0, 10), last: date(Date.parse(to) - DAY) });
  return parseMetrics(zone, from, to);
}

// Compare complete UTC calendar days (plus today). Each dataset has a separate
// retention window and a separate maximum query duration.
function windows(limits: Limits, end: number, maxDays: number) {
  const days = Math.floor(limits?.notOlderThan / 86400);
  const step = Math.min(maxDays, Math.floor(limits?.maxDuration / 86400));
  if (!limits?.enabled || !Number.isSafeInteger(days) || !Number.isSafeInteger(step) ||
      step < 1 || days < 1 || days > 3660 || days > 22 * step) throw new ApiError(503, '无法确认统计保留范围。');
  const result = [];
  for (let start = end - days * DAY; start < end; start += step * DAY) {
    result.push({ from: new Date(start).toISOString(), to: new Date(Math.min(end, start + step * DAY)).toISOString() });
  }
  return result;
}

async function historicalMetrics(env: AnalyticsSecrets, now: Date): Promise<MetricsFeed> {
  const end = Date.parse(workEventWindow(1, now).to);
  let settings: Settings;
  let periods;
  try {
    settings = (await queryZone<{settings: Settings}>(env, SETTINGS_QUERY)).settings;
    const limits = settings.httpRequestsAdaptiveGroups;
    if (!Number.isSafeInteger(limits.maxPageSize) || limits.maxPageSize < 4) throw new Error('Invalid page size');
    periods = windows(limits, end, Math.min(30, Math.floor(limits.maxPageSize / 4)));
  } catch {
    const recent = await recentMetrics(env, 30, now);
    return { ...recent, cloudNotice: '无法读取 Cloudflare 保留期限，域名及文件请求暂时仅显示最近 30 天。' };
  }
  const result = parseMetrics({ traffic: [], downloads: [], files: [], visitors: [] }, periods[0].from, new Date(end).toISOString());
  const pageSize = Math.min(1000, settings.httpRequestsAdaptiveGroups.maxPageSize);
  const query = `query FimelTraffic($zone:String!,$from:String!,$to:String!){viewer{zones(filter:{zoneTag:$zone}){${trafficFields(pageSize, pageSize)}}}}`;
  for (const { from, to } of periods) {
    const zone = await queryZone<Omit<Zone, 'visitors'>>(env, query, { from, to });
    const part = parseMetrics({ ...zone, visitors: [] }, from, to, pageSize);
    result.domains.push(...part.domains);
    result.downloadDays.push(...part.downloadDays);
    result.files.push(...part.files);
    result.filesTruncated ||= part.filesTruncated;
  }
  try {
    const limits = settings.httpRequests1dGroups;
    const parts = windows(limits, end, Math.min(366, limits.maxPageSize));
    const visitors: MetricsFeed['zoneVisitors'] = [];
    for (const { from, to } of parts) {
      const first = from.slice(0, 10), last = date(Date.parse(to) - DAY);
      const query = `query FimelVisitors($zone:String!,$first:String!,$last:String!){viewer{zones(filter:{zoneTag:$zone}){${visitorField((Date.parse(to) - Date.parse(from)) / DAY)}}}}`;
      const zone = await queryZone<Pick<Zone, 'visitors'>>(env, query, { first, last });
      visitors.push(...parseMetrics({ traffic: [], downloads: [], files: [], visitors: zone.visitors }, from, to).zoneVisitors);
    }
    result.zoneVisitors = visitors;
  } catch { result.cloudNotice = '全站独立 IP 数据暂不可用。'; }
  return result;
}

export async function metrics(request: Request, env: AnalyticsSecrets): Promise<MetricsFeed> {
  const input = new URL(request.url).searchParams.get('days') ?? '7';
  if (!['1','7','30','all'].includes(input)) throw new ApiError(422, '统计范围仅支持今天、7 天、30 天或所有。');
  if (!env.CF_ANALYTICS_TOKEN || !env.CF_ANALYTICS_ZONE) throw new ApiError(503,'域名统计尚未连接：需要为 studiofimel.com 配置只读 Cloudflare 分析权限。');
  if (!/^[a-f0-9]{32}$/.test(env.CF_ANALYTICS_ZONE)) throw new ApiError(503,'统计域名配置异常。');
  const now = new Date();
  const key = `${env.CF_ANALYTICS_ZONE}:${input}:${date(now.getTime())}`;
  const previous = cache.get(key);
  if (previous && Date.now() - previous.at < 300000) return previous.data;
  const data = input === 'all' ? await historicalMetrics(env, now) : await recentMetrics(env, Number(input) as 1|7|30, now);
  if (cache.size >= 10) cache.delete(cache.keys().next().value!);
  cache.set(key, { at: Date.now(), data });
  return data;
}
