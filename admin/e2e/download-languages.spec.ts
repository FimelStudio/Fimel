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
