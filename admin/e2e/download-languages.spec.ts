import { test, expect } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { makeWork } from '../shared/model';
import type { MetricsFeed } from '../shared/analytics';

test('按作品展示下载语言、旧数据和文件请求，筛选与导出一致', async ({page}) => {
  const work = makeWork();
  work.project.slug = 'sample';
  work.project.title = {zh:'测试作品'};
  await page.route('**/api/library', async route => {
    const response = await route.fetch();
    const state = await response.json();
    state.library.works = [work];
    await route.fulfill({response, json: state});
  });
  const feed: MetricsFeed = {
    generatedAt:'2026-12-23T12:00:00Z',from:'2026-12-17T00:00:00Z',to:'2026-12-24T00:00:00Z',timeZone:'UTC',
    domains:[],zoneVisitors:[],downloadDays:[],filesTruncated:false,workEventsAvailable:true,
    files:[{date:'2026-12-23',path:'/example.zip',slug:'file-only',requests:30,bytes:4096}],
    workEvents:[
      {date:'2026-12-21',slug:'sample',views:7,downloadClicks:3},
      {date:'2026-12-22',slug:'sample',views:10,downloadClicks:6,downloadLanguages:{zh:4,ja:1}},
      {date:'2026-12-23',slug:'sample',views:9,downloadClicks:3,downloadLanguages:{zh:1,en:2}},
      {date:'2026-12-23',slug:'other',views:1,downloadClicks:0},
    ],
  };
  await page.route('**/api/analytics?days=*', route => route.fulfill({json:feed}));
  await page.goto('/');
  await page.getByRole('button',{name:'访问与下载统计',exact:true}).click();
  const table = page.getByRole('table',{name:'按作品汇总'});
  await expect(table.locator('tbody tr')).toHaveCount(3);
  await expect(table.locator('tbody tr').filter({hasText:'file-only'}).locator('td')).toHaveText([
    ...Array(6).fill('暂无记录'),'30','4 KiB',
  ]);
  await expect(table.locator('tbody tr').filter({hasText:'other'}).locator('td')).toHaveText(['1','0','0','0','0','0','0','0 B']);
  await page.getByLabel('统计作品').selectOption('sample');
  await expect(table.locator('tbody tr')).toHaveCount(1);
  await expect(table.locator('tbody td')).toHaveText(['26','12','5','1','2','4','0','0 B']);
  const pending = page.waitForEvent('download');
  await page.getByRole('button',{name:'导出作品统计 CSV'}).click();
  const csv = await readFile(await (await pending).path(),'utf8');
  expect(csv).toContain('"中文下载点击","日文下载点击","英文下载点击","语言未记录"');
  expect(csv).toContain('"测试作品","sample","26","12","5","1","2","4","0","0"');
  expect(csv).not.toContain('file-only');
  await page.setViewportSize({width:390,height:844});
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});

test('所有范围跨页累计并标出两种来源的日期，断开 Cloudflare 时仍可查看作品统计', async ({page}) => {
  const feed: MetricsFeed = {
    generatedAt:'2026-12-23T12:00:00Z',from:'2026-12-01T00:00:00Z',to:'2026-12-24T00:00:00Z',timeZone:'UTC',
    domains:[],zoneVisitors:[],downloadDays:[],filesTruncated:false,
    files:[{date:'2026-12-23',path:'/example.zip',slug:'sample',requests:30,bytes:4096}],
  };
  let failCloud = false;
  let repeat = false;
  await page.route('**/api/analytics**', async route => {
    const url = new URL(route.request().url());
    if (url.pathname.endsWith('/cloudflare')) return route.fulfill(failCloud ?
      {status:503,json:{error:'分析服务暂不可用'}} : {json:feed});
    if (url.searchParams.get('days') !== 'all') return route.fulfill({json:feed});
    if (url.searchParams.get('cursor') === 'next' && !repeat) return route.fulfill({json:{
      firstDate:'2026-12-23',lastDate:'2026-12-23',totals:[{slug:'sample',views:8,downloadClicks:5,downloadLanguages:{zh:4,en:1}}],
    }});
    return route.fulfill({json:{
      firstDate:'2026-01-01',lastDate:'2026-01-01',totals:[{slug:'sample',views:100,downloadClicks:15}],nextCursor:'next',
    }});
  });
  await page.goto('/');
  await page.getByRole('button',{name:'访问与下载统计',exact:true}).click();
  const range = page.getByLabel('时间范围');
  await range.selectOption({label:'所有'});
  const table = page.getByRole('table',{name:'按作品汇总'});
  await expect(table.locator('tbody td')).toHaveText(['108','20','4','0','1','15','30','4 KiB']);
  await expect(page.getByText(/全部作品历史/)).toContainText('2026-01-01 至 2026-12-23');
  await expect(page.getByText(/文件请求与流量仅涵盖/)).toContainText('2026-12-01 至 2026-12-23');
  const pending = page.waitForEvent('download');
  await page.getByRole('button',{name:'导出作品统计 CSV'}).click();
  const csv = await readFile(await (await pending).path(),'utf8');
  expect(csv).toContain('"108","20","4","0","1","15","30","4096","2026-01-01 至 2026-12-23","2026-12-01 至 2026-12-23"');
  failCloud = true;
  await page.getByRole('button',{name:'刷新',exact:true}).click();
  await expect(table.locator('tbody td')).toHaveText(['108','20','4','0','1','15','暂无数据','暂无数据']);
  await expect(page.locator('.metrics-grid')).toHaveCount(0);
  repeat = true;
  await page.getByRole('button',{name:'刷新',exact:true}).click();
  await expect(page.getByRole('alert')).toContainText('分页异常');
  await expect(table).toHaveCount(0);
  await range.selectOption('7');
  await expect(table.locator('tbody td')).toHaveText([...Array(6).fill('暂无记录'),'30','4 KiB']);
  await page.getByRole('button',{name:'管理员日志',exact:true}).click();
  await expect(range.locator('option')).toHaveCount(3);
});
