import type { MetricsFeed, WorkHistoryPage } from '../shared/analytics';
import { sumWorkEvents } from '../../src/content/work-events';
import { api } from './api';

async function readHistory(signal: AbortSignal) {
  const cursors = new Set<string>();
  const events: WorkHistoryPage['totals'] = [];
  let cursor = '';
  let firstDate: string | null = null;
  let lastDate: string | null = null;
  do {
    const path = 'analytics?days=all' + (cursor ? '&cursor=' + encodeURIComponent(cursor) : '');
    const { data } = await api<WorkHistoryPage>(path, { signal });
    if (!Array.isArray(data.totals) || (lastDate && data.firstDate && data.firstDate <= lastDate) ||
        (data.nextCursor && cursors.has(data.nextCursor))) {
      throw new Error('作品历史分页异常，请刷新后重试。');
    }
    firstDate ??= data.firstDate;
    lastDate = data.lastDate ?? lastDate;
    for (const row of data.totals) events.push(row);
    cursor = data.nextCursor ?? '';
    cursors.add(cursor);
  } while (cursor);
  return { firstDate, lastDate, totals: Array.from(sumWorkEvents(events), ([slug, counts]) => ({ slug, ...counts })) };
}

export async function readAllMetrics(signal: AbortSignal): Promise<MetricsFeed> {
  const [history, cloud] = await Promise.all([
    readHistory(signal),
    api<MetricsFeed>('analytics/cloudflare?days=all', { signal }).then(result => result.data).catch((error): MetricsFeed => {
      if (signal.aborted) throw error;
      const now = new Date().toISOString();
      return {
        generatedAt: now, timeZone: 'UTC', from: now, to: now,
        domains: [], files: [], downloadDays: [], zoneVisitors: [], filesTruncated: false,
        cloudError: error instanceof Error ? error.message : 'Cloudflare 统计暂不可用。',
      };
    }),
  ]);
  return { ...cloud, history, workEventsAvailable: !!history.firstDate };
}

export function cloudRange(data: MetricsFeed) {
  const last = new Date(Date.parse(data.to) - 1).toISOString().slice(0, 10);
  return data.from.slice(0, 10) + ' 至 ' + last;
}
