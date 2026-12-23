import { useMemo, useState } from 'react';
import type { MetricsFeed } from '../shared/analytics';
import { fileSize } from '../../src/content/releases';
import { sumWorkEvents, type WorkCounts } from '../../src/content/work-events';

type Row = { slug: string; counts?: WorkCounts; requests: number; bytes: number };

function eventCells(counts?: WorkCounts) {
  if (!counts) return Array<string>(6).fill('暂无记录');
  const { zh = 0, ja = 0, en = 0 } = counts.downloadLanguages ?? {};
  return [counts.views, counts.downloadClicks, zh, ja, en, counts.downloadClicks - zh - ja - en];
}

function csvCell(value: unknown) {
  let text = String(value);
  if (/^\s*[=+@-]|^[\t\r\n]/.test(text)) text = "'" + text;
  return '"' + text.replaceAll('"', '""') + '"';
}

export function WorkAnalytics({ data, names }: { data: MetricsFeed; names: Record<string, string> }) {
  const [selected, setSelected] = useState('');
  const rows = useMemo(() => {
    const map = new Map<string, Row>();
    for (const [slug, counts] of sumWorkEvents(data.workEvents ?? [])) {
      map.set(slug, { slug, counts, requests: 0, bytes: 0 });
    }
    for (const file of data.files) {
      const row = map.get(file.slug) ?? { slug: file.slug, requests: 0, bytes: 0 };
      row.requests += file.requests;
      row.bytes += file.bytes;
      map.set(file.slug, row);
    }
    return [...map.values()].filter(r => !selected || r.slug === selected).sort((a, b) =>
      (b.counts?.downloadClicks ?? 0) - (a.counts?.downloadClicks ?? 0) ||
      (b.counts?.views ?? 0) - (a.counts?.views ?? 0) || b.requests - a.requests);
  }, [data, selected]);

  const exportCsv = () => {
    const csv = '\ufeff' + [
      ['作品', 'slug', '详情浏览', '下载点击', '中文下载点击', '日文下载点击', '英文下载点击', '语言未记录', '文件请求', '文件响应字节'],
      ...rows.map(r => [names[r.slug] ?? r.slug, r.slug, ...eventCells(r.counts), r.requests, r.bytes]),
    ].map(line => line.map(csvCell).join(',')).join('\r\n');
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = 'fimel-work-statistics.csv';
    a.click();
    URL.revokeObjectURL(url);
  };

  return <section className="work-analytics">
    <h2>按作品汇总</h2>
    <p className="hint">下载点击按点击时的官网界面语言统计，包括直接下载、网盘和发布平台入口。历史数据和旧版网页未提供语言的点击归入“未记录”。</p>
    <p className="hint">校正官网下载数不会影响此报表。文件请求包含分片、续传和机器人请求。点击和请求都不能代表完整下载人数。</p>
    {!data.workEventsAvailable && <p className="notice">当前范围尚无详情浏览或下载点击记录，仍可查看文件请求。</p>}
    {data.filesTruncated && <p className="notice">Cloudflare 文件明细已达到条数上限，下表文件请求与流量可能不完整。</p>}
    <div className="report-controls">
      <label>统计作品<select value={selected} onChange={e => setSelected(e.target.value)}>
        <option value="">全部作品</option>
        {Object.entries(names).map(([slug, title]) => <option key={slug} value={slug}>{title}</option>)}
      </select></label>
      <button onClick={exportCsv}>导出作品统计 CSV</button>
    </div>
    <div className="report-table">
      <table aria-label="按作品汇总">
        <thead>
          <tr>
            <th rowSpan={2} scope="col">作品</th>
            <th rowSpan={2} scope="col">详情浏览</th>
            <th rowSpan={2} scope="col">下载点击</th>
            <th colSpan={4} scope="colgroup">下载点击按界面语言分布</th>
            <th rowSpan={2} scope="col">文件请求</th>
            <th rowSpan={2} scope="col">文件响应流量</th>
          </tr>
          <tr>{['中文', '日文', '英文', '未记录'].map(label => <th key={label} scope="col">{label}</th>)}</tr>
        </thead>
        <tbody>{rows.map(r => <tr key={r.slug}>
          <th scope="row">{names[r.slug] ?? r.slug}<small>{r.slug}</small></th>
          {eventCells(r.counts).map((value, index) => <td key={index}>{value.toLocaleString()}</td>)}
          <td>{r.requests.toLocaleString()}</td><td>{r.bytes ? fileSize(r.bytes) : '0 B'}</td>
        </tr>)}</tbody>
      </table>
    </div>
    {!rows.length && <p className="hint">此范围或筛选条件下暂无作品统计。</p>}
  </section>;
}
