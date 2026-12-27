import { test, expect } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { build } from 'esbuild';
import { Miniflare, convertV4MiniflareOptions } from 'miniflare';

let runtime: Miniflare;
let base: string;
const published = { schemaVersion: 2, projects: [{ slug: 'readable-work', type: 'datapacks', downloadUrl:'https://download.studiofimel.com/works/datapacks/readable-work/v1/test.zip', title: { zh: '无需脚本的作品', en: 'Readable project' }, summary: '真实公开目录正文', image: 'assets/brand/fimel-logo.png', status: 'released', tags: [], platform: ['Minecraft Java'], creators: [{ name: 'Fimel Studio' }], content: { description: 'https://download.studiofimel.com/content/readable-work/rev/description.zh.md' } }] };
const docManifest = { schemaVersion: 1, publicationId: 'published-rules', publishedAt: '2026-11-26T00:00:00.000Z', categories: [], documents: [{ id: 'rules', slug: 'readable-rules', categoryId: '', title: '无需脚本的规则', summary: '', order: 0, updatedAt: '2026-11-26T00:00:00.000Z', sourceRevision: 'a'.repeat(64), body: { zh: ':::image-left\n![图标](https://download.studiofimel.com/images/diagram.svg)\n\n这里是规则正文。\n:::\n\n| 图标 | 说明 |\n| --- | --- |\n| <img src="https://download.studiofimel.com/images/diagram.svg" width="40"> | 图文表格 |' } }] };
const markdown = '# 作品具体玩法\n\n不运行 JavaScript 也能读取这一段。\n\n[作品附件](https://download.studiofimel.com/works/datapacks/readable-work/v1/test.zip)';

test.beforeAll(async () => {
  const bundle = await build({ entryPoints: ['src/worker.ts'], bundle: true, write: false, format: 'esm', platform: 'browser' });
  const config = JSON.parse(await readFile('wrangler.jsonc', 'utf8'));
  runtime = new Miniflare(convertV4MiniflareOptions({ modules: true, script: bundle.outputFiles[0].text, compatibilityDate: config.compatibility_date, r2Buckets: ['PUBLIC'], assets: {
    directory: path.resolve('dist'), binding: 'ASSETS', run_worker_first: config.assets.run_worker_first,
    routerConfig: { has_user_worker: true },
    assetConfig: { html_handling: config.assets.html_handling, not_found_handling: config.assets.not_found_handling },
  } }));
  base = (await runtime.ready).origin;
  const bucket = await runtime.getR2Bucket('PUBLIC');
  await bucket.put('data/works.json', JSON.stringify(published));
  await bucket.put('images/diagram.svg','<svg xmlns="http://www.w3.org/2000/svg" width="80" height="80"><rect width="80" height="80" fill="teal"/></svg>',{httpMetadata:{contentType:'image/svg+xml'}});
  await bucket.put('works/datapacks/readable-work/v1/test.zip','sample',{httpMetadata:{contentType:'application/zip'}});
  await bucket.put('images/not-an-image.html','<html>test</html>',{httpMetadata:{contentType:'text/html'}});
  await bucket.put('metrics/works/private.json','{}');
  await bucket.put('data/docs.json', JSON.stringify(docManifest));
  await bucket.put('content/readable-work/rev/description.zh.md', markdown);
});
test.afterAll(async () => { await runtime?.dispose(); });

test('关闭JavaScript仍能阅读作品、图片表格与文档，手机不会横向溢出', async ({ browser }) => {
  const context = await browser.newContext({ locale: 'zh-TW', javaScriptEnabled: false, viewport: { width: 390, height: 844 } });
  const page = await context.newPage();
  await page.goto(base + '/works/readable-work');
  await expect(page.getByRole('heading', { name: '无需脚本的作品', exact: true })).toBeVisible();
  await expect(page.locator('article')).toContainText('不运行 JavaScript 也能读取这一段');
  await page.goto(base + '/docs/readable-rules');
  await expect(page.locator('.public-split-left')).toContainText('这里是规则正文');
  await expect(page.locator('table')).toContainText('图文表格');
  await expect(page.locator('table img')).toHaveAttribute('width', '40');
  await expect(page.locator('table img')).toHaveAttribute('src','/api/public/images/diagram.svg');
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await context.close();
});

test('同一HTML加载现有交互界面，直达和刷新可用，旧哈希链接转换后仍能前进后退', async ({ page }) => {
  const errors: string[] = []; page.on('pageerror', error => errors.push(error.message));
  await page.addInitScript(() => { sessionStorage.setItem('fimel_intro_seen', '1'); localStorage.setItem('fimel_user_lang', 'zh'); });
  await page.route('**/api/work-events', route => route.fulfill({ status: 204, body: '' }));
  await page.route('**/api/work-downloads**', route => route.fulfill({ status: 503, body: '' }));
  const outside:string[]=[];
  await page.route('https://api.github.com/**', route=>{ outside.push(route.request().url()); return route.abort(); });
  await page.route('https://download.studiofimel.com/**', route=>{ outside.push(route.request().url()); return route.abort(); });
  await page.goto(base + '/works/readable-work');
  await expect(page.locator('.project-markdown')).toContainText('作品具体玩法');
  await expect(page.locator('.public-reader')).toHaveCount(0);
  await expect(page.locator('.project-markdown a')).toHaveAttribute('href','/api/public/works/datapacks/readable-work/v1/test.zip');
  const direct=page.locator('a[download][href="/api/public/works/datapacks/readable-work/v1/test.zip"]:not(.project-markdown a)').first();
  const [download] = await Promise.all([page.waitForEvent('download'), direct.click()]);
  expect(download.suggestedFilename()).toBe('test.zip');
  expect(await readFile(await download.path(),'utf8')).toBe('sample');
  await page.reload(); await expect(page.locator('.project-markdown')).toContainText('作品具体玩法');
  await page.goto(base + '/#/works/readable-work?tab=versions');
  await expect(page).toHaveURL(base + '/works/readable-work?tab=versions');
  await expect(page.locator('.project-versions')).toBeVisible();
  await page.getByRole('navigation', { name: '主导航' }).getByRole('link', { name: '作品', exact: true }).click();
  await expect(page).toHaveURL(base + '/works');
  await page.goBack(); await expect(page).toHaveURL(base + '/works/readable-work?tab=versions');
  await page.evaluate(() => { window.location.hash = '#/docs/readable-rules'; });
  await expect(page).toHaveURL(base + '/docs/readable-rules');
  await expect(page.locator('.docs-document-header h1')).toHaveText('无需脚本的规则');
  const image=page.locator('table img').first();
  await expect(image).toHaveAttribute('src','/api/public/images/diagram.svg');
  await image.evaluate((element:HTMLImageElement)=>element.decode());
  expect(outside).toEqual([]);
  expect(errors).toEqual([]);
});

test('从工作室进入作品页时故障不返回旧快照，恢复后标题和规范网址跟随导航',async({page})=>{
  let offline=true;
  const failures:string[]=[];
  page.on('console',message=>{if(/violates.*Content Security Policy/i.test(message.text())) failures.push(message.text());});
  await page.route(base+'/api/public/data/works.json',route=>offline?route.fulfill({status:503,body:''}):route.fulfill({json:published}));
  await page.route('**/api/work-downloads*',route=>route.fulfill({status:503,body:''}));
  await page.goto(base+'/studio?lang=zh');
  const nav=page.getByRole('navigation',{name:'主导航'});
  const canonical=page.locator('link[rel="canonical"]');
  await expect(page).toHaveTitle('关于我们 | Fimel Studio');
  await expect(canonical).toHaveAttribute('href','https://studiofimel.com/studio');
  await nav.getByRole('link',{name:'作品',exact:true}).click();
  const retry=page.getByRole('button',{name:/重试/});
  await expect(retry).toBeVisible();
  await expect(page.locator('.work-row')).toHaveCount(0);
  await expect(page.getByRole('navigation',{name:'作品',exact:true}).locator('.tabular-nums')).toHaveCount(0);
  offline=false;
  await retry.click();
  await expect(page.locator('.work-row')).toHaveCount(1);
  await expect(page).toHaveTitle('作品 | Fimel Studio');
  await expect(canonical).toHaveAttribute('href','https://studiofimel.com/works');
  await page.goBack();
  await expect(canonical).toHaveAttribute('href','https://studiofimel.com/studio');
  await page.goForward();
  await expect(page).toHaveTitle('作品 | Fimel Studio');
  await page.locator('[aria-controls="language-options"]').click();
  await page.locator('#language-options [lang="ja"]').click();
  await expect(canonical).toHaveAttribute('href','https://studiofimel.com/works?lang=ja');
  expect(failures).toEqual([]);
});

test.describe('作品缩略图与手机分类',()=>{
  test.use({viewport:{width:390,height:844},deviceScaleFactor:2});
  test('列表按屏幕选图，两张重点封面合计不超过 150 KB，详情保留原图',async({page})=>{
    const catalogue=JSON.parse(await readFile('dist/works/catalogue.json','utf8'));
    const slugs=['fimel-card','bingo-but-dont-do-it'];
    const projects=catalogue.projects.filter((item:{slug:string})=>slugs.includes(item.slug));
    await page.route(base+'/api/public/data/works.json',route=>route.fulfill({json:{schemaVersion:2,projects}}));
    await page.route('**/api/work-downloads*',route=>route.fulfill({status:503,body:''}));
    await page.route('**/api/work-events',route=>route.fulfill({status:204,body:''}));
    await page.goto(base+'/works?lang=zh');
    await expect(page.locator('.work-row')).toHaveCount(2);
    let bytes=0;
    for(const slug of slugs){
      const img=page.locator('.work-row[href="/works/'+slug+'"] img').first();
      await img.evaluate((element:HTMLImageElement)=>element.decode());
      const path=await img.evaluate((element:HTMLImageElement)=>new URL(element.currentSrc).pathname);
      expect(path).toMatch(/\.160\.webp$/);
      bytes+=(await readFile('dist'+path)).byteLength;
    }
    expect(bytes).toBeLessThanOrEqual(150000);
    const nav=page.getByRole('navigation',{name:'作品',exact:true});
    expect(await nav.evaluate(element=>element.scrollWidth<=element.clientWidth)).toBe(true);
    const hud = page.locator('[aria-controls="fimel-hud-panel"]');
    await expect(hud).toHaveCount(0);
    await expect(page.getByRole('button',{name:'回到顶部',exact:true})).toHaveCount(0);
    await page.screenshot({scale:'css',path:'.artifacts/site-hardening/works-mobile.png'});
    await page.mouse.move(0, 0);
    await page.setViewportSize({width:1440,height:900});
    await expect(hud).toBeVisible();
    await page.screenshot({scale:'css',path:'.artifacts/site-hardening/works-desktop.png'});
    await page.locator('.work-row[href="/works/fimel-card"]').click();
    await expect(page.locator('main img[src$="/fimel-card/cover.png"]').first()).toBeVisible();
  });
});

test('公开目录请求失败时交互界面不会用Git旧快照复活作品', async ({ page }) => {
  let fallbackRequested = false;
  await page.route('**/works/catalogue.json', route => { fallbackRequested = true; return route.fulfill({ json: published }); });
  await page.route(base+'/api/public/data/works.json', route => route.fulfill({ status: 503, body: '' }));
  await page.goto(base + '/works?lang=zh');
  await expect(page.locator('.public-reader')).toHaveCount(0);
  await expect(page.locator('.work-row')).toHaveCount(0);
  await expect(page.getByRole('button', { name: /重试/ })).toBeVisible();
  expect(fallbackRequested).toBe(false);
});

test('主站仅分发公开目录和安全类型，支持续传并立即执行停发',async({request})=>{
  const baseUrl=base+'/api/public/';
  const works=await request.get(baseUrl+'data/works.json');
  expect(works.status()).toBe(200);
  expect(await works.json()).toEqual(published);
  const etag=works.headers().etag;
  expect(etag).toBeTruthy();
  expect((await request.get(baseUrl+'data/works.json',{headers:{'If-None-Match':etag}})).status()).toBe(304);
  for(const path of ['metrics/works/private.json','security/recalls/readable-work.json','images/not-an-image.html']){
    expect((await request.get(baseUrl+path)).status()).toBe(404);
  }
  const url=baseUrl+'works/datapacks/readable-work/v1/test.zip';
  const partial=await request.get(url,{headers:{Range:'bytes=1-2'}});
  expect(partial.status()).toBe(206);
  expect(await partial.text()).toBe('am');
  expect(partial.headers()['content-disposition']).toMatch(/^attachment/);
  const bucket=await runtime.getR2Bucket('PUBLIC');
  await bucket.put('security/recalls/readable-work.json',JSON.stringify({blocked:true}));
  expect((await request.head(url)).status()).toBe(410);
  expect((await request.get(url,{headers:{Range:'bytes=1-2'}})).status()).toBe(410);
});

test('旧下载入口在主站完成跳转、续传和停发，不依赖独立域名', async({request})=>{
  const bucket = await runtime.getR2Bucket('PUBLIC');
  const file = 'bingo-but-dont-do-it-1.21.11-v1.0.jar';
  const key = 'works/mods/bingo-but-dont-do-it/1.21.11-v1.0/'+file;
  await bucket.put(key,'sample');
  const legacy = base+'/mods/'+file;
  const redirect = await request.get(legacy,{maxRedirects:0});
  expect(redirect.status()).toBe(302);
  expect(new URL(redirect.headers().location,base).href).toBe(base+'/api/public/'+key);
  const response = await request.get(legacy,{headers:{Range:'bytes=0-2'}});
  expect(response.status()).toBe(206);
  expect(await response.text()).toBe('sam');
  await bucket.put('security/recalls/bingo-but-dont-do-it.json',JSON.stringify({blocked:true}));
  expect((await request.get(legacy)).status()).toBe(410);
});
