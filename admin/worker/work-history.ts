import { sumWorkEvents, type WorkEventDay } from '../../src/content/work-events';
import { decodeHistoryCursor, encodeHistoryCursor } from '../../src/lib/work-download-cursor';
import type { WorkHistoryPage } from '../shared/analytics';
import { ApiError } from './http';

const incomplete = () => new ApiError(503, '作品历史记录不完整，未显示部分合计。请刷新重试。');

// The public counter applies manual corrections. Admin reports retain raw events,
// including views, language counts and works no longer on the public manifest.
export async function workHistoryPage(request: Request, bucket: R2Bucket): Promise<WorkHistoryPage> {
  const params = new URL(request.url).searchParams;
  const input = params.get('cursor');
  const cursor = input ? await decodeHistoryCursor(input) : undefined;
  if (input !== null && (!cursor || params.getAll('cursor').length !== 1)) {
    throw new ApiError(422, '统计分页标记已失效，请刷新重试。');
  }
  const page = await bucket.list({ prefix: 'metrics/works/', cursor, limit: 100 });
  if (page.truncated && (!page.cursor || page.cursor === cursor)) throw incomplete();
  const today = new Date().toISOString().slice(0, 10);
  const records = page.objects.flatMap(({ key, size }) => {
    const date = /^metrics\/works\/((?!0000)\d{4}-\d{2}-\d{2})\.json$/.exec(key)?.[1];
    if (!date || date > today || !Number.isFinite(Date.parse(date)) || new Date(date).toISOString().slice(0, 10) !== date) return [];
    return [{ key, size, date }];
  });
  const events: WorkHistoryPage['totals'] = [];
  for (let i = 0; i < records.length; i += 5) {
    const batch = await Promise.all(records.slice(i, i + 5).map(async ({ key, size, date }) => {
      if (size > 1024 * 1024) throw incomplete();
      const object = await bucket.get(key);
      if (!object || object.size > 1024 * 1024) throw incomplete();
      const day = await object.json<WorkEventDay>().catch(() => { throw incomplete(); });
      if (day?.date !== date || !day.works || typeof day.works !== 'object' || Array.isArray(day.works) ||
          Object.keys(day.works).length > 1000) throw incomplete();
      return Object.entries(day.works).map(([slug, counts]) => {
        if (!/^[a-z0-9-]{1,80}$/.test(slug) || !counts ||
            ![counts.views, counts.downloadClicks].every(n => Number.isSafeInteger(n) && n >= 0)) throw incomplete();
        const { views, downloadClicks, downloadLanguages } = counts;
        return { slug, views, downloadClicks, downloadLanguages };
      });
    }));
    for (const rows of batch) events.push(...rows);
  }
  return {
    firstDate: records[0]?.date ?? null, lastDate: records.at(-1)?.date ?? null,
    totals: Array.from(sumWorkEvents(events), ([slug, counts]) => ({ slug, ...counts })),
    nextCursor: page.truncated ? await encodeHistoryCursor(page.cursor) : undefined,
  };
}
